import React, { useCallback, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useFocusEffect, useNavigation, useRoute } from "@react-navigation/native";
import MapView, { Marker, PROVIDER_GOOGLE } from "react-native-maps";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { format, isValid, parseISO } from "date-fns";
import { observer } from "mobx-react";
import { useStore } from "mobx-store-provider";
import axios from "axios";

import AppStore from "../../../store/AppStore";
import SeatsLayout from "../../../components/bus-seat";
import type { SelectedSeats } from "../../../components/bus-seat/types";
import { getSeatLayoutCapacity } from "../../../app/seat-layout-capacity";
import { bookingSeats, countBookedSeats, getScheduleStatus, isBookingOf, isConfirmed, scheduleStatusNow } from "../../../app/schedule-format";
import { BASE_URL } from "../../../config";

const PRIMARY = "#4F46E5";
const FREE_COLOR = "#C7D2FE";
const MINE_COLOR = "#5FBB80";   // the seat map's own colour for a booked seat
const OTHERS_COLOR = "#F87171";
const SEAT_IMAGE = require("../../../components/bus-seat/assets/seat.png");

const client = axios.create({ baseURL: BASE_URL, timeout: 20000 });

const plural = (count: number): string => `${count} ${count === 1 ? "seat" : "seats"}`;

/** The signed-in user's seats on one tour schedule, marked on the vehicle's seat map. Only for looking. */
const TourMyBooking = (): React.ReactElement => {
	const appStore = useStore(AppStore);
	const insets = useSafeAreaInsets();
	const navigation = useNavigation<any>();
	const scheduleId: string = useRoute<any>().params?.id;
	const schedule: any = appStore.tourSchedules.tourSchedules.find((s: any) => s.id === scheduleId);

	const [data, setData] = useState<{ layout: any; bookings: any[] } | null>(null);
	const [loadError, setLoadError] = useState("");
	// The seat map reads its seats once, so each load shows a new one.
	const [mapVersion, setMapVersion] = useState(0);

	const load = async (isActive: () => boolean = () => true) => {
		setLoadError("");
		try {
			const response = await client.get(`/tourSchedules/${scheduleId}/bookings`,
				{ headers: { Accept: "application/json", token: appStore.user.accessToken } });
			if (!Array.isArray(response.data?.bookings)) throw new Error("Unexpected bookings response");
			if (!isActive()) return;
			setData(response.data);
			setMapVersion((version) => version + 1);
		} catch (err: any) {
			console.log(err);
			if (isActive()) setLoadError(err?.response?.data?.message || "Please check your connection and try again.");
		}
	};

	useFocusEffect(useCallback(() => {
		let active = true;
		load(() => active);
		return () => { active = false; };
	}, [scheduleId]));

	if (!data) {
		return (
			<View style={styles.center}>
				{loadError ? (
					<>
						<MaterialIcons name="cloud-off" size={36} color="#9CA3AF" />
						<Text style={styles.centerTitle}>Could not load your booking</Text>
						<Text style={styles.centerText}>{loadError}</Text>
						<TouchableOpacity style={styles.retryButton} onPress={() => load()} accessibilityRole="button">
							<Text style={styles.retryText}>Try again</Text>
						</TouchableOpacity>
					</>
				) : <ActivityIndicator color={PRIMARY} />}
			</View>
		);
	}

	const { layout, bookings } = data;
	const mine = bookings.filter((b) => isBookingOf(b, appStore.user.mobileNumber));
	const mySeats = mine.flatMap(bookingSeats).sort((a, b) => a - b);
	const seatCount = countBookedSeats(mine);
	const withoutNumber = seatCount - mySeats.length;
	const confirmed = countBookedSeats(mine.filter(isConfirmed));
	// Every booking of one user shares a pick-up, but older ones may have none: use the first that has a place on the map.
	const pickups = mine
		.map((b) => ({ place: String(b.getInPlace || "").trim(), latitude: Number(b.getInLatitude), longitude: Number(b.getInLongitude) }))
		.filter((p) => p.place && Number.isFinite(p.latitude) && Number.isFinite(p.longitude) && (p.latitude !== 0 || p.longitude !== 0));
	const pickup = pickups[0];
	const otherPickups = [...new Set(pickups.map((p) => p.place))].filter((place) => place !== pickup?.place);
	const openPickup = () => pickup && navigation.navigate("LocationAdd", {
		readOnly: true, latitude: pickup.latitude, longitude: pickup.longitude, placeName: pickup.place,
	});

	if (!mine.length) {
		return (
			<View style={styles.center}>
				<MaterialIcons name="event-seat" size={36} color="#9CA3AF" />
				<Text style={styles.centerTitle}>You have no bookings on this tour</Text>
			</View>
		);
	}

	const seatMarks: SelectedSeats[] = layout ? [
		...(layout.doorSeatNumbers || []).map((seat: any) => ({ seatNumber: Number(seat), seatType: "door" as const })),
		...(layout.emptySeatNumbers || []).map((seat: any) => ({ seatNumber: Number(seat), seatType: "emptySpace" as const })),
		...bookings.filter((b) => !mine.includes(b)).flatMap(bookingSeats).map((seat) => ({ seatNumber: seat, seatType: "blocked" as const })),
		...mySeats.map((seat) => ({ seatNumber: seat, seatType: "booked" as const })),
	] : [];
	const leaves = parseISO(schedule ? `${schedule.startDate}T${schedule.startTime || "00:00"}` : "");
	const status = schedule ? getScheduleStatus(scheduleStatusNow(schedule)) : null;

	return (
		<ScrollView style={styles.screen} contentContainerStyle={[styles.content, { paddingBottom: 24 + insets.bottom }]}>
			<View style={styles.card}>
				{!!appStore.tour.title && <Text style={styles.tour}>{appStore.tour.title}</Text>}
				{isValid(leaves) && (
					<Text style={styles.date}>{format(leaves, schedule.startTime ? "EEE, d MMM yyyy · h:mm a" : "EEE, d MMM yyyy")}</Text>
				)}
				{status && <Text style={[styles.status, { color: status.fg }]}>{status.label}</Text>}
				<View style={styles.seatsRow}>
					<MaterialIcons name="event-seat" size={22} color="#047857" />
					<View style={styles.seatsTexts}>
						<Text style={styles.seatsLabel}>{mySeats.length === 1 && !withoutNumber ? "Your seat" : `Your ${plural(seatCount)}`}</Text>
						<Text style={styles.seats}>{mySeats.length ? mySeats.join(", ") : "Seat number unknown"}</Text>
					</View>
					<View style={styles.confirmed}>
						<MaterialIcons name={confirmed === seatCount ? "check-circle" : "schedule"} size={14} color={confirmed === seatCount ? "#047857" : "#B45309"} />
						<Text style={[styles.confirmedText, confirmed < seatCount && { color: "#B45309" }]}>
							{confirmed === seatCount ? "Confirmed" : confirmed ? `${confirmed} of ${seatCount} confirmed` : "Pending"}
						</Text>
					</View>
				</View>
			</View>

			<View style={styles.card}>
				<Text style={styles.cardTitle}>Pick-up location</Text>
				{pickup ? (
					<>
						<View style={styles.pickupRow}>
							<MaterialIcons name="location-on" size={22} color={PRIMARY} />
							<Text style={styles.pickupPlace}>{pickup.place}</Text>
						</View>
						{otherPickups.map((place) => (
							<View key={place} style={styles.pickupRow}>
								<MaterialIcons name="location-on" size={22} color="#9CA3AF" />
								<Text style={styles.pickupPlace}>{place}</Text>
							</View>
						))}
						<TouchableOpacity style={styles.pickupMap} activeOpacity={0.85} onPress={openPickup}
							accessibilityRole="button" accessibilityLabel={`Open ${pickup.place} on a full map`}>
							<View pointerEvents="none" style={StyleSheet.absoluteFill}>
								<MapView
									key={`${pickup.latitude},${pickup.longitude}`}
									style={StyleSheet.absoluteFill}
									provider={PROVIDER_GOOGLE}
									initialRegion={{ latitude: pickup.latitude, longitude: pickup.longitude, latitudeDelta: 0.01, longitudeDelta: 0.01 }}
									scrollEnabled={false}
									zoomEnabled={false}
									rotateEnabled={false}
									pitchEnabled={false}
									toolbarEnabled={false}
									liteMode
								>
									<Marker coordinate={{ latitude: pickup.latitude, longitude: pickup.longitude }} pinColor={PRIMARY} />
								</MapView>
							</View>
							<View style={styles.pickupOpen}>
								<MaterialIcons name="open-in-full" size={14} color={PRIMARY} />
								<Text style={styles.pickupOpenText}>Open map</Text>
							</View>
						</TouchableOpacity>
					</>
				) : (
					<Text style={styles.note}>No pick-up location yet. You can choose one from My Bookings on the tour page.</Text>
				)}
			</View>

			<View style={styles.card}>
				<Text style={styles.cardTitle}>Where you sit</Text>
				{!!layout?.title && <Text style={styles.cardSubtitle}>{layout.title}</Text>}
				{getSeatLayoutCapacity(layout) > 0 ? (
					<>
						<View style={styles.legend}>
							{[[mySeats.length === 1 ? "Your seat" : "Your seats", MINE_COLOR], ["Booked", OTHERS_COLOR], ["Free", FREE_COLOR]].map(([label, color]) => (
								<View key={label} style={styles.legendItem}>
									<View style={[styles.legendDot, { backgroundColor: color }]} />
									<Text style={styles.legendText}>{label}</Text>
								</View>
							))}
						</View>
						<View pointerEvents="none">
							<SeatsLayout
								key={mapVersion}
								scrollable={false}
								showSeatNumbers
								row={Number(layout.noOfRows)}
								hasFrontRowPassengerSeat={String(layout.hasFrontRowPassengerSeat).toLowerCase() === "true"}
								noOfFoldableSeats={Number(layout.noOfFoldableSeats) || 0}
								layout={{ columnOne: Number(layout.noOfColumnsLeft) || 0, columnTwo: Number(layout.noOfColumnsRight) || 0 }}
								selectedSeats={seatMarks}
								seatImage={{ image: SEAT_IMAGE, tintColor: FREE_COLOR }}
								blockedSeatImage={{ image: SEAT_IMAGE, tintColor: OTHERS_COLOR }}
								numberTextStyle={styles.seatNumber}
							/>
						</View>
						{withoutNumber > 0 && (
							<Text style={styles.note}>{plural(withoutNumber)} of yours {withoutNumber === 1 ? "has" : "have"} no known seat number, so {withoutNumber === 1 ? "it isn't" : "they aren't"} on the map.</Text>
						)}
					</>
				) : <Text style={styles.note}>This schedule has no seat layout.</Text>}
			</View>
		</ScrollView>
	);
};

export default observer(TourMyBooking);

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: "#F5F7FF" },
	content: { padding: 16 },
	center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 32, backgroundColor: "#F5F7FF" },
	centerTitle: { marginTop: 12, fontSize: 16, fontWeight: "700", color: "#1E1B4B", textAlign: "center" },
	centerText: { marginTop: 6, fontSize: 14, lineHeight: 20, color: "#6B7280", textAlign: "center" },
	retryButton: { marginTop: 16, paddingHorizontal: 20, paddingVertical: 12, borderRadius: 12, backgroundColor: "#EEF2FF" },
	retryText: { fontSize: 14, fontWeight: "700", color: PRIMARY },
	card: { backgroundColor: "#FFFFFF", borderRadius: 16, padding: 16, marginBottom: 16, borderWidth: 1, borderColor: "#EEF0F5" },
	tour: { fontSize: 18, fontWeight: "800", color: "#1E1B4B" },
	date: { marginTop: 4, fontSize: 14, fontWeight: "600", color: "#4B5563" },
	status: { marginTop: 2, fontSize: 13, fontWeight: "700" },
	seatsRow: { flexDirection: "row", alignItems: "center", marginTop: 14, padding: 12, borderRadius: 12, backgroundColor: "#ECFDF5" },
	seatsTexts: { flex: 1, marginLeft: 10 },
	seatsLabel: { fontSize: 12, color: "#047857" },
	seats: { marginTop: 1, fontSize: 20, fontWeight: "800", color: "#065F46" },
	confirmed: { flexDirection: "row", alignItems: "center", marginLeft: 8 },
	confirmedText: { marginLeft: 4, fontSize: 13, fontWeight: "700", color: "#047857" },
	cardTitle: { fontSize: 16, fontWeight: "700", color: "#1E1B4B" },
	cardSubtitle: { marginTop: 2, fontSize: 13, color: "#6B7280" },
	legend: { flexDirection: "row", justifyContent: "center", marginVertical: 14 },
	legendItem: { flexDirection: "row", alignItems: "center", marginHorizontal: 10 },
	legendDot: { width: 10, height: 10, borderRadius: 5, marginRight: 6 },
	legendText: { fontSize: 12, color: "#6B7280" },
	seatNumber: { fontSize: 12, fontWeight: "700", color: "#1E1B4B" },
	pickupRow: { flexDirection: "row", alignItems: "center", marginTop: 10 },
	pickupPlace: { flex: 1, marginLeft: 8, fontSize: 15, fontWeight: "600", color: "#1E1B4B" },
	pickupMap: { marginTop: 12, height: 160, borderRadius: 12, overflow: "hidden", backgroundColor: "#EEF2FF" },
	pickupOpen: { position: "absolute", right: 8, bottom: 8, flexDirection: "row", alignItems: "center", paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, backgroundColor: "#FFFFFF" },
	pickupOpenText: { marginLeft: 4, fontSize: 12, fontWeight: "700", color: PRIMARY },
	note: { marginTop: 12, fontSize: 13, lineHeight: 18, color: "#6B7280" },
});
