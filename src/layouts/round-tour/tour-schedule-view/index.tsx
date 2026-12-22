import React, { useEffect, useState } from "react";
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert, ActivityIndicator, Modal, TextInput, KeyboardAvoidingView, Platform } from "react-native";
import { useRoute, useNavigation } from "@react-navigation/native";
import axios from "axios";
import { observer } from "mobx-react";
import { useStore } from "mobx-store-provider";
import { Image } from "expo-image";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { format } from "date-fns/format";
import { addDays } from "date-fns/addDays";

import AppStore from "../../../store/AppStore";
import { ScheduleBookings } from "./extra/schedule-bookings.component";
import { routeBusTypes } from "../../../app/routes-common";
import { getComfortClassStyle, formatAmount, getPerSeatText, getSeatsText, getScheduleStatus, getNextScheduleStatus, canCancelSchedule, canBookSchedule, scheduleStatusNow, bookingOpensAt, SCHEDULE_STATUSES, CANCELLED_STATUS, ScheduleStatusStyle } from "../../../app/schedule-format";
import { BASE_URL } from "../../../config";

// A tour needs its vehicle assigned to reach these, and keeps one while in them (the server checks too).
const NEEDS_VEHICLE = ["Tour Ready", "Tour Start", "Tour Completed"];

const PRIMARY = "#4F46E5";

const parseDate = (value: string): Date | null => {
	if (!value) return null;
	const [y, m, d] = value.split("-").map(Number);
	return y && m && d ? new Date(y, m - 1, d) : null;
};

const formatTime = (value: string): string => {
	if (!value) return "—";
	const [h, min] = value.split(":").map(Number);
	const date = new Date();
	date.setHours(h, min, 0, 0);
	return format(date, "h:mm a");
};

// Read-only details of one tour schedule, taken from the schedules already loaded in the store.
const TourScheduleView = (): React.ReactElement => {
	const appStore = useStore(AppStore);
	const route = useRoute<any>();
	const navigation = useNavigation<any>();
	const [deleting, setDeleting] = useState(false);
	const [changingStatus, setChangingStatus] = useState(false);
	// The box for the reason, shown while cancelling the tour.
	const [cancelling, setCancelling] = useState(false);
	const [cancelReason, setCancelReason] = useState("");
	const schedule: any = appStore.tourSchedules.tourSchedules.find((s: any) => s.id === route.params?.id);

	// Tour Planned becomes Booking Start at the booking start time.
	const currentStatus: string = schedule ? scheduleStatusNow(schedule) : "";
	const opensAt: string = schedule ? bookingOpensAt(schedule) : "";
	const isAdmin: boolean = appStore.user.isAdmin;
	const [, redraw] = useState(0);
	// Shows booking opening while the page stays open.
	useEffect(() => {
		if (!opensAt) return;
		const timer = setInterval(() => redraw((count) => count + 1), 10000);
		return () => clearInterval(timer);
	}, [opensAt]);

	// For admins: the tour's preferred vehicles. From the open tour when it is this one, else asked for.
	const tourId: string = schedule?.tourId || "";
	const tourInStore = !!tourId && appStore.tour.id === tourId;
	const [fetchedPreferred, setFetchedPreferred] = useState<{ tourId: string; list: any[] } | null>(null);
	const [preferredError, setPreferredError] = useState(false);
	const loadPreferred = async (isActive: () => boolean = () => true) => {
		setPreferredError(false);
		try {
			const { data } = await axios.get(`${BASE_URL}/tours/${tourId}`, { headers: { Accept: "application/json", token: appStore.user.accessToken }, timeout: 20000 });
			if (!data?.id) throw new Error(data?.message || "Tour not found");
			if (isActive()) setFetchedPreferred({ tourId, list: Array.isArray(data.preferredVehicles) ? data.preferredVehicles : [] });
		} catch (err) {
			console.log(err);
			if (isActive()) setPreferredError(true);
		}
	};
	useEffect(() => {
		if (!isAdmin || !tourId || tourInStore) return;
		let active = true;
		loadPreferred(() => active);
		return () => { active = false; };
	}, [isAdmin, tourId, tourInStore]);

	// ---------- assigned vehicle ----------
	const [assigning, setAssigning] = useState("");   // the key of the vehicle being assigned, "remove" while taking it away
	// "Any vehicle" of a service: its vehicles to choose from.
	const [anyService, setAnyService] = useState<{ id: string; name: string } | null>(null);
	const [anyVehicles, setAnyVehicles] = useState<any[] | null>(null);
	const [anyError, setAnyError] = useState(false);

	const saveAssigned = async (key: string, transportServiceId: string, vehicleId: string): Promise<boolean> => {
		setAssigning(key);
		try {
			const { data } = await axios.put(`${BASE_URL}/tourSchedules/${schedule.id}/assignedVehicle`, { transportServiceId, vehicleId }, {
				headers: { Accept: "application/json", token: appStore.user.accessToken }, timeout: 20000,
			});
			if (data?.success !== "true") throw new Error(data?.message || "The server refused the change");
			appStore.tourSchedules.updateTourScheduleFields(schedule.id, { assignedVehicle: data.assignedVehicle || null });
			setAnyService(null);
			return true;
		} catch (err: any) {
			console.log(err);
			Alert.alert("Not saved", err?.response?.data?.message || err?.message || "Please check your connection and try again.");
			return false;
		} finally {
			setAssigning("");
		}
	};

	const onAssignPress = (transportServiceId: string, vehicleId: string, label: string) => {
		const current = schedule.assignedVehicle;
		if (current?.transportServiceId === transportServiceId && current?.vehicleId === vehicleId) return;
		const assign = () => saveAssigned(`${transportServiceId}_${vehicleId}`, transportServiceId, vehicleId);
		if (!current) { assign(); return; }
		Alert.alert("Change the vehicle?", `${label} will be assigned in place of ${current.vehicleTitle || current.regNumber || "the current vehicle"}.`, [
			{ text: "Keep current", style: "cancel" },
			{ text: "Change", onPress: assign },
		]);
	};

	const onRemoveAssignedPress = () => Alert.alert("Remove the assigned vehicle?", "The schedule will have no vehicle until one is assigned again.", [
		{ text: "Keep", style: "cancel" },
		{ text: "Remove", style: "destructive", onPress: () => saveAssigned("remove", "", "") },
	]);

	const loadAnyVehicles = async (service: { id: string; name: string }) => {
		setAnyVehicles(null);
		setAnyError(false);
		try {
			const { data } = await axios.get(`${BASE_URL}/transportServices/${service.id}/vehicles`, {
				headers: { Accept: "application/json", token: appStore.user.accessToken }, timeout: 20000,
			});
			if (!data || !Array.isArray(data.vehicles || [])) throw new Error("Unexpected vehicles response");
			setAnyVehicles((data.vehicles || []).filter((v: any) => v.id));
		} catch (err) {
			console.log(err);
			setAnyError(true);
		}
	};
	const onChooseFromServicePress = (service: { id: string; name: string }) => {
		setAnyService(service);
		loadAnyVehicles(service);
	};

	const onEditPress = () => {
		// Load this schedule into the form, then open it in edit mode.
		appStore.tourSchedule.populate(schedule);
		navigation.navigate("TourScheduleAdd", { id: schedule.id });
	};

	const deleteSchedule = async () => {
		setDeleting(true);
		try {
			await axios.delete(BASE_URL + "/tourSchedules/" + schedule.id, {
				headers: { "Accept": "application/json", "token": appStore.user.accessToken },
			});
			const id = schedule.id;
			navigation.goBack();
			appStore.tourSchedules.removeTourSchedule(id);
		} catch (err: any) {
			console.log(err);
			setDeleting(false);
			Alert.alert("Could not delete schedule", err?.response?.data?.message || "Please check your connection and try again.");
		}
	};

	// Returns whether it was changed.
	const changeStatus = async (nextStatus: string, reason?: string): Promise<boolean> => {
		setChangingStatus(true);
		try {
			const { data } = await axios.put(BASE_URL + "/tourSchedules/" + schedule.id + "/status", { status: nextStatus, reason }, {
				headers: { "Accept": "application/json", "token": appStore.user.accessToken },
			});
			appStore.tourSchedules.setTourScheduleStatus(schedule.id, nextStatus);
			// Cleared when going back to Tour Planned after booking had started.
			if (typeof data?.bookingStartTime === "string") {
				appStore.tourSchedules.updateTourScheduleFields(schedule.id, { bookingStartTime: data.bookingStartTime });
			}
			if (typeof data?.cancelReason === "string") {
				appStore.tourSchedules.updateTourScheduleFields(schedule.id, {
					cancelReason: data.cancelReason, cancelledTime: data.cancelledTime || "", cancelledBy: data.cancelledBy || "",
				});
			}
			return true;
		} catch (err: any) {
			console.log(err);
			Alert.alert("Could not change status", err?.response?.data?.message || "Please check your connection and try again.");
			return false;
		} finally {
			setChangingStatus(false);
		}
	};

	// Any status can be chosen, forward or back.
	const onMoveToPress = (next: ScheduleStatusStyle) => {
		if (NEEDS_VEHICLE.includes(next.key) && !schedule.assignedVehicle?.vehicleId) {
			Alert.alert("Assign a vehicle first", `The tour needs its vehicle before it can move to ${next.label}. Assign one from the preferred vehicles at the bottom of this page.`);
			return;
		}
		const clearsStart = next.key === "Tour Planned" && !!schedule.bookingStartTime && !bookingOpensAt({ ...schedule, status: next.key });
		Alert.alert(
			`Move to ${next.label}?`,
			`${next.description}. The schedule will move from ${getScheduleStatus(currentStatus).label} to ${next.label}.` +
			(clearsStart ? " Its booking start time has passed and will be cleared." : ""),
			[
				{ text: "Cancel", style: "cancel" },
				{ text: `Move to ${next.label}`, onPress: () => changeStatus(next.key) },
			]
		);
	};

	const onCancelTourPress = () => {
		setCancelReason("");
		setCancelling(true);
	};

	const onConfirmCancelPress = async () => {
		if (await changeStatus(CANCELLED_STATUS.key, cancelReason.trim())) setCancelling(false);
	};

	const onAddBookingPress = () => navigation.navigate("TourBookingAdd", { id: schedule.id });

	const onDeletePress = () => {
		Alert.alert(
			"Delete schedule?",
			"This schedule will be removed permanently. This can't be undone.",
			[
				{ text: "Cancel", style: "cancel" },
				{ text: "Delete", style: "destructive", onPress: deleteSchedule },
			]
		);
	};

	if (!schedule) {
		return (
			<View style={styles.emptyState}>
				<MaterialIcons name="event-busy" size={40} color="#9CA3AF" />
				<Text style={styles.emptyTitle}>Schedule not found</Text>
				<Text style={styles.emptyText}>Go back and open it again from the schedules list.</Text>
			</View>
		);
	}

	const days = Math.max(Number(schedule.noOfDays) || 1, 1);
	const nights = days - 1;
	const start = parseDate(schedule.startDate);
	const end = start ? addDays(start, days - 1) : null;

	const totalPrice = Number(schedule.price) || 0;
	const minSeats = Number(schedule.minimumSeats) || 0;
	const maxSeats = Number(schedule.maximumSeats) || 0;
	const bookedSeats = Number(schedule.bookedSeats) || 0;
	const seatsToMinimum = Math.max(minSeats - bookedSeats, 0);
	const bookedFraction = maxSeats > 0 ? Math.min(bookedSeats / maxSeats, 1) : 0;
	const minimumMarker = maxSeats > 0 && minSeats > 0 && minSeats < maxSeats ? minSeats / maxSeats : null;
	const isFull = maxSeats > 0 && bookedSeats >= maxSeats;

	const comfortClass: string = schedule.comfortClass || "";
	const classStyle = comfortClass ? getComfortClassStyle(comfortClass) : null;
	const classInfo = routeBusTypes.find(t => t.name === comfortClass);
	const tags: string[] = (schedule.tags || []).slice();
	const status = getScheduleStatus(currentStatus);
	const statusIndex = SCHEDULE_STATUSES.findIndex(st => st.key === status.key);
	const nextStatus = getNextScheduleStatus(currentStatus);
	const isCancelled = status.key === CANCELLED_STATUS.key;
	const isCompleted = status.key === "Tour Completed";
	const showCancel = isAdmin && canCancelSchedule(currentStatus);
	const canBook = canBookSchedule(currentStatus);
	const beforeBooking = status.key === "Tour Planned";
	// For admins: the tour's preferred vehicles for this schedule's comfort class.
	const allPreferred: any[] | null = tourInStore ? appStore.tour.preferredVehicles.slice()
		: fetchedPreferred?.tourId === tourId ? fetchedPreferred.list : null;
	const preferredVehicles = allPreferred ? allPreferred.filter((v: any) => v.comfortClass === comfortClass) : null;
	const vehicleFixed = isCancelled || isCompleted;
	const assigned = schedule.assignedVehicle;
	// By transport service, in order of preference; each keeps its number within the class.
	const preferredGroups: { id: string; name: string; entries: { rank: number; v: any }[] }[] = [];
	(preferredVehicles || []).forEach((v: any, i: number) => {
		let group = preferredGroups.find((g) => g.id === v.transportServiceId);
		if (!group) {
			group = { id: v.transportServiceId, name: v.transportServiceName || "Transport service", entries: [] };
			preferredGroups.push(group);
		}
		group.entries.push({ rank: i + 1, v });
	});

	return (
		<View style={styles.screen}>
		<ScrollView style={styles.screen} contentContainerStyle={styles.content}>

			{/* Vehicle photo with comfort class */}
			<View style={styles.hero}>
				<Image
					contentFit="contain"
					source={BASE_URL + "/vehicleSeatLayouts/" + schedule.vehicleSeatLayoutId + "/photos"}
					style={styles.heroImage}
				/>
				{!!classStyle && (
					<View style={[styles.heroBadge, { backgroundColor: classStyle.bg, borderColor: classStyle.border }]}>
						<MaterialIcons name={classStyle.icon} size={14} color={classStyle.fg} />
						<Text style={[styles.heroBadgeText, { color: classStyle.fg }]}>{comfortClass}</Text>
					</View>
				)}
			</View>

			{/* Status */}
			<View style={styles.card}>
				<View style={styles.statusHeader}>
					<View style={[styles.statusIcon, { backgroundColor: status.bg, borderColor: status.border }]}>
						<MaterialIcons name={status.icon} size={20} color={status.fg} />
					</View>
					<View style={{ flex: 1 }}>
						<Text style={styles.smallLabel}>Status</Text>
						<Text style={[styles.statusTitle, { color: status.fg }]}>{status.label}</Text>
						<Text style={styles.statusDescription}>{opensAt ? `Booking opens ${opensAt}` : status.description}</Text>
					</View>
				</View>

				{isCancelled ? (
					<View style={[styles.cancelledBanner, { backgroundColor: status.bg, borderColor: status.border }]}>
						<MaterialIcons name="block" size={16} color={status.fg} />
						<View style={{ flex: 1 }}>
							<Text style={[styles.cancelledBannerText, { color: status.fg }]}>This tour was cancelled and will not run. Payments were returned to the passengers' accounts.</Text>
							{!!schedule.cancelReason && (
								<Text style={styles.cancelReasonText}>
									<Text style={{ fontWeight: "700" }}>Reason: </Text>{schedule.cancelReason}
								</Text>
							)}
							{!!schedule.cancelledTime && (
								<Text style={styles.cancelReasonMeta}>
									Cancelled {format(new Date(schedule.cancelledTime), "d MMM yyyy, h:mm a")}{isAdmin && schedule.cancelledBy ? ` by ${schedule.cancelledBy}` : ""}
								</Text>
							)}
						</View>
					</View>
				) : (
					<View style={styles.stepper}>
						{isAdmin && <Text style={styles.stepperHint}>Tap a status to move the tour to it</Text>}
						{SCHEDULE_STATUSES.map((step, index) => {
							const done = index < statusIndex;
							const current = index === statusIndex;
							const reached = done || current;
							return (
								<TouchableOpacity
									key={step.key}
									style={styles.step}
									onPress={() => onMoveToPress(step)}
									disabled={!isAdmin || current || changingStatus || deleting}
									activeOpacity={0.6}
									accessibilityRole={isAdmin ? "button" : "text"}
									accessibilityState={{ selected: current }}
									accessibilityLabel={current ? `${step.label}, current status` : !isAdmin ? step.label : `Move to ${step.label}`}>
									<View style={styles.stepTrack}>
										<View style={[styles.stepLine, index === 0 && styles.stepLineHidden, reached && index > 0 && { backgroundColor: status.fg }]} />
										<View style={[
											styles.stepDot,
											reached && { backgroundColor: status.fg, borderColor: status.fg },
											current && styles.stepDotCurrent,
										]}>
											{done && <MaterialIcons name="check" size={10} color="#FFFFFF" />}
										</View>
										<View style={[styles.stepLine, index === SCHEDULE_STATUSES.length - 1 && styles.stepLineHidden, done && { backgroundColor: status.fg }]} />
									</View>
									<Text style={[styles.stepLabel, done && styles.stepLabelDone, current && { color: status.fg, fontWeight: "800" }]}>
										{step.label}
									</Text>
								</TouchableOpacity>
							);
						})}
					</View>
				)}

				{isAdmin && nextStatus && (
					<TouchableOpacity
						style={[styles.advanceButton, { backgroundColor: nextStatus.bg, borderColor: nextStatus.border }, changingStatus && { opacity: 0.6 }]}
						onPress={() => onMoveToPress(nextStatus)}
						disabled={changingStatus || deleting}
						activeOpacity={0.8}
						accessibilityRole="button"
						accessibilityLabel={`Move to ${nextStatus.label}`}>
						{changingStatus ? (
							<ActivityIndicator size="small" color={nextStatus.fg} />
						) : (
							<>
								<MaterialIcons name={nextStatus.icon} size={18} color={nextStatus.fg} />
								<Text style={[styles.advanceButtonText, { color: nextStatus.fg }]}>Move to {nextStatus.label}</Text>
								<MaterialIcons name="arrow-forward" size={18} color={nextStatus.fg} />
							</>
						)}
					</TouchableOpacity>
				)}

				{showCancel && (
					<TouchableOpacity
						style={styles.cancelTourButton}
						onPress={onCancelTourPress}
						disabled={changingStatus || deleting}
						activeOpacity={0.7}
						accessibilityRole="button"
						accessibilityLabel="Cancel tour">
						<MaterialIcons name="cancel" size={16} color="#B91C1C" />
						<Text style={styles.cancelTourText}>Cancel tour</Text>
					</TouchableOpacity>
				)}

				{isCompleted && (
					<View style={styles.completeNote}>
						<MaterialIcons name="check-circle" size={16} color="#047857" />
						<Text style={styles.completeNoteText}>This tour is complete.</Text>
					</View>
				)}
			</View>

			{/* When */}
			<View style={styles.card}>
				<Text style={styles.dateTitle}>{start ? format(start, "EEEE, d MMMM yyyy") : "No date"}</Text>
				<View style={styles.chipRow}>
					<View style={styles.timeChip}>
						<MaterialIcons name="schedule" size={14} color="#0E7490" />
						<Text style={styles.timeChipText}>{formatTime(schedule.startTime)}</Text>
					</View>
					<View style={styles.daysChip}>
						<MaterialIcons name="wb-sunny" size={14} color="#B45309" />
						<Text style={styles.daysChipText}>{days} {days === 1 ? "day" : "days"}</Text>
					</View>
				</View>

				<View style={styles.tripRow}>
					<View>
						<Text style={styles.smallLabel}>Starts</Text>
						<Text style={styles.tripValue}>{start ? format(start, "EEE, d MMM") : "—"}</Text>
					</View>
					<View style={styles.tripConnector}>
						<View style={styles.tripLine} />
						<View style={styles.nightsPill}>
							<MaterialIcons name="nights-stay" size={12} color="#6D28D9" />
							<Text style={styles.nightsText}>
								{nights === 0 ? "Day trip" : `${nights} ${nights === 1 ? "night" : "nights"}`}
							</Text>
						</View>
						<View style={styles.tripLine} />
					</View>
					<View style={{ alignItems: "flex-end" }}>
						<Text style={styles.smallLabel}>Ends</Text>
						<Text style={styles.tripValue}>{end ? format(end, "EEE, d MMM") : "—"}</Text>
					</View>
				</View>
			</View>

			{/* Tour plan: admins change it there; others see it once there is one */}
			{(isAdmin || (schedule.tourPlan || []).length > 0) && (() => {
				const plan: any[] = schedule.tourPlan || [];
				const kinds = [...new Set(plan.map((item) => item.kind))];
				return (
					<TouchableOpacity style={[styles.card, styles.planButton]} activeOpacity={0.8}
						onPress={() => navigation.navigate("TourPlan", { id: schedule.id })} accessibilityRole="button" accessibilityLabel="Tour Plan">
						<View style={styles.planIcon}>
							<MaterialIcons name="map" size={20} color="#4F46E5" />
						</View>
						<View style={{ flex: 1 }}>
							<Text style={[styles.sectionTitle, { marginBottom: 2 }]}>Tour Plan</Text>
							<Text style={styles.prefText} numberOfLines={2}>
								{plan.length ? `${plan.length} ${plan.length === 1 ? "item" : "items"} · ${kinds.slice(0, 4).join(", ")}${kinds.length > 4 ? "…" : ""}` : "Start time and place, meals, night stays and more"}
							</Text>
						</View>
						<MaterialIcons name="chevron-right" size={22} color="#9CA3AF" />
					</TouchableOpacity>
				);
			})()}

			{/* Comfort class */}
			<View style={styles.card}>
				<Text style={styles.sectionTitle}>Comfort Class</Text>
				{classStyle ? (
					<View style={[styles.classRow, { backgroundColor: classStyle.bg, borderColor: classStyle.border }]}>
						<View style={[styles.classIcon, { borderColor: classStyle.border }]}>
							<MaterialIcons name={classStyle.icon} size={22} color={classStyle.fg} />
						</View>
						<View style={{ flex: 1 }}>
							<View style={{ flexDirection: "row", alignItems: "center" }}>
								<Text style={[styles.className, { color: classStyle.fg }]}>{comfortClass}</Text>
								{classInfo?.ac && (
									<View style={styles.acBadge}>
										<MaterialIcons name="ac-unit" size={11} color="#0369A1" />
										<Text style={styles.acBadgeText}>AC</Text>
									</View>
								)}
							</View>
							{!!classInfo?.details && (
								<Text style={styles.classDetails}>{classInfo.details.replace(/\s*\/\s*/g, " / ")}</Text>
							)}
						</View>
					</View>
				) : (
					<Text style={styles.mutedText}>Not set</Text>
				)}
				{schedule.assignedVehicle ? (
					<View style={styles.assignedRow}>
						<MaterialIcons name="directions-bus" size={20} color="#047857" />
						<View style={{ flex: 1, marginLeft: 10 }}>
							<Text style={styles.assignedLabel}>Vehicle</Text>
							<Text style={styles.assignedTitle} numberOfLines={1}>{schedule.assignedVehicle.vehicleTitle || schedule.assignedVehicle.regNumber || "Assigned vehicle"}</Text>
							<Text style={styles.prefText} numberOfLines={1}>
								{[schedule.assignedVehicle.regNumber, schedule.assignedVehicle.vehicleType, schedule.assignedVehicle.transportServiceName].filter(Boolean).join(" · ")}
							</Text>
						</View>
					</View>
				) : isAdmin ? (
					<Text style={[styles.prefNote, { marginTop: 10 }]}>No vehicle assigned yet. Choose one from the preferred vehicles below; the tour needs it before Tour Ready.</Text>
				) : null}
			</View>

			{/* Price & seats */}
			<View style={styles.card}>
				<Text style={styles.sectionTitle}>Price & Seats</Text>
				<View style={styles.statsRow}>
					<View style={styles.stat}>
						<Text style={styles.smallLabel}>Total price</Text>
						<Text style={styles.statValue}>{totalPrice > 0 ? `LKR ${formatAmount(totalPrice)}` : "—"}</Text>
					</View>
					<View style={styles.statDivider} />
					<View style={styles.stat}>
						<Text style={styles.smallLabel}>Per seat</Text>
						<Text style={[styles.statValue, { color: "#047857" }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
							{getPerSeatText(totalPrice, minSeats, maxSeats)}
						</Text>
					</View>
				</View>
				<View style={[styles.statsRow, styles.statsRowLast]}>
					<View style={styles.stat}>
						<Text style={styles.smallLabel}>Minimum seats</Text>
						<Text style={styles.statValue}>{maxSeats > 0 ? minSeats : "—"}</Text>
					</View>
					<View style={styles.statDivider} />
					<View style={styles.stat}>
						<Text style={styles.smallLabel}>Seats</Text>
						<View style={{ flexDirection: "row", alignItems: "center" }}>
							<MaterialIcons name="event-seat" size={16} color={PRIMARY} />
							<Text style={[styles.statValue, { marginLeft: 4 }]}>{getSeatsText(minSeats, maxSeats)}</Text>
						</View>
					</View>
				</View>
				{/* Booked seats against the minimum and maximum */}
				<View style={styles.bookedBlock}>
					<View style={styles.bookedHeader}>
						<Text style={styles.smallLabel}>Booked seats</Text>
						<Text style={styles.bookedCount}>
							{bookedSeats}
							{maxSeats > 0 && <Text style={styles.bookedOf}> / {maxSeats}</Text>}
						</Text>
					</View>
					{maxSeats > 0 && (
						<View
							style={styles.bookedTrack}
							accessible
							accessibilityLabel={`${bookedSeats} of ${maxSeats} seats booked`}>
							<View style={[
								styles.bookedFill,
								{ width: `${bookedFraction * 100}%` },
								minSeats > 0 && bookedSeats >= minSeats && { backgroundColor: "#047857" },
							]} />
							{minimumMarker !== null && (
								<View style={[styles.minimumMarker, { left: `${minimumMarker * 100}%` }]} />
							)}
						</View>
					)}
					<Text style={styles.bookedNote}>
						{isFull
							? "Fully booked"
							: minSeats > 0 && seatsToMinimum > 0
								? `${seatsToMinimum} more ${seatsToMinimum === 1 ? "seat" : "seats"} to reach the minimum of ${minSeats}`
								: minSeats > 0
									? "Minimum seats reached"
									: bookedSeats === 0 ? "No bookings yet" : `${bookedSeats} ${bookedSeats === 1 ? "seat" : "seats"} booked`}
					</Text>
				</View>

				{(canBook || beforeBooking) && (
					<TouchableOpacity
						style={[styles.bookButton, beforeBooking && styles.bookButtonDisabled]}
						onPress={onAddBookingPress}
						disabled={!canBook || deleting || changingStatus}
						activeOpacity={0.85}
						accessibilityRole="button"
						accessibilityState={{ disabled: !canBook }}
						accessibilityLabel="Add booking">
						<MaterialIcons name="person-add-alt-1" size={18} color={beforeBooking ? "#9CA3AF" : PRIMARY} />
						<Text style={[styles.bookButtonText, beforeBooking && { color: "#9CA3AF" }]}>Add Booking</Text>
					</TouchableOpacity>
				)}
				{beforeBooking && (
					<Text style={styles.bookButtonNote}>{opensAt ? `Booking opens ${opensAt}` : isAdmin ? "Move the tour to Booking Start to take bookings" : "Booking hasn't started yet"}</Text>
				)}
			</View>

			{isAdmin && (
				<TouchableOpacity
					style={[styles.card, styles.totalBookings]}
					onPress={() => navigation.navigate("TourBookings", { id: schedule.id })}
					activeOpacity={0.7}
					accessibilityRole="button"
					accessibilityLabel={`Total bookings, ${bookedSeats} ${bookedSeats === 1 ? "seat" : "seats"}`}>
					<MaterialIcons name="groups" size={22} color={PRIMARY} />
					<Text style={styles.totalBookingsText}>Total Bookings</Text>
					<Text style={styles.totalBookingsCount}>{bookedSeats} {bookedSeats === 1 ? "seat" : "seats"}</Text>
					<MaterialIcons name="chevron-right" size={22} color="#9CA3AF" />
				</TouchableOpacity>
			)}

			<ScheduleBookings scheduleId={schedule.id} show="mine" status={status.key} canCancel={showCancel} waiting={beforeBooking || status.key === "Booking Start"} changingStatus={changingStatus} />

			{/* Tags and remarks */}
			{(tags.length > 0 || !!schedule.remarks) && (
				<View style={styles.card}>
					{tags.length > 0 && (
						<>
							<Text style={styles.sectionTitle}>Tags</Text>
							<View style={styles.tagWrap}>
								{tags.map(tag => (
									<View key={tag} style={styles.tagChip}>
										<Text style={styles.tagText}>{tag}</Text>
									</View>
								))}
							</View>
						</>
					)}
					{!!schedule.remarks && (
						<>
							<Text style={[styles.sectionTitle, tags.length > 0 && { marginTop: 8 }]}>Remarks</Text>
							<Text style={styles.remarks}>{schedule.remarks}</Text>
						</>
					)}
				</View>
			)}

			{/* Preferred vehicles for this schedule's comfort class, for admins */}
			{isAdmin && (
				<View style={styles.card}>
					<View style={styles.prefHeader}>
						<Text style={[styles.sectionTitle, { flex: 1, marginBottom: 0 }]}>Preferred Vehicles</Text>
						{!!comfortClass && tourInStore && (
							<TouchableOpacity hitSlop={10} onPress={() => navigation.navigate("TourPreferredVehicles", { comfortClass })} accessibilityRole="button">
								<Text style={styles.prefLink}>Open</Text>
							</TouchableOpacity>
						)}
					</View>
					{assigned && (
						<View style={[styles.assignedRow, { marginTop: 0, marginBottom: 12 }]}>
							<MaterialIcons name="directions-bus" size={20} color="#047857" />
							<View style={{ flex: 1, marginLeft: 10 }}>
								<Text style={styles.assignedLabel}>Assigned</Text>
								<Text style={styles.assignedTitle} numberOfLines={1}>{assigned.vehicleTitle || assigned.regNumber || "Assigned vehicle"}</Text>
								<Text style={styles.prefText} numberOfLines={1}>{[assigned.regNumber, assigned.transportServiceName].filter(Boolean).join(" · ")}</Text>
							</View>
							{vehicleFixed || NEEDS_VEHICLE.includes(status.key) ? null : assigning === "remove" ? <ActivityIndicator size="small" color="#DC2626" /> : (
								<TouchableOpacity hitSlop={8} disabled={!!assigning} onPress={onRemoveAssignedPress} accessibilityRole="button" accessibilityLabel="Remove the assigned vehicle">
									<Text style={styles.removeAssignedText}>Remove</Text>
								</TouchableOpacity>
							)}
						</View>
					)}
					{vehicleFixed && <Text style={[styles.prefNote, { marginBottom: 8 }]}>The vehicle can't be changed once the tour is {isCancelled ? "cancelled" : "completed"}.</Text>}
					{!comfortClass ? (
						<Text style={styles.prefNote}>This schedule has no comfort class. Set one with Edit to see its preferred vehicles.</Text>
					) : preferredError ? (
						<TouchableOpacity style={styles.prefRetry} onPress={() => loadPreferred()} accessibilityRole="button">
							<MaterialIcons name="refresh" size={18} color="#DC2626" />
							<Text style={styles.prefRetryText}>Couldn't load the preferred vehicles. Tap to retry.</Text>
						</TouchableOpacity>
					) : !preferredVehicles ? (
						<ActivityIndicator color="#4F46E5" style={{ marginVertical: 8 }} />
					) : preferredGroups.length ? preferredGroups.map((group, g) => (
						<View key={group.id} style={g > 0 && { marginTop: 10 }}>
							<View style={styles.prefService}>
								<MaterialIcons name="business" size={16} color="#4F46E5" />
								<Text style={styles.prefServiceName} numberOfLines={1}>{group.name}</Text>
							</View>
							{group.entries.map(({ rank, v }) => {
								const label = v.vehicleId ? (v.vehicleTitle || v.regNumber || "Unnamed vehicle") : "Any vehicle";
								const isAssigned = !!v.vehicleId && assigned?.transportServiceId === v.transportServiceId && assigned?.vehicleId === v.vehicleId;
								const key = `${v.transportServiceId}_${v.vehicleId}`;
								return (
									<View key={`${rank}_${v.vehicleId}`} style={[styles.prefRow, styles.prefRowBorder]}>
										<View style={styles.prefRank}><Text style={styles.prefRankText}>{rank}</Text></View>
										<View style={{ flex: 1, marginLeft: 10 }}>
											<Text style={styles.prefTitle} numberOfLines={1}>{label}</Text>
											<Text style={styles.prefText} numberOfLines={1}>
												{v.vehicleId ? [v.regNumber, v.vehicleType].filter(Boolean).join(" · ") || " " : "Choose one of the service's vehicles"}
											</Text>
										</View>
										{isAssigned ? (
											<View style={styles.assignedBadge}>
												<MaterialIcons name="check" size={12} color="#047857" />
												<Text style={styles.assignedBadgeText}>Assigned</Text>
											</View>
										) : vehicleFixed ? null : assigning === key ? (
											<ActivityIndicator size="small" color="#4F46E5" />
										) : (
											<TouchableOpacity style={styles.assignBtn} disabled={!!assigning} activeOpacity={0.8}
												onPress={() => v.vehicleId ? onAssignPress(v.transportServiceId, v.vehicleId, label) : onChooseFromServicePress({ id: v.transportServiceId, name: group.name })}
												accessibilityRole="button" accessibilityLabel={v.vehicleId ? `Assign ${label}` : `Choose a vehicle of ${group.name}`}>
												<Text style={styles.assignBtnText}>{v.vehicleId ? "Assign" : "Choose"}</Text>
											</TouchableOpacity>
										)}
									</View>
								);
							})}
						</View>
					)) : (
						<Text style={styles.prefNote}>None for {comfortClass} yet. Add them on Edit Tour.</Text>
					)}
				</View>
			)}
		</ScrollView>

		<Modal visible={!!anyService} transparent animationType="fade" onRequestClose={() => setAnyService(null)}>
			<View style={styles.anyBackdrop}>
				<View style={styles.anyBox}>
					<View style={styles.prefHeader}>
						<Text style={[styles.sectionTitle, { flex: 1, marginBottom: 0 }]} numberOfLines={1}>{anyService?.name || "Transport service"}</Text>
						<TouchableOpacity hitSlop={10} onPress={() => setAnyService(null)} accessibilityRole="button" accessibilityLabel="Close">
							<MaterialIcons name="close" size={22} color="#6B7280" />
						</TouchableOpacity>
					</View>
					<ScrollView style={{ maxHeight: 360 }}>
						{(anyVehicles || []).map((vehicle: any) => {
							const label = vehicle.title || vehicle.regNumber || vehicle.regNo || "Unnamed vehicle";
							const key = `${anyService?.id}_${vehicle.id}`;
							const isAssigned = assigned?.transportServiceId === anyService?.id && assigned?.vehicleId === vehicle.id;
							return (
								<TouchableOpacity key={vehicle.id} style={[styles.prefRow, styles.prefRowBorder]} disabled={isAssigned || !!assigning} activeOpacity={0.7}
									onPress={() => anyService && onAssignPress(anyService.id, vehicle.id, label)} accessibilityRole="button">
									<MaterialIcons name="directions-bus" size={20} color="#4F46E5" />
									<View style={{ flex: 1, marginLeft: 10 }}>
										<Text style={styles.prefTitle} numberOfLines={1}>{label}</Text>
										<Text style={styles.prefText} numberOfLines={1}>{[vehicle.regNumber || vehicle.regNo, vehicle.vehicleType].filter(Boolean).join(" · ") || " "}</Text>
									</View>
									{isAssigned ? <Text style={styles.assignedBadgeText}>Assigned</Text>
										: assigning === key ? <ActivityIndicator size="small" color="#4F46E5" /> : <Text style={styles.assignBtnText}>Assign</Text>}
								</TouchableOpacity>
							);
						})}
						{!anyVehicles && !anyError ? <ActivityIndicator color="#4F46E5" style={{ marginVertical: 12 }} /> : null}
						{anyError ? (
							<TouchableOpacity style={styles.prefRetry} onPress={() => anyService && loadAnyVehicles(anyService)} accessibilityRole="button">
								<MaterialIcons name="refresh" size={18} color="#DC2626" />
								<Text style={styles.prefRetryText}>Couldn't load the vehicles. Tap to retry.</Text>
							</TouchableOpacity>
						) : anyVehicles && anyVehicles.length === 0 ? (
							<Text style={styles.prefNote}>This transport service has no vehicles yet.</Text>
						) : null}
					</ScrollView>
				</View>
			</View>
		</Modal>

		<Modal visible={cancelling} transparent animationType="fade" onRequestClose={() => !changingStatus && setCancelling(false)}>
			<KeyboardAvoidingView style={styles.modalBackdrop} behavior={Platform.OS === "ios" ? "padding" : undefined}>
				<View style={styles.modalCard}>
					<Text style={styles.modalTitle}>Cancel this tour?</Text>
					<Text style={styles.modalText}>Everyone who paid gets their money back in their account. The tour will take no more bookings, and its bookings can't be changed. This can't be undone.</Text>
					<Text style={styles.modalLabel}>Reason for cancelling</Text>
					<TextInput
						style={styles.modalInput}
						value={cancelReason}
						onChangeText={setCancelReason}
						placeholder="For example, not enough bookings"
						placeholderTextColor="#9CA3AF"
						multiline
						maxLength={300}
						autoFocus
						editable={!changingStatus}
						accessibilityLabel="Reason for cancelling"
					/>
					<Text style={styles.modalHint}>Passengers see this on the tour. {cancelReason.trim().length}/300</Text>
					<View style={styles.modalButtons}>
						<TouchableOpacity style={styles.modalKeep} onPress={() => setCancelling(false)} disabled={changingStatus} accessibilityRole="button">
							<Text style={styles.modalKeepText}>Keep tour</Text>
						</TouchableOpacity>
						<TouchableOpacity
							style={[styles.modalCancel, (!cancelReason.trim() || changingStatus) && { opacity: 0.5 }]}
							onPress={onConfirmCancelPress}
							disabled={!cancelReason.trim() || changingStatus}
							accessibilityRole="button"
							accessibilityState={{ disabled: !cancelReason.trim() }}>
							{changingStatus ? <ActivityIndicator size="small" color="#FFFFFF" /> : <Text style={styles.modalCancelText}>Cancel tour</Text>}
						</TouchableOpacity>
					</View>
				</View>
			</KeyboardAvoidingView>
		</Modal>

		{isAdmin && (
		<View style={styles.footer}>
			<TouchableOpacity
				style={[styles.deleteButton, deleting && { opacity: 0.6 }]}
				onPress={onDeletePress}
				disabled={deleting}
				activeOpacity={0.8}
				accessibilityRole="button"
				accessibilityLabel="Delete schedule">
				{deleting ? (
					<ActivityIndicator size="small" color="#DC2626" />
				) : (
					<>
						<MaterialIcons name="delete-outline" size={20} color="#DC2626" />
						<Text style={styles.deleteButtonText}>Delete</Text>
					</>
				)}
			</TouchableOpacity>
			<TouchableOpacity
				style={styles.editButton}
				onPress={onEditPress}
				disabled={deleting}
				activeOpacity={0.85}
				accessibilityRole="button"
				accessibilityLabel="Edit schedule">
				<MaterialIcons name="edit" size={20} color="#FFFFFF" />
				<Text style={styles.editButtonText}>Edit Schedule</Text>
			</TouchableOpacity>
		</View>
		)}
		</View>
	);
};

const styles = StyleSheet.create({
	screen: {
		flex: 1,
		backgroundColor: "#F5F7FB",
	},
	content: {
		padding: 16,
		paddingBottom: 32,
	},
	hero: {
		height: 200,
		borderRadius: 16,
		backgroundColor: "#FFFFFF",
		borderWidth: 1,
		borderColor: "#EEF0F5",
		marginBottom: 16,
		padding: 10,
		overflow: "hidden",
	},
	heroImage: {
		flex: 1,
	},
	heroBadge: {
		position: "absolute",
		top: 12,
		left: 12,
		flexDirection: "row",
		alignItems: "center",
		borderWidth: 1,
		borderRadius: 14,
		paddingHorizontal: 10,
		paddingVertical: 4,
	},
	heroBadgeText: {
		fontSize: 12,
		fontWeight: "800",
		marginLeft: 4,
	},
	prefRow: { flexDirection: "row", alignItems: "center", paddingVertical: 8 },
	prefRowBorder: { borderTopWidth: 1, borderTopColor: "#F3F4F6" },
	prefRank: { width: 26, height: 26, borderRadius: 13, backgroundColor: "#EEF2FF", alignItems: "center", justifyContent: "center" },
	prefRankText: { fontSize: 12, fontWeight: "800", color: "#4F46E5" },
	prefTitle: { fontSize: 14, fontWeight: "700", color: "#1E1B4B" },
	planButton: { flexDirection: "row", alignItems: "center", gap: 12 },
	planIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: "#EEF2FF", alignItems: "center", justifyContent: "center" },
	prefText: { marginTop: 1, fontSize: 12, color: "#6B7280" },
	assignedRow: { flexDirection: "row", alignItems: "center", marginTop: 12, padding: 12, borderRadius: 12, backgroundColor: "#ECFDF5" },
	assignedLabel: { fontSize: 12, color: "#047857" },
	assignedTitle: { marginTop: 1, fontSize: 15, fontWeight: "800", color: "#065F46" },
	assignedBadge: { flexDirection: "row", alignItems: "center", gap: 2, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, backgroundColor: "#D1FAE5" },
	assignedBadgeText: { fontSize: 11, fontWeight: "800", color: "#047857" },
	assignBtn: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 10, backgroundColor: "#EEF2FF" },
	assignBtnText: { fontSize: 13, fontWeight: "700", color: "#4F46E5" },
	removeAssignedText: { fontSize: 13, fontWeight: "700", color: "#DC2626" },
	anyBackdrop: { flex: 1, backgroundColor: "rgba(17,24,39,0.45)", justifyContent: "center", padding: 24 },
	anyBox: { backgroundColor: "#FFFFFF", borderRadius: 18, padding: 18 },
	prefHeader: { flexDirection: "row", alignItems: "center", marginBottom: 10 },
	prefLink: { fontSize: 13, fontWeight: "700", color: "#4F46E5" },
	prefNote: { fontSize: 13, lineHeight: 19, color: "#6B7280" },
	prefService: { flexDirection: "row", alignItems: "center", gap: 6, paddingBottom: 6 },
	prefServiceName: { flex: 1, fontSize: 14, fontWeight: "800", color: "#1E1B4B" },
	prefRetry: { flexDirection: "row", alignItems: "center", gap: 8 },
	prefRetryText: { flex: 1, fontSize: 13, fontWeight: "600", color: "#DC2626" },
	card: {
		backgroundColor: "#FFFFFF",
		borderRadius: 16,
		padding: 16,
		marginBottom: 16,
		borderWidth: 1,
		borderColor: "#EEF0F5",
		shadowColor: "#1E1B4B",
		shadowOffset: { width: 0, height: 2 },
		shadowOpacity: 0.05,
		shadowRadius: 8,
		elevation: 2,
	},
	statusHeader: {
		flexDirection: "row",
		alignItems: "center",
	},
	statusIcon: {
		width: 40,
		height: 40,
		borderRadius: 20,
		borderWidth: 1,
		alignItems: "center",
		justifyContent: "center",
		marginRight: 12,
	},
	statusTitle: {
		fontSize: 17,
		fontWeight: "800",
		marginTop: 1,
	},
	statusDescription: {
		fontSize: 12,
		color: "#6B7280",
		marginTop: 2,
	},
	cancelReasonText: { marginTop: 6, fontSize: 13, lineHeight: 18, color: "#1F2937" },
	cancelReasonMeta: { marginTop: 4, fontSize: 12, color: "#6B7280" },
	modalBackdrop: { flex: 1, justifyContent: "center", padding: 24, backgroundColor: "rgba(17, 24, 39, 0.5)" },
	modalCard: { borderRadius: 18, padding: 20, backgroundColor: "#FFFFFF" },
	modalTitle: { fontSize: 18, fontWeight: "700", color: "#1E1B4B" },
	modalText: { marginTop: 8, fontSize: 14, lineHeight: 20, color: "#4B5563" },
	modalLabel: { marginTop: 16, marginBottom: 6, fontSize: 12, fontWeight: "700", color: "#6B7280" },
	modalInput: { minHeight: 84, maxHeight: 160, borderWidth: 1, borderColor: "#E5E7EB", borderRadius: 12, padding: 12, fontSize: 15, color: "#1E1B4B", backgroundColor: "#F9FAFB", textAlignVertical: "top" },
	modalHint: { marginTop: 6, fontSize: 12, color: "#6B7280" },
	modalButtons: { flexDirection: "row", marginTop: 18 },
	modalKeep: { flex: 1, minHeight: 46, marginRight: 8, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: "#F3F4F6" },
	modalKeepText: { fontSize: 15, fontWeight: "700", color: "#374151" },
	modalCancel: { flex: 1, minHeight: 46, marginLeft: 8, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: "#DC2626" },
	modalCancelText: { fontSize: 15, fontWeight: "700", color: "#FFFFFF" },
	cancelledBanner: {
		flexDirection: "row",
		alignItems: "center",
		borderWidth: 1,
		borderRadius: 12,
		paddingHorizontal: 12,
		paddingVertical: 10,
		marginTop: 14,
	},
	cancelledBannerText: {
		fontSize: 13,
		fontWeight: "700",
		marginLeft: 6,
		flex: 1,
	},
	cancelTourButton: {
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "center",
		alignSelf: "center",
		paddingVertical: 10,
		paddingHorizontal: 16,
		marginTop: 6,
	},
	cancelTourText: {
		fontSize: 14,
		fontWeight: "700",
		color: "#B91C1C",
		marginLeft: 6,
	},
	// One status per row, so that the longest name is always fully visible.
	stepper: {
		marginTop: 14,
	},
	step: {
		flexDirection: "row",
		alignItems: "center",
		minHeight: 40,
	},
	stepperHint: {
		fontSize: 12,
		color: "#6B7280",
		marginBottom: 6,
	},
	// As wide as the status icon above it, so the names line up with the title.
	stepTrack: {
		width: 40,
		alignSelf: "stretch",
		alignItems: "center",
		marginRight: 12,
	},
	stepLine: {
		flex: 1,
		width: 2,
		backgroundColor: "#E5E7EB",
	},
	stepLineHidden: {
		backgroundColor: "transparent",
	},
	stepDot: {
		width: 16,
		height: 16,
		borderRadius: 8,
		borderWidth: 2,
		borderColor: "#D1D5DB",
		backgroundColor: "#FFFFFF",
		alignItems: "center",
		justifyContent: "center",
	},
	stepDotCurrent: {
		width: 20,
		height: 20,
		borderRadius: 10,
		borderWidth: 4,
		backgroundColor: "#FFFFFF",
	},
	stepLabel: {
		flex: 1,
		fontSize: 14,
		fontWeight: "600",
		color: "#6B7280",
		paddingVertical: 6,
	},
	stepLabelDone: {
		color: "#374151",
	},
	advanceButton: {
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "center",
		minHeight: 46,
		borderRadius: 12,
		borderWidth: 1,
		marginTop: 16,
	},
	advanceButtonText: {
		fontSize: 15,
		fontWeight: "800",
		marginHorizontal: 8,
	},
	completeNote: {
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "center",
		marginTop: 16,
		paddingVertical: 10,
		borderRadius: 12,
		backgroundColor: "#ECFDF5",
	},
	completeNoteText: {
		fontSize: 13,
		fontWeight: "700",
		color: "#047857",
		marginLeft: 6,
	},
	dateTitle: {
		fontSize: 20,
		fontWeight: "800",
		color: "#111827",
	},
	chipRow: {
		flexDirection: "row",
		marginTop: 10,
	},
	timeChip: {
		flexDirection: "row",
		alignItems: "center",
		backgroundColor: "#CFFAFE",
		borderRadius: 14,
		paddingHorizontal: 10,
		paddingVertical: 4,
		marginRight: 8,
	},
	timeChipText: {
		fontSize: 13,
		fontWeight: "700",
		color: "#0E7490",
		marginLeft: 4,
	},
	daysChip: {
		flexDirection: "row",
		alignItems: "center",
		backgroundColor: "#FEF3C7",
		borderRadius: 14,
		paddingHorizontal: 10,
		paddingVertical: 4,
	},
	daysChipText: {
		fontSize: 13,
		fontWeight: "700",
		color: "#B45309",
		marginLeft: 4,
	},
	tripRow: {
		flexDirection: "row",
		alignItems: "center",
		marginTop: 16,
		paddingTop: 14,
		borderTopWidth: 1,
		borderTopColor: "#F3F4F6",
	},
	tripConnector: {
		flex: 1,
		flexDirection: "row",
		alignItems: "center",
		marginHorizontal: 10,
	},
	tripLine: {
		flex: 1,
		height: 1,
		backgroundColor: "#E5E7EB",
	},
	nightsPill: {
		flexDirection: "row",
		alignItems: "center",
		backgroundColor: "#F5F3FF",
		borderRadius: 10,
		paddingHorizontal: 8,
		paddingVertical: 3,
		marginHorizontal: 6,
	},
	nightsText: {
		fontSize: 11,
		fontWeight: "700",
		color: "#6D28D9",
		marginLeft: 4,
	},
	tripValue: {
		fontSize: 14,
		fontWeight: "700",
		color: "#111827",
		marginTop: 2,
	},
	sectionTitle: {
		fontSize: 13,
		fontWeight: "700",
		color: "#374151",
		marginBottom: 10,
	},
	smallLabel: {
		fontSize: 11,
		fontWeight: "600",
		color: "#9CA3AF",
		textTransform: "uppercase",
		letterSpacing: 0.4,
	},
	mutedText: {
		fontSize: 14,
		color: "#9CA3AF",
	},
	classRow: {
		flexDirection: "row",
		alignItems: "center",
		borderWidth: 1,
		borderRadius: 12,
		padding: 12,
	},
	classIcon: {
		width: 42,
		height: 42,
		borderRadius: 21,
		backgroundColor: "#FFFFFF",
		borderWidth: 1,
		alignItems: "center",
		justifyContent: "center",
		marginRight: 12,
	},
	className: {
		fontSize: 16,
		fontWeight: "800",
	},
	classDetails: {
		fontSize: 12,
		color: "#6B7280",
		marginTop: 2,
	},
	acBadge: {
		flexDirection: "row",
		alignItems: "center",
		backgroundColor: "#E0F2FE",
		borderRadius: 8,
		paddingHorizontal: 6,
		paddingVertical: 1,
		marginLeft: 8,
	},
	acBadgeText: {
		fontSize: 10,
		fontWeight: "800",
		color: "#0369A1",
		marginLeft: 2,
	},
	statsRow: {
		flexDirection: "row",
		paddingBottom: 12,
		marginBottom: 12,
		borderBottomWidth: 1,
		borderBottomColor: "#F3F4F6",
	},
	statsRowLast: {
		paddingBottom: 0,
		marginBottom: 0,
		borderBottomWidth: 0,
	},
	stat: {
		flex: 1,
		paddingHorizontal: 4,
	},
	statDivider: {
		width: 1,
		backgroundColor: "#F3F4F6",
		marginHorizontal: 8,
	},
	statValue: {
		fontSize: 16,
		fontWeight: "800",
		color: "#111827",
		marginTop: 4,
	},
	tagWrap: {
		flexDirection: "row",
		flexWrap: "wrap",
	},
	tagChip: {
		backgroundColor: "#EEF2FF",
		borderRadius: 14,
		paddingHorizontal: 12,
		paddingVertical: 5,
		marginRight: 8,
		marginBottom: 8,
	},
	tagText: {
		fontSize: 12,
		fontWeight: "700",
		color: PRIMARY,
	},
	remarks: {
		fontSize: 14,
		color: "#374151",
		lineHeight: 20,
	},
	bookedBlock: {
		marginTop: 14,
		paddingTop: 14,
		borderTopWidth: 1,
		borderTopColor: "#EEF0F5",
	},
	bookedHeader: {
		flexDirection: "row",
		alignItems: "baseline",
		justifyContent: "space-between",
		marginBottom: 8,
	},
	bookedCount: {
		fontSize: 22,
		fontWeight: "800",
		color: "#111827",
	},
	bookedOf: {
		fontSize: 15,
		fontWeight: "700",
		color: "#9CA3AF",
	},
	bookedTrack: {
		height: 10,
		borderRadius: 5,
		backgroundColor: "#EEF2FF",
		overflow: "visible",
	},
	bookedFill: {
		height: 10,
		borderRadius: 5,
		backgroundColor: PRIMARY,
	},
	minimumMarker: {
		position: "absolute",
		top: -3,
		width: 2,
		height: 16,
		marginLeft: -1,
		borderRadius: 1,
		backgroundColor: "#B45309",
	},
	bookedNote: {
		fontSize: 13,
		fontWeight: "600",
		color: "#6B7280",
		marginTop: 8,
	},
	bookButton: {
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "center",
		minHeight: 46,
		borderRadius: 12,
		borderWidth: 1,
		borderColor: "#C7D2FE",
		backgroundColor: "#EEF2FF",
		marginTop: 14,
	},
	totalBookings: {
		flexDirection: "row",
		alignItems: "center",
	},
	totalBookingsText: {
		flex: 1,
		marginLeft: 10,
		fontSize: 15,
		fontWeight: "700",
		color: "#111827",
	},
	totalBookingsCount: {
		marginRight: 4,
		fontSize: 14,
		fontWeight: "700",
		color: PRIMARY,
	},
	bookButtonDisabled: {
		backgroundColor: "#F3F4F6",
		borderColor: "#E5E7EB",
	},
	bookButtonNote: {
		fontSize: 12,
		color: "#6B7280",
		textAlign: "center",
		marginTop: 6,
	},
	bookButtonText: {
		color: PRIMARY,
		fontSize: 15,
		fontWeight: "800",
		marginLeft: 8,
	},
	footer: {
		flexDirection: "row",
		paddingHorizontal: 16,
		paddingTop: 12,
		paddingBottom: 24,
		backgroundColor: "#FFFFFF",
		borderTopWidth: 1,
		borderTopColor: "#EEF0F5",
	},
	deleteButton: {
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "center",
		minHeight: 50,
		paddingHorizontal: 18,
		borderRadius: 14,
		borderWidth: 1,
		borderColor: "#FECACA",
		backgroundColor: "#FEF2F2",
		marginRight: 10,
	},
	deleteButtonText: {
		color: "#DC2626",
		fontSize: 15,
		fontWeight: "700",
		marginLeft: 6,
	},
	editButton: {
		flex: 1,
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "center",
		minHeight: 50,
		borderRadius: 14,
		backgroundColor: PRIMARY,
		shadowColor: PRIMARY,
		shadowOffset: { width: 0, height: 4 },
		shadowOpacity: 0.25,
		shadowRadius: 8,
		elevation: 4,
	},
	editButtonText: {
		color: "#FFFFFF",
		fontSize: 16,
		fontWeight: "700",
		marginLeft: 8,
	},
	emptyState: {
		flex: 1,
		alignItems: "center",
		justifyContent: "center",
		padding: 32,
		backgroundColor: "#F5F7FB",
	},
	emptyTitle: {
		fontSize: 16,
		fontWeight: "700",
		color: "#374151",
		marginTop: 10,
	},
	emptyText: {
		fontSize: 13,
		color: "#6B7280",
		marginTop: 4,
		textAlign: "center",
	},
});

export default observer(TourScheduleView);
