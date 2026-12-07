import React, { useState } from "react";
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
import { routeBusTypes } from "../../../app/routes-common";
import { getComfortClassStyle, formatAmount, getPerSeatText, getSeatsText, getScheduleStatus, getNextScheduleStatus, canCancelSchedule, canBookSchedule, SCHEDULE_STATUSES, CANCELLED_STATUS } from "../../../app/schedule-format";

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
	const [bookingOpen, setBookingOpen] = useState(false);
	const [booking, setBooking] = useState(false);
	const [passengerName, setPassengerName] = useState("");
	const [passengerMobile, setPassengerMobile] = useState("");
	const schedule: any = appStore.tourSchedules.tourSchedules.find((s: any) => s.id === route.params?.id);

	const onEditPress = () => {
		// Load this schedule into the form, then open it in edit mode.
		appStore.tourSchedule.populate(schedule);
		navigation.navigate("TourScheduleAdd", { id: schedule.id });
	};

	const deleteSchedule = async () => {
		setDeleting(true);
		try {
			await axios.delete("https://routes.lk:7007/tourSchedules/" + schedule.id, {
				headers: { "Accept": "application/json", "token": appStore.user.accessToken },
			});
			const id = schedule.id;
			navigation.goBack();
			appStore.tourSchedules.removeTourSchedule(id);
		} catch (err) {
			console.log(err);
			setDeleting(false);
			Alert.alert("Could not delete schedule", "Please check your connection and try again.");
		}
	};

	const changeStatus = async (nextStatus: string) => {
		setChangingStatus(true);
		try {
			await axios.put("https://routes.lk:7007/tourSchedules/" + schedule.id + "/status", { status: nextStatus }, {
				headers: { "Accept": "application/json", "token": appStore.user.accessToken },
			});
			appStore.tourSchedules.setTourScheduleStatus(schedule.id, nextStatus);
		} catch (err) {
			console.log(err);
			Alert.alert("Could not change status", "Please check your connection and try again.");
		} finally {
			setChangingStatus(false);
		}
	};

	const onAdvanceStatusPress = () => {
		const next = getNextScheduleStatus(schedule.status);
		if (!next) return;
		Alert.alert(
			`Move to ${next.label}?`,
			`${next.description}. The schedule will move from ${getScheduleStatus(schedule.status).label} to ${next.label}.`,
			[
				{ text: "Cancel", style: "cancel" },
				{ text: `Move to ${next.label}`, onPress: () => changeStatus(next.key) },
			]
		);
	};

	const onCancelTourPress = () => {
		Alert.alert(
			"Cancel this tour?",
			"The schedule will be marked as Cancelled and can no longer move forward. This can't be undone.",
			[
				{ text: "Keep tour", style: "cancel" },
				{ text: "Cancel tour", style: "destructive", onPress: () => changeStatus(CANCELLED_STATUS.key) },
			]
		);
	};

	const onAddBookingPress = () => {
		setPassengerName("");
		setPassengerMobile("");
		setBookingOpen(true);
	};

	const submitBooking = async () => {
		const mobileNumber = passengerMobile.trim();
		if (!mobileNumber) {
			Alert.alert("Mobile number needed", "Enter the passenger's mobile number.");
			return;
		}
		setBooking(true);
		try {
			const response = await axios.post("https://routes.lk:7007/tourSchedules/" + schedule.id + "/bookings",
				{ mobileNumber, name: passengerName.trim() },
				{ headers: { "Accept": "application/json", "token": appStore.user.accessToken } });
			const previousStatus = schedule.status;
			const newStatus = response.data?.status;
			if (newStatus) {
				appStore.tourSchedules.setTourScheduleStatus(schedule.id, newStatus);
			}
			setBookingOpen(false);
			const count = response.data?.bookingsCount;
			if (typeof count === "number") {
				appStore.tourSchedules.setTourScheduleBookedSeats(schedule.id, count);
			}
			const movedToPayments = newStatus === "Payments" && getScheduleStatus(previousStatus).key !== "Payments";
			Alert.alert(
				"Seat booked",
				(count ? `${count} ${count === 1 ? "seat is" : "seats are"} now booked.` : "The booking was saved.") +
				(movedToPayments ? " Minimum seats reached, so the schedule moved to Payments." : "")
			);
		} catch (err: any) {
			console.log(err);
			// The server explains refusals (fully booked, already booked, not taking bookings).
			const message = err?.response?.data?.message || "Please check your connection and try again.";
			Alert.alert("Could not book", message);
		} finally {
			setBooking(false);
		}
	};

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
	const status = getScheduleStatus(schedule.status);
	const statusIndex = SCHEDULE_STATUSES.findIndex(st => st.key === status.key);
	const nextStatus = getNextScheduleStatus(schedule.status);
	const isCancelled = status.key === CANCELLED_STATUS.key;
	const isCompleted = status.key === "Completed";
	const showCancel = canCancelSchedule(schedule.status);
	const showBooking = canBookSchedule(schedule.status);

	return (
		<View style={styles.screen}>
		<ScrollView style={styles.screen} contentContainerStyle={styles.content}>

			{/* Vehicle photo with comfort class */}
			<View style={styles.hero}>
				<Image
					contentFit="contain"
					source={"https://routes.lk:7007/vehicleSeatLayouts/" + schedule.vehicleSeatLayoutId + "/photos"}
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
						<Text style={styles.statusDescription}>{status.description}</Text>
					</View>
				</View>

				{isCancelled ? (
					<View style={[styles.cancelledBanner, { backgroundColor: status.bg, borderColor: status.border }]}>
						<MaterialIcons name="block" size={16} color={status.fg} />
						<Text style={[styles.cancelledBannerText, { color: status.fg }]}>This tour was cancelled and will not run.</Text>
					</View>
				) : (
					<View style={styles.stepper} accessible accessibilityLabel={`Status ${status.label}, step ${statusIndex + 1} of ${SCHEDULE_STATUSES.length}`}>
						{SCHEDULE_STATUSES.map((step, index) => {
							const done = index < statusIndex;
							const current = index === statusIndex;
							const reached = done || current;
							return (
								<View key={step.key} style={styles.step}>
									<View style={styles.stepTrack}>
										<View style={[styles.stepLine, index === 0 && styles.stepLineHidden, reached && { backgroundColor: status.fg }]} />
										<View style={[
											styles.stepDot,
											reached && { backgroundColor: status.fg, borderColor: status.fg },
											current && styles.stepDotCurrent,
										]}>
											{done && <MaterialIcons name="check" size={10} color="#FFFFFF" />}
										</View>
										<View style={[styles.stepLine, index === SCHEDULE_STATUSES.length - 1 && styles.stepLineHidden, done && { backgroundColor: status.fg }]} />
									</View>
									<Text
										style={[styles.stepLabel, current && { color: status.fg, fontWeight: "800" }]}
										numberOfLines={1}
										adjustsFontSizeToFit
										minimumFontScale={0.8}>
										{step.label}
									</Text>
								</View>
							);
						})}
					</View>
				)}

				{nextStatus && (
					<TouchableOpacity
						style={[styles.advanceButton, { backgroundColor: nextStatus.bg, borderColor: nextStatus.border }, changingStatus && { opacity: 0.6 }]}
						onPress={onAdvanceStatusPress}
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

				{showBooking && (
					<TouchableOpacity
						style={styles.bookButton}
						onPress={onAddBookingPress}
						disabled={deleting || changingStatus}
						activeOpacity={0.85}
						accessibilityRole="button"
						accessibilityLabel="Add booking">
						<MaterialIcons name="person-add-alt-1" size={18} color={PRIMARY} />
						<Text style={styles.bookButtonText}>Add Booking</Text>
					</TouchableOpacity>
				)}
			</View>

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
		</ScrollView>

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

		<Modal visible={bookingOpen} transparent animationType="slide" onRequestClose={() => !booking && setBookingOpen(false)}>
			<KeyboardAvoidingView style={styles.modalBackdrop} behavior={Platform.OS === "ios" ? "padding" : undefined}>
				<View style={styles.modalSheet}>
					<Text style={styles.modalTitle}>Add Booking</Text>
					<Text style={styles.modalSubtitle}>Books one seat for this passenger.</Text>

					<Text style={styles.inputLabel}>Mobile number</Text>
					<TextInput
						style={styles.input}
						value={passengerMobile}
						onChangeText={setPassengerMobile}
						placeholder="07XXXXXXXX"
						keyboardType="phone-pad"
						autoFocus
						editable={!booking}
					/>

					<Text style={styles.inputLabel}>Name (optional)</Text>
					<TextInput
						style={styles.input}
						value={passengerName}
						onChangeText={setPassengerName}
						placeholder="Passenger name"
						autoCapitalize="words"
						editable={!booking}
					/>

					<View style={styles.modalActions}>
						<TouchableOpacity
							style={styles.modalCancelButton}
							onPress={() => setBookingOpen(false)}
							disabled={booking}
							accessibilityRole="button">
							<Text style={styles.modalCancelText}>Cancel</Text>
						</TouchableOpacity>
						<TouchableOpacity
							style={[styles.modalConfirmButton, booking && { opacity: 0.6 }]}
							onPress={submitBooking}
							disabled={booking}
							accessibilityRole="button">
							{booking ? (
								<ActivityIndicator size="small" color="#FFFFFF" />
							) : (
								<Text style={styles.modalConfirmText}>Book Seat</Text>
							)}
						</TouchableOpacity>
					</View>
				</View>
			</KeyboardAvoidingView>
		</Modal>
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
	stepper: {
		flexDirection: "row",
		marginTop: 16,
	},
	step: {
		flex: 1,
		alignItems: "center",
	},
	stepTrack: {
		flexDirection: "row",
		alignItems: "center",
		alignSelf: "stretch",
	},
	stepLine: {
		flex: 1,
		height: 2,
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
		fontSize: 10,
		fontWeight: "600",
		color: "#9CA3AF",
		marginTop: 6,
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
	bookButtonText: {
		color: PRIMARY,
		fontSize: 15,
		fontWeight: "800",
		marginLeft: 8,
	},
	modalBackdrop: {
		flex: 1,
		justifyContent: "flex-end",
		backgroundColor: "rgba(17,24,39,0.45)",
	},
	modalSheet: {
		backgroundColor: "#FFFFFF",
		borderTopLeftRadius: 20,
		borderTopRightRadius: 20,
		padding: 20,
		paddingBottom: 32,
	},
	modalTitle: {
		fontSize: 18,
		fontWeight: "800",
		color: "#111827",
	},
	modalSubtitle: {
		fontSize: 13,
		color: "#6B7280",
		marginTop: 4,
		marginBottom: 12,
	},
	inputLabel: {
		fontSize: 12,
		fontWeight: "700",
		color: "#6B7280",
		marginTop: 10,
		marginBottom: 6,
	},
	input: {
		borderWidth: 1,
		borderColor: "#E5E7EB",
		borderRadius: 12,
		paddingHorizontal: 14,
		paddingVertical: 12,
		fontSize: 16,
		color: "#111827",
		backgroundColor: "#F9FAFB",
	},
	modalActions: {
		flexDirection: "row",
		marginTop: 20,
	},
	modalCancelButton: {
		minHeight: 48,
		paddingHorizontal: 20,
		borderRadius: 12,
		borderWidth: 1,
		borderColor: "#E5E7EB",
		alignItems: "center",
		justifyContent: "center",
		marginRight: 10,
	},
	modalCancelText: {
		fontSize: 15,
		fontWeight: "700",
		color: "#374151",
	},
	modalConfirmButton: {
		flex: 1,
		minHeight: 48,
		borderRadius: 12,
		backgroundColor: PRIMARY,
		alignItems: "center",
		justifyContent: "center",
	},
	modalConfirmText: {
		fontSize: 16,
		fontWeight: "700",
		color: "#FFFFFF",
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
