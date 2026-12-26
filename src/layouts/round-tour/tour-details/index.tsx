import React, { useCallback, useState } from "react";
import { ActivityIndicator, Linking, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { TopNavigation } from "@ui-kitten/components";
import { useFocusEffect, useRoute } from "@react-navigation/native";
import { observer } from "mobx-react";
import { useStore } from "mobx-store-provider";
import { runInAction } from "mobx";
import axios from "axios";
import { format } from "date-fns";
import { Galeria } from "@nandorojo/galeria";
import { Image } from "expo-image";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import AppStore from "../../../store/AppStore";
import { BackButton } from "../../../components/back-button.component";
import { MarqueeText } from "../../../components/marquee-text.component";
import { RouteLine } from "../../../components/route-line.component";
import { getTagColor } from "../../../app/routes-common";
import { PLACE_TAGS } from "../../../app/preferred-places";
import { ANY_VEHICLE_KEY, NO_LAYOUT_KEY, groupBySeatLayout, isSeatLayoutKey } from "../../../app/preferred-vehicles";
import { countBookedSeats, formatAmount, getScheduleStatus, scheduleStatusNow } from "../../../app/schedule-format";
import { BASE_URL } from "../../../config";

const PRIMARY = "#4F46E5";
const MAX_DEPARTURES = 3;
// The server never answers for a tour it can't find, so requests need a limit.
const client = axios.create({ baseURL: BASE_URL, timeout: 20000 });

const photoUrls = (paths?: string[]): string[] =>
	(paths || []).filter((path) => path?.trim()).map((path) => `${BASE_URL}/${path.trim().replace(/^\/+/, "")}`);

// Schedules store "2026-12-14" and "17:30".
const parseDate = (value?: string): Date | null => {
	const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value || "");
	return match ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])) : null;
};
const displayTime = (value?: string): string => {
	const match = /^(\d{1,2}):(\d{2})$/.exec(value || "");
	if (!match) return value || "";
	// Today, not an old date: Sri Lanka's clock was half an hour different before 2006.
	const date = new Date();
	date.setHours(Number(match[1]), Number(match[2]), 0, 0);
	return format(date, "h:mm a");
};

// Running tours, then those still to leave, soonest first.
const upcomingOf = (schedules: any[]): any[] => {
	const today = format(new Date(), "yyyy-MM-dd");
	return schedules
		.filter((s) => {
			const status = scheduleStatusNow(s);
			if (status === "Tour Start") return true;
			return status !== "Tour Completed" && status !== "Cancelled" && (s.startDate || "") >= today;
		})
		.sort((a, b) => `${a.startDate} ${a.startTime}`.localeCompare(`${b.startDate} ${b.startTime}`));
};

const groupByDay = (stoppings: any[]): { day: string; stops: any[] }[] => {
	const days: { day: string; stops: any[] }[] = [];
	stoppings.forEach((stop) => {
		const day = stop.day || "";
		const group = days.find((d) => d.day === day);
		if (group) group.stops.push(stop);
		else days.push({ day, stops: [stop] });
	});
	return days.sort((a, b) => Number(a.day) - Number(b.day));
};

// The tour's name, sliding when wider than the header. A component of its own (not an inline
// function) so the header keeps it between renders and the slide isn't restarted.
const HeaderTitleText = observer((): React.ReactElement => {
	const appStore = useStore(AppStore);
	return <MarqueeText style={styles.headerTitle} containerStyle={styles.headerTitleBox}>{appStore.tour.title || "Tour Details"}</MarqueeText>;
});
// TopNavigation only renders a plain function as the title, and observer() returns an object.
const HeaderTitle = (): React.ReactElement => <HeaderTitleText />;

/** Everything about one tour: photos, upcoming departures, route, itinerary and vehicle. */
const TourDetails = ({ navigation }): React.ReactElement => {

	const appStore = useStore(AppStore);
	const insets = useSafeAreaInsets();
	const id: string | undefined = (useRoute().params as any)?.id;

	const [tour, setTour] = useState<any>(null);
	const [schedules, setSchedules] = useState<any[] | null>(null);
	const [loading, setLoading] = useState(true);
	const [refreshing, setRefreshing] = useState(false);
	const [failedPhotos, setFailedPhotos] = useState<string[]>([]);

	// Edit Tour and the schedule pages work on the store, so it is kept in step with what is shown here.
	const loadTour = async (isActive: () => boolean) => {
		try {
			if (!id) throw new Error("No tour id");
			const { data } = await client.get(`/tours/${id}`, { headers: { token: appStore.user.accessToken } });
			if (!data?.id) throw new Error(data?.message || "Tour not found");
			if (!isActive()) return;
			runInAction(() => {
				appStore.tour.reset();
				appStore.tour.populate(data);
				(data.stoppingsPlaces || []).forEach((p) => appStore.tour.addStoppingPlace(p.place, Number(p.latitude), Number(p.longitude)));
				photoUrls(data.photos).forEach((url) => appStore.tour.addPhoto(url));
			});
			setTour(data);
		} catch (err) {
			console.log("Could not load tour", err);
		}
	};

	const loadSchedules = async (isActive: () => boolean) => {
		try {
			if (!id) return;
			const { data } = await client.get(`/tourSchedules/${id}/list`, { headers: { token: appStore.user.accessToken } });
			if (!Array.isArray(data)) throw new Error("Unexpected schedules response");
			if (!isActive()) return;
			runInAction(() => {
				appStore.tourSchedules.reset();
				data.forEach((s) => appStore.tourSchedules.addTourSchedule(
					s.id, s.tourId, s.vehicleSeatLayoutId, s.remarks, s.noOfDays, s.startDate, s.startTime, s.tags, s.price,
					s.minimumSeats, s.maximumSeats, s.comfortClass, s.status, countBookedSeats(s.bookings),
					s.bookingStartTime, s.bookingConfirmStartTime, s.tourConfirmEndTime, s));
			});
			setSchedules(data);
		} catch (err) {
			console.log("Could not load tour schedules", err);
		}
	};

	const load = async (isActive: () => boolean = () => true) => {
		await Promise.all([loadTour(isActive), loadSchedules(isActive)]);
		if (isActive()) setLoading(false);
	};

	// Also runs when coming back from Edit Tour or the schedule pages, so their changes show up.
	useFocusEffect(useCallback(() => {
		let active = true;
		load(() => active);
		return () => { active = false; };
	}, [id]));

	const onRefresh = async () => {
		setRefreshing(true);
		setFailedPhotos([]);
		await load();
		setRefreshing(false);
	};

	const onRetryPress = () => {
		setLoading(true);
		load();
	};

	const onSchedulesPress = () => navigation.navigate("TourSchedules", { id });

	const onAddSchedulePress = () => {
		// Start from a clean form: an abandoned edit may have left values behind.
		appStore.tourSchedule.reset();
		appStore.tourSchedule.setNoOfDays(tour.noOfDays || "1");
		navigation.navigate("TourScheduleAdd", { id: "" });
	};

	const header = (
		<TopNavigation
			style={styles.header}
			title={HeaderTitle}
			accessoryLeft={() => <BackButton onPress={navigation.goBack} />}
			accessoryRight={() => tour && appStore.user.isAdmin ? (
				<TouchableOpacity style={styles.editBtn} activeOpacity={0.8} onPress={() => navigation.navigate("TourEdit")} accessibilityRole="button" accessibilityLabel="Edit tour">
					<MaterialIcons name="edit" size={16} color={PRIMARY} />
					<Text style={styles.editText}>Edit</Text>
				</TouchableOpacity>
			) : null} />
	);

	if (!tour) {
		return (
			<View style={[styles.screen, { paddingTop: insets.top }]}>
				{header}
				<View style={styles.center}>
					{loading ? <ActivityIndicator size="large" color={PRIMARY} /> : (
						<>
							<MaterialIcons name="cloud-off" size={44} color="#9CA3AF" />
							<Text style={styles.emptyTitle}>Couldn't load this tour</Text>
							<Text style={styles.emptyText}>Check your connection and try again.</Text>
							<TouchableOpacity style={styles.retryBtn} activeOpacity={0.85} onPress={onRetryPress} accessibilityRole="button">
								<Text style={styles.retryText}>Try Again</Text>
							</TouchableOpacity>
						</>
					)}
				</View>
			</View>
		);
	}

	const photos = photoUrls(tour.photos).filter((url) => !failedPhotos.includes(url));
	const places: any[] = tour.stoppingsPlaces || [];
	const itinerary = groupByDay(tour.stoppings || []);
	const tags: string[] = tour.tags || [];
	const upcoming = upcomingOf(schedules || []);
	const bookedSeats = upcoming.reduce((sum, s) => sum + countBookedSeats(s.bookings), 0);
	const contacts = [
		{ label: "Owner", number: tour.ownerMobileNumber, icon: "person" as const },
		{ label: "Driver", number: tour.driverMobileNumber, icon: "airline-seat-recline-normal" as const },
	].filter((c) => c.number);
	const facts = [
		{ icon: "wb-sunny" as const, color: "#B45309", bg: "#FEF3C7", value: tour.noOfDays || "–", label: Number(tour.noOfDays) === 1 ? "Day" : "Days" },
		{ icon: "place" as const, color: PRIMARY, bg: "#EEF2FF", value: places.length, label: places.length === 1 ? "Place" : "Places" },
		{ icon: "event" as const, color: "#0E7490", bg: "#CFFAFE", value: schedules ? upcoming.length : "–", label: "Upcoming" },
		{ icon: "event-seat" as const, color: "#047857", bg: "#D1FAE5", value: schedules ? bookedSeats : "–", label: "Booked" },
	];

	const onPhotoError = (url: string) => setFailedPhotos((prev) => (prev.includes(url) ? prev : [...prev, url]));

	const renderDeparture = (schedule: any, index: number) => {
		const status = getScheduleStatus(scheduleStatusNow(schedule));
		const date = parseDate(schedule.startDate);
		const booked = countBookedSeats(schedule.bookings);
		const max = Number(schedule.maximumSeats) || 0;
		const min = Number(schedule.minimumSeats) || 0;
		const price = Number(schedule.price) || 0;
		const full = max > 0 && booked >= max;
		const note = full ? "Full" : min > 0 && booked < min ? `${min - booked} to minimum` : min > 0 ? "Minimum reached" : "";
		const barColor = min > 0 && booked >= min ? "#047857" : PRIMARY;
		return (
			<View key={schedule.id || index}>
				{index > 0 ? <View style={styles.divider} /> : null}
				<TouchableOpacity
					style={styles.departure}
					activeOpacity={0.7}
					onPress={() => navigation.navigate("TourScheduleView", { id: schedule.id })}
					accessibilityRole="button"
					accessibilityLabel={`Departure on ${schedule.startDate}, ${status.label}, ${booked} booked`}>
					<View style={styles.dateTile}>
						<Text style={styles.dateMonth}>{date ? format(date, "MMM").toUpperCase() : "–"}</Text>
						<Text style={styles.dateDay}>{date ? format(date, "d") : "–"}</Text>
					</View>
					<View style={styles.flex}>
						<View style={[styles.rowBetween, styles.departureTop]}>
							<Text style={styles.rowTitle} numberOfLines={1}>
								{[date && format(date, "EEE"), displayTime(schedule.startTime)].filter(Boolean).join(" · ") || "Time not set"}
							</Text>
							<View style={[styles.status, { backgroundColor: status.bg, borderColor: status.border }]}>
								<MaterialIcons name={status.icon} size={12} color={status.fg} />
								<Text style={[styles.statusText, { color: status.fg }]}>{status.label}</Text>
							</View>
						</View>
						<Text style={styles.rowText} numberOfLines={1}>
							{[`${booked}${max ? ` / ${max}` : ""} booked`, note, price > 0 && `LKR ${formatAmount(price)} total`].filter(Boolean).join(" · ")}
						</Text>
						{max > 0 ? (
							<View style={styles.track}>
								<View style={[styles.fill, { width: `${Math.min(booked / max, 1) * 100}%`, backgroundColor: barColor }]} />
							</View>
						) : null}
					</View>
					<MaterialIcons name="chevron-right" size={22} color="#9CA3AF" />
				</TouchableOpacity>
			</View>
		);
	};

	const renderDepartures = () => {
		if (!schedules) {
			return <Text style={styles.emptyText}>{loading ? "Loading departures…" : "Couldn't load departures. Pull down to try again."}</Text>;
		}
		if (!upcoming.length) {
			return (
				<View style={styles.empty}>
					<View style={styles.emptyIcon}><MaterialIcons name="event-busy" size={26} color={PRIMARY} /></View>
					<Text style={styles.emptyTitle}>No upcoming departures</Text>
					<Text style={styles.emptyText}>Add a schedule to open this tour for booking.</Text>
				</View>
			);
		}
		return upcoming.slice(0, MAX_DEPARTURES).map(renderDeparture);
	};

	return (
		<View style={[styles.screen, { paddingTop: insets.top }]}>
			{header}
			<ScrollView
				style={styles.flex}
				contentContainerStyle={styles.content}
				refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={PRIMARY} colors={[PRIMARY]} />}>

				{/* Cover photo with how many there are; tap to open the photo viewer with all of them */}
				<View style={styles.hero}>
					{photos.length ? (
						<Galeria urls={photos}>
							<Galeria.Image index={0}>
								<Image source={photos[0]} contentFit="cover" transition={250} style={styles.heroImage} onError={() => onPhotoError(photos[0])} />
							</Galeria.Image>
						</Galeria>
					) : (
						<View style={[styles.heroImage, styles.heroEmpty]}>
							<MaterialIcons name="landscape" size={56} color="#A5B4FC" />
						</View>
					)}
					{photos.length > 1 ? (
						<View style={styles.photoCount} pointerEvents="none">
							<MaterialIcons name="photo-library" size={13} color="#FFFFFF" />
							<Text style={styles.photoCountText}>{photos.length}</Text>
						</View>
					) : null}
				</View>

				{places.length ? <View style={styles.routeLine}><RouteLine places={places} /></View> : null}

				{/* At a glance */}
				<View style={[styles.card, styles.facts]}>
					{facts.map((fact) => (
						<View key={fact.icon} style={styles.fact} accessible accessibilityLabel={`${fact.value} ${fact.label}`}>
							<View style={[styles.tile, { backgroundColor: fact.bg }]}>
								<MaterialIcons name={fact.icon} size={20} color={fact.color} />
							</View>
							<Text style={styles.factValue}>{fact.value}</Text>
							<Text style={styles.factLabel}>{fact.label}</Text>
						</View>
					))}
				</View>

				{tags.length ? (
					<View style={styles.tags}>
						{tags.map((tag) => {
							const color = getTagColor(tag) ?? PRIMARY;
							return (
								<View key={tag} style={[styles.tag, { backgroundColor: color + "14", borderColor: color + "40" }]}>
									<View style={[styles.tagDot, { backgroundColor: color }]} />
									<Text style={styles.tagText}>{tag}</Text>
								</View>
							);
						})}
					</View>
				) : null}

				{/* Departures */}
				<View style={styles.sectionRow}>
					<Text style={styles.sectionTitle}>UPCOMING DEPARTURES</Text>
					<TouchableOpacity onPress={onSchedulesPress} hitSlop={10} accessibilityRole="button" accessibilityLabel="See all schedules">
						<Text style={styles.link}>See all</Text>
					</TouchableOpacity>
				</View>
				<View style={[styles.card, styles.padded]}>{renderDepartures()}</View>

				{/* Tour plan on a map, once a schedule has one */}
				{(() => {
					const planned = (schedules || []).filter((s) => (s.tourPlan || []).length > 0);
					if (!planned.length) return null;
					const next = upcomingOf(planned)[0];
					return (
						<TouchableOpacity style={[styles.card, styles.padded, styles.locationsButton, { marginTop: 12 }]} activeOpacity={0.8}
							onPress={() => navigation.navigate("TourPlanMap", next ? { id: next.id } : {})} accessibilityRole="button" accessibilityLabel="Tour plan map">
							<View style={styles.locationsIcon}><MaterialIcons name="map" size={22} color={PRIMARY} /></View>
							<View style={styles.flex}>
								<Text style={styles.rowTitle}>Tour Plan Map</Text>
								<Text style={styles.rowText} numberOfLines={1}>
									{planned.length === 1 ? "The day-by-day plan on the map" : `Plans of ${planned.length} departures on the map`}
								</Text>
							</View>
							<MaterialIcons name="chevron-right" size={22} color="#9CA3AF" />
						</TouchableOpacity>
					);
				})()}

				{/* Itinerary */}
				{itinerary.length ? (
					<>
						<Text style={[styles.sectionTitle, styles.sectionGap]}>ITINERARY</Text>
						{itinerary.map(({ day, stops }, groupIndex) => (
							<View key={day || "all"} style={[styles.card, styles.padded, groupIndex > 0 && { marginTop: 10 }]}>
								{day ? <Text style={styles.dayTitle}>Day {day}</Text> : null}
								{stops.map((stop, i) => (
									<View key={i} style={styles.itineraryRow}>
										<Text style={styles.itineraryTime}>{stop.time || "–"}</Text>
										<View style={styles.flex}>
											<Text style={styles.rowTitle}>{stop.title || stop.place || "Unnamed stop"}</Text>
											{stop.title && stop.place ? <Text style={styles.rowText}>{stop.place}</Text> : null}
											{stop.waitingTime && stop.waitingTime !== "0 mins" ? <Text style={styles.rowText}>Stays {stop.waitingTime}</Text> : null}
										</View>
									</View>
								))}
							</View>
						))}
					</>
				) : null}

				{/* Preferred vehicles and places, for admins: a card per seat layout, the schedules' layouts first */}
				{appStore.user.isAdmin ? (
					<>
						<Text style={[styles.sectionTitle, styles.sectionGap]}>PREFERRED VEHICLES</Text>
						{(() => {
							const groups = groupBySeatLayout(tour.preferredVehicles || [], tour.scheduleSeatLayouts || []);
							if (!groups.length) {
								return (
									<TouchableOpacity style={[styles.card, styles.padded, styles.locationsButton]} activeOpacity={0.8}
										onPress={() => navigation.navigate("TourEdit")} accessibilityRole="button" accessibilityLabel="No preferred vehicles, add them on Edit Tour">
										<View style={styles.locationsIcon}><MaterialIcons name="directions-bus" size={22} color={PRIMARY} /></View>
										<View style={styles.flex}>
											<Text style={styles.rowTitle}>No preferred vehicles</Text>
											<Text style={styles.rowText} numberOfLines={1}>Add them on Edit Tour</Text>
										</View>
										<MaterialIcons name="chevron-right" size={22} color="#9CA3AF" />
									</TouchableOpacity>
								);
							}
							return (
								<ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.layoutScroll} contentContainerStyle={styles.layoutButtons}>
									{groups.map((group) => {
										const icon = group.key === ANY_VEHICLE_KEY ? "all-inclusive" : group.key === NO_LAYOUT_KEY ? "help-outline" : "event-seat";
										return (
											<TouchableOpacity
												key={group.key}
												style={styles.layoutButton}
												activeOpacity={0.8}
												onPress={() => navigation.navigate("TourPreferredVehicles", { seatLayoutKey: group.key, seatLayoutTitle: group.title, scheduleCount: group.scheduleCount, comfortClasses: group.comfortClasses })}
												accessibilityRole="button"
												accessibilityLabel={`${group.title}, ${group.count} preferred ${group.count === 1 ? "vehicle" : "vehicles"}, ${group.scheduleCount} ${group.scheduleCount === 1 ? "schedule" : "schedules"}`}>
												<View style={styles.layoutTop}>
													<View style={styles.layoutIcon}><MaterialIcons name={icon} size={20} color={PRIMARY} /></View>
													{isSeatLayoutKey(group.key) && (
														<TouchableOpacity style={styles.layoutAdd} hitSlop={8}
															onPress={() => navigation.navigate("SeatLayoutVehicles", { id: group.key, title: group.title, forTour: true, comfortClasses: group.comfortClasses })}
															accessibilityRole="button" accessibilityLabel={`Add vehicles with the ${group.title} layout`}>
															<MaterialIcons name="add" size={18} color="#FFFFFF" />
														</TouchableOpacity>
													)}
												</View>
												<Text style={styles.layoutButtonText} numberOfLines={2}>{group.title}</Text>
												<Text style={[styles.layoutCount, !group.count && group.scheduleCount ? { color: "#B45309" } : null]}>{group.count} {group.count === 1 ? "vehicle" : "vehicles"}</Text>
												{group.key !== ANY_VEHICLE_KEY && group.key !== NO_LAYOUT_KEY && (
													<Text style={styles.classButtonCount}>{group.scheduleCount ? `${group.scheduleCount} ${group.scheduleCount === 1 ? "schedule" : "schedules"}` : "No schedules"}</Text>
												)}
											</TouchableOpacity>
										);
									})}
								</ScrollView>
							);
						})()}

						<Text style={[styles.sectionTitle, styles.sectionGap]}>VEHICLES FOR SCHEDULES</Text>
						{(() => {
							const open = (schedules || []).filter((s) => !["Tour Completed", "Cancelled"].includes(scheduleStatusNow(s)));
							const missing = open.filter((s) => !s.assignedVehicle?.vehicleId).length;
							return (
								<TouchableOpacity style={[styles.card, styles.padded, styles.locationsButton]} activeOpacity={0.8}
									onPress={() => navigation.navigate("TourScheduleVehicles")} accessibilityRole="button" accessibilityLabel="Assign vehicles to schedules">
									<View style={styles.locationsIcon}><MaterialIcons name="directions-bus" size={22} color={PRIMARY} /></View>
									<View style={styles.flex}>
										<Text style={styles.rowTitle}>Assign Vehicles</Text>
										<Text style={[styles.rowText, missing ? { color: "#B45309" } : null]} numberOfLines={1}>
											{!schedules ? "Each schedule's vehicle" : !open.length ? "No open schedules" : missing ? `${missing} of ${open.length} ${open.length === 1 ? "schedule needs" : "schedules need"} a vehicle` : "Every open schedule has its vehicle"}
										</Text>
									</View>
									<MaterialIcons name="chevron-right" size={22} color="#9CA3AF" />
								</TouchableOpacity>
							);
						})()}

						<Text style={[styles.sectionTitle, styles.sectionGap]}>PREFERRED LOCATIONS</Text>
						{(() => {
							const locations: any[] = tour.preferredPlaces || [];
							const tags = PLACE_TAGS.filter((t) => locations.some((l) => (l.tags || []).includes(t.tag)));
							return (
								<TouchableOpacity style={[styles.card, styles.padded, styles.locationsButton]} activeOpacity={0.8}
									onPress={() => navigation.navigate("TourPreferredPlaces")} accessibilityRole="button" accessibilityLabel={`Preferred locations, ${locations.length}`}>
									<View style={styles.locationsIcon}><MaterialIcons name="place" size={22} color={PRIMARY} /></View>
									<View style={styles.flex}>
										<Text style={styles.rowTitle}>Preferred Locations</Text>
										<Text style={styles.rowText} numberOfLines={1}>
											{locations.length ? `${locations.length} ${locations.length === 1 ? "location" : "locations"}${tags.length ? ` · ${tags.map((t) => t.tag).join(", ")}` : ""}` : "Places to stay, eat and visit"}
										</Text>
									</View>
									<MaterialIcons name="chevron-right" size={22} color="#9CA3AF" />
								</TouchableOpacity>
							);
						})()}
					</>
				) : null}

				{/* Notes and contacts */}
				{tour.remarks ? (
					<>
						<Text style={[styles.sectionTitle, styles.sectionGap]}>REMARKS</Text>
						<View style={[styles.card, styles.padded]}><Text style={styles.remarks}>{tour.remarks}</Text></View>
					</>
				) : null}
				{contacts.length ? (
					<>
						<Text style={[styles.sectionTitle, styles.sectionGap]}>CONTACTS</Text>
						<View style={[styles.card, styles.padded]}>
							{contacts.map((contact) => (
								<TouchableOpacity
									key={contact.label}
									style={styles.contact}
									activeOpacity={0.7}
									onPress={() => Linking.openURL(`tel:${contact.number}`).catch(() => undefined)}
									accessibilityRole="button"
									accessibilityLabel={`Call ${contact.label.toLowerCase()}, ${contact.number}`}>
									<View style={[styles.tile, { backgroundColor: "#EEF2FF" }]}><MaterialIcons name={contact.icon} size={20} color={PRIMARY} /></View>
									<View style={styles.flex}>
										<Text style={styles.rowText}>{contact.label}</Text>
										<Text style={styles.rowTitle}>{contact.number}</Text>
									</View>
									<MaterialIcons name="call" size={20} color="#047857" />
								</TouchableOpacity>
							))}
						</View>
					</>
				) : null}
			</ScrollView>

			<View style={[styles.footer, { paddingBottom: 12 + insets.bottom }]}>
				{appStore.user.isAdmin ? (
				<TouchableOpacity style={[styles.btn, styles.secondaryBtn]} activeOpacity={0.85} onPress={onAddSchedulePress} accessibilityRole="button">
					<MaterialIcons name="add" size={20} color={PRIMARY} />
					<Text style={[styles.btnText, { color: PRIMARY }]}>Add Schedule</Text>
				</TouchableOpacity>
				) : null}
				<TouchableOpacity style={[styles.btn, styles.primaryBtn]} activeOpacity={0.85} onPress={onSchedulesPress} accessibilityRole="button">
					<MaterialIcons name="event" size={18} color="#fff" />
					<Text style={styles.btnText}>Schedules</Text>
				</TouchableOpacity>
			</View>
		</View>
	);
};

const styles = StyleSheet.create({
	flex: { flex: 1 },
	screen: { flex: 1, backgroundColor: "#F5F7FF" },
	header: { backgroundColor: "#F5F7FF" },
	// Centred over the full header width, so it keeps clear of the back and Edit buttons by the same margin.
	headerTitleBox: { alignSelf: "stretch", marginHorizontal: 96 },
	headerTitle: { fontWeight: "600", fontSize: 18, color: "#1E1B4B" },
	editBtn: { flexDirection: "row", alignItems: "center", gap: 5, backgroundColor: "#EEF2FF", borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8, marginRight: 4 },
	editText: { fontSize: 13, fontWeight: "700", color: PRIMARY },
	center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24 },
	retryBtn: { marginTop: 18, backgroundColor: PRIMARY, borderRadius: 14, paddingHorizontal: 24, paddingVertical: 12 },
	retryText: { color: "#fff", fontSize: 15, fontWeight: "700" },
	content: { padding: 16, paddingTop: 8, paddingBottom: 28 },

	card: {
		backgroundColor: "#fff", borderRadius: 18,
		shadowColor: "#312E81", shadowOpacity: 0.08, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 3,
	},
	padded: { padding: 14 },
	tile: { width: 36, height: 36, borderRadius: 10, alignItems: "center", justifyContent: "center" },
	divider: { height: StyleSheet.hairlineWidth, backgroundColor: "#E5E7EB", marginVertical: 12 },
	sectionTitle: { marginLeft: 4, fontSize: 12, fontWeight: "700", color: "#6B7280", letterSpacing: 0.8 },
	sectionGap: { marginTop: 20, marginBottom: 8 },
	sectionRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 20, marginBottom: 8 },
	link: { fontSize: 13, fontWeight: "700", color: PRIMARY, marginRight: 4 },
	rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
	// On a narrow phone a long status goes below the time.
	departureTop: { flexWrap: "wrap", rowGap: 3 },
	rowTitle: { flexShrink: 1, fontSize: 15, fontWeight: "700", color: "#1E1B4B" },
	rowText: { fontSize: 13, color: "#6B7280", marginTop: 1 },

	hero: { height: 230, borderRadius: 18, overflow: "hidden", backgroundColor: "#E0E7FF" },
	heroImage: { width: "100%", height: 230 },
	heroEmpty: { alignItems: "center", justifyContent: "center" },
	photoCount: { position: "absolute", top: 12, right: 12, flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: "rgba(17,24,39,0.55)", paddingVertical: 4, paddingHorizontal: 8, borderRadius: 12 },
	photoCountText: { color: "#FFFFFF", fontSize: 12, fontWeight: "600" },

	routeLine: { marginTop: 14, marginHorizontal: 4 },
	facts: { flexDirection: "row", marginTop: 14, paddingVertical: 14, paddingHorizontal: 6 },
	fact: { flex: 1, alignItems: "center" },
	factValue: { fontSize: 17, fontWeight: "800", color: "#1E1B4B", marginTop: 6 },
	factLabel: { fontSize: 12, color: "#6B7280" },

	tags: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 14 },
	tag: { flexDirection: "row", alignItems: "center", gap: 6, borderWidth: 1, borderRadius: 999, paddingHorizontal: 11, paddingVertical: 6 },
	tagDot: { width: 7, height: 7, borderRadius: 4 },
	tagText: { fontSize: 12, fontWeight: "600", color: "#374151" },

	departure: { flexDirection: "row", alignItems: "center", gap: 12 },
	dateTile: { width: 50, height: 54, borderRadius: 12, backgroundColor: "#EEF2FF", alignItems: "center", justifyContent: "center" },
	dateMonth: { fontSize: 11, fontWeight: "700", color: PRIMARY },
	dateDay: { fontSize: 19, fontWeight: "800", color: "#1E1B4B" },
	status: { flexDirection: "row", alignItems: "center", gap: 4, borderWidth: 1, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
	statusText: { fontSize: 11, fontWeight: "700" },
	track: { height: 5, borderRadius: 3, backgroundColor: "#E5E7EB", marginTop: 7, overflow: "hidden" },
	fill: { height: 5, borderRadius: 3 },

	dayTitle: { fontSize: 13, fontWeight: "800", color: PRIMARY, marginBottom: 6 },
	itineraryRow: { flexDirection: "row", gap: 12, paddingVertical: 7 },
	itineraryTime: { width: 70, fontSize: 13, fontWeight: "700", color: "#4B5563", marginTop: 1 },

	layoutScroll: { marginHorizontal: -16 },
	layoutButtons: { gap: 10, paddingHorizontal: 16 },
	layoutButton: { width: 140, alignItems: "flex-start", gap: 6, padding: 14, borderRadius: 16, borderWidth: 1, borderColor: "#E0E7FF", backgroundColor: "#FFFFFF" },
	layoutTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", alignSelf: "stretch" },
	layoutAdd: { width: 28, height: 28, borderRadius: 14, backgroundColor: PRIMARY, alignItems: "center", justifyContent: "center" },
	layoutIcon: { width: 36, height: 36, borderRadius: 12, backgroundColor: "#EEF2FF", alignItems: "center", justifyContent: "center" },
	layoutCount: { fontSize: 12, fontWeight: "700", color: "#374151" },
	layoutButtonText: { fontSize: 14, fontWeight: "800", color: "#1E1B4B", minHeight: 36 },
	classButtonCount: { fontSize: 11, color: "#6B7280" },
	locationsButton: { flexDirection: "row", alignItems: "center", gap: 12 },
	locationsIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: "#EEF2FF", alignItems: "center", justifyContent: "center" },

	remarks: { fontSize: 14, lineHeight: 21, color: "#374151" },
	contact: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 6 },

	empty: { alignItems: "center", paddingVertical: 10 },
	emptyIcon: { width: 52, height: 52, borderRadius: 26, backgroundColor: "#EEF2FF", alignItems: "center", justifyContent: "center" },
	emptyTitle: { fontSize: 15, fontWeight: "800", color: "#1E1B4B", marginTop: 10 },
	emptyText: { fontSize: 13, color: "#6B7280", marginTop: 2, textAlign: "center" },

	footer: { flexDirection: "row", gap: 10, paddingHorizontal: 16, paddingTop: 12, backgroundColor: "#F5F7FF", borderTopWidth: 1, borderTopColor: "#E5E7EB" },
	btn: { flex: 1, flexDirection: "row", gap: 6, alignItems: "center", justifyContent: "center", borderRadius: 16, paddingVertical: 15, paddingHorizontal: 8 },
	primaryBtn: { backgroundColor: PRIMARY },
	secondaryBtn: { backgroundColor: "#EEF2FF" },
	btnText: { color: "#fff", fontSize: 15, fontWeight: "700" },
});

export default TourDetails;
