import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { useNavigation, useRoute } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { observer } from "mobx-react";
import { useStore } from "mobx-store-provider";
import axios from "axios";
import { format, isValid, parseISO } from "date-fns";

import AppStore from "../../../store/AppStore";
import SeatsLayout from "../../../components/bus-seat";
import type { SeatLayout, SelectedSeats } from "../../../components/bus-seat/types";
import { getSeatLayoutCapacity } from "../../../app/seat-layout-capacity";
import { getScheduleStatus } from "../../../app/schedule-format";
import { fullNumber } from "../../../services/phone-number";

const PRIMARY = "#4F46E5";
const FREE_COLOR = "#818CF8";
const CHOSEN_COLOR = "#5FBB80";   // the seat map's own colour for a chosen seat
const BOOKED_COLOR = "#F87171";
const SEAT_IMAGE = require("../../../components/bus-seat/assets/seat.png");

const client = axios.create({ baseURL: "https://routes.lk:7007", timeout: 20000 });

type Bookings = { layout: any; bookings: any[]; maximumSeats: number };

const plural = (count: number): string => `${count} ${count === 1 ? "seat" : "seats"}`;

/** Books seats on one tour schedule for a passenger: choose them on the vehicle's seat map. */
const TourBookingAdd = (): React.ReactElement => {
	const appStore = useStore(AppStore);
	const navigation = useNavigation<any>();
	const insets = useSafeAreaInsets();
	const scheduleId: string = useRoute<any>().params?.id;
	const schedule: any = appStore.tourSchedules.tourSchedules.find((s: any) => s.id === scheduleId);

	const [data, setData] = useState<Bookings | null>(null);
	const [loadError, setLoadError] = useState("");
	// The seat map reads its seats once, so each load shows a new one.
	const [mapVersion, setMapVersion] = useState(0);
	const [chosen, setChosen] = useState<SeatLayout[]>([]);

	const [mobileNumber, setMobileNumber] = useState("");
	const [name, setName] = useState("");
	const [numberError, setNumberError] = useState("");
	const [saving, setSaving] = useState(false);
	const open = useRef(true);

	const config = () => ({ headers: { Accept: "application/json", token: appStore.user.accessToken } });

	const load = async () => {
		setLoadError("");
		setData(null);
		setChosen([]);
		try {
			const response = await client.get(`/tourSchedules/${scheduleId}/bookings`, config());
			if (!Array.isArray(response.data?.bookings)) throw new Error("Unexpected bookings response");
			if (!open.current) return;
			setData(response.data);
			setMapVersion((version) => version + 1);
		} catch (err: any) {
			console.log(err);
			if (open.current) setLoadError(err?.response?.data?.message || "Please check your connection and try again.");
		}
	};

	useEffect(() => {
		open.current = true;
		load();
		return () => { open.current = false; };
	}, []);

	const layout = data?.layout;
	const capacity = getSeatLayoutCapacity(layout);
	const bookings = data?.bookings || [];
	const bookedSeats: number[] = bookings.map((b) => b.seatNumber).filter((seat) => seat != null);
	const withoutSeat = bookings.length - bookedSeats.length;
	const limit = data && data.maximumSeats > 0 ? Math.min(data.maximumSeats, capacity) : capacity;
	const seatsLeft = Math.max(limit - bookings.length, 0);

	const chosenNumbers = chosen.map((seat) => Number(seat.seatNo)).sort((a, b) => a - b);

	const seatMarks: SelectedSeats[] = layout ? [
		...(layout.doorSeatNumbers || []).map((seat: any) => ({ seatNumber: Number(seat), seatType: "door" as const })),
		...(layout.emptySeatNumbers || []).map((seat: any) => ({ seatNumber: Number(seat), seatType: "emptySpace" as const })),
		...bookedSeats.map((seat) => ({ seatNumber: seat, seatType: "blocked" as const })),
	] : [];

	const submit = async () => {
		const number = fullNumber(mobileNumber, appStore.user.countryCode);
		if (number.replace(/\D/g, "").length < 9) {
			setNumberError("Enter the passenger's mobile number");
			return;
		}
		setSaving(true);
		try {
			const { data: saved } = await client.post(`/tourSchedules/${scheduleId}/bookings`,
				{ mobileNumber: number, name: name.trim(), seatNumbers: chosenNumbers }, config());
			// An older server ignores the seats and books one without a number.
			const savedSeats: number[] = (saved?.bookings || []).map((b: any) => b.seatNumber);
			const movedToPayments = saved?.status === "Payments" && getScheduleStatus(schedule?.status).key !== "Payments";
			if (saved?.status) appStore.tourSchedules.setTourScheduleStatus(scheduleId, saved.status);
			if (typeof saved?.bookingsCount === "number") appStore.tourSchedules.setTourScheduleBookedSeats(scheduleId, saved.bookingsCount);
			if (!chosenNumbers.every((seat) => savedSeats.includes(seat))) {
				Alert.alert("Seats not saved", "The booking was made without seat numbers. The server needs to be updated.");
			} else {
				Alert.alert(
					`${plural(chosenNumbers.length)} booked`,
					`${chosenNumbers.length === 1 ? "Seat" : "Seats"} ${chosenNumbers.join(", ")} for ${name.trim() || number}.` +
					(movedToPayments ? " Minimum seats reached, so the schedule moved to Payments." : ""),
				);
			}
			if (open.current) navigation.goBack();
		} catch (err: any) {
			console.log(err);
			if (!open.current) return;
			Alert.alert("Could not book", err?.response?.data?.message || "Please check your connection and try again.");
			// Someone else may have just booked: show the seats as they are now.
			if (err?.response?.status === 409) load();
		} finally {
			if (open.current) setSaving(false);
		}
	};

	if (!data) {
		return (
			<View style={styles.center}>
				{loadError ? (
					<>
						<MaterialIcons name="cloud-off" size={36} color="#9CA3AF" />
						<Text style={styles.centerTitle}>Could not load the seats</Text>
						<Text style={styles.centerText}>{loadError}</Text>
						<TouchableOpacity style={styles.retryButton} onPress={load} accessibilityRole="button">
							<Text style={styles.retryText}>Try again</Text>
						</TouchableOpacity>
					</>
				) : <ActivityIndicator color={PRIMARY} />}
			</View>
		);
	}

	const date = parseISO(schedule?.startDate || "");
	const canBook = chosen.length > 0 && !saving;

	return (
		<KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === "ios" ? "padding" : undefined} keyboardVerticalOffset={insets.top + 56}>
			<ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
				<View style={styles.card}>
					<View style={styles.cardHeader}>
						<View style={{ flex: 1 }}>
							<Text style={styles.cardTitle}>Choose seats</Text>
							<Text style={styles.cardSubtitle} numberOfLines={1}>
								{[isValid(date) ? format(date, "EEE, d MMM yyyy") : "", layout?.title].filter(Boolean).join(" · ")}
							</Text>
						</View>
						<View style={[styles.leftPill, !seatsLeft && styles.fullPill]}>
							<Text style={[styles.leftText, !seatsLeft && styles.fullText]}>{seatsLeft ? `${plural(seatsLeft)} left` : "Fully booked"}</Text>
						</View>
					</View>

					{capacity > 0 ? (
						<>
							<View style={styles.legend}>
								{[["Available", FREE_COLOR], ["Chosen", CHOSEN_COLOR], ["Booked", BOOKED_COLOR]].map(([label, color]) => (
									<View key={label} style={styles.legendItem}>
										<View style={[styles.legendDot, { backgroundColor: color }]} />
										<Text style={styles.legendText}>{label}</Text>
									</View>
								))}
							</View>
							<View pointerEvents={saving ? "none" : "auto"}>
								<SeatsLayout
									key={mapVersion}
									scrollable={false}
									showSeatNumbers
									row={Number(layout.noOfRows)}
									hasFrontRowPassengerSeat={String(layout.hasFrontRowPassengerSeat).toLowerCase() === "true"}
									noOfFoldableSeats={Number(layout.noOfFoldableSeats) || 0}
									layout={{ columnOne: Number(layout.noOfColumnsLeft) || 0, columnTwo: Number(layout.noOfColumnsRight) || 0 }}
									selectedSeats={seatMarks}
									maxSeatToSelect={seatsLeft}
									seatImage={{ image: SEAT_IMAGE, tintColor: FREE_COLOR }}
									blockedSeatImage={{ image: SEAT_IMAGE, tintColor: BOOKED_COLOR }}
									numberTextStyle={styles.seatNumber}
									getBookedSeats={setChosen}
								/>
							</View>
							{withoutSeat > 0 && (
								<View style={styles.notice}>
									<MaterialIcons name="info-outline" size={16} color="#B45309" />
									<Text style={styles.noticeText}>
										{plural(withoutSeat)} booked earlier without a seat number, so {withoutSeat === 1 ? "it isn't" : "they aren't"} marked here.
									</Text>
								</View>
							)}
						</>
					) : (
						<Text style={styles.centerText}>This schedule has no seat layout. Choose one in Edit Schedule first.</Text>
					)}
				</View>

				<View style={styles.card}>
					<Text style={styles.cardTitle}>Passenger</Text>
					<Text style={styles.inputLabel}>Mobile number</Text>
					<TextInput
						style={[styles.input, !!numberError && styles.inputError]}
						value={mobileNumber}
						onChangeText={(value) => { setMobileNumber(value); setNumberError(""); }}
						placeholder="07XXXXXXXX"
						placeholderTextColor="#9CA3AF"
						keyboardType="phone-pad"
						editable={!saving}
					/>
					{!!numberError && <Text style={styles.errorText}>{numberError}</Text>}
					<Text style={styles.inputLabel}>Name (optional)</Text>
					<TextInput
						style={styles.input}
						value={name}
						onChangeText={setName}
						placeholder="Passenger name"
						placeholderTextColor="#9CA3AF"
						autoCapitalize="words"
						returnKeyType="done"
						editable={!saving}
					/>
				</View>
			</ScrollView>

			<View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 12) }]}>
				<View style={{ flex: 1 }}>
					<Text style={styles.footerLabel}>{chosen.length ? `${plural(chosen.length)} chosen` : "No seats chosen"}</Text>
					<Text style={styles.footerSeats} numberOfLines={1}>{chosen.length ? chosenNumbers.join(", ") : "Tap a seat above"}</Text>
				</View>
				<TouchableOpacity
					style={[styles.bookButton, !canBook && styles.bookButtonDisabled]}
					onPress={submit}
					disabled={!canBook}
					activeOpacity={0.85}
					accessibilityRole="button"
					accessibilityState={{ disabled: !canBook }}>
					{saving
						? <ActivityIndicator size="small" color="#FFFFFF" />
						: <Text style={styles.bookButtonText}>{chosen.length > 1 ? `Book ${chosen.length} seats` : "Book seat"}</Text>}
				</TouchableOpacity>
			</View>
		</KeyboardAvoidingView>
	);
};

export default observer(TourBookingAdd);

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: "#F5F7FF" },
	content: { padding: 16 },
	center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 32, backgroundColor: "#F5F7FF" },
	centerTitle: { marginTop: 12, fontSize: 16, fontWeight: "700", color: "#1E1B4B" },
	centerText: { marginTop: 6, fontSize: 14, lineHeight: 20, color: "#6B7280", textAlign: "center" },
	retryButton: { marginTop: 16, paddingHorizontal: 20, paddingVertical: 12, borderRadius: 12, backgroundColor: "#EEF2FF" },
	retryText: { fontSize: 14, fontWeight: "700", color: PRIMARY },
	card: {
		backgroundColor: "#FFFFFF",
		borderRadius: 18,
		padding: 16,
		marginBottom: 16,
		shadowColor: "#312E81",
		shadowOffset: { width: 0, height: 4 },
		shadowOpacity: 0.08,
		shadowRadius: 12,
		elevation: 2,
	},
	cardHeader: { flexDirection: "row", alignItems: "center" },
	cardTitle: { fontSize: 16, fontWeight: "700", color: "#1E1B4B" },
	cardSubtitle: { marginTop: 2, fontSize: 13, color: "#6B7280" },
	leftPill: { marginLeft: 8, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12, backgroundColor: "#D1FAE5" },
	leftText: { fontSize: 12, fontWeight: "700", color: "#047857" },
	fullPill: { backgroundColor: "#FEE2E2" },
	fullText: { color: "#DC2626" },
	legend: { flexDirection: "row", justifyContent: "center", marginVertical: 14 },
	legendItem: { flexDirection: "row", alignItems: "center", marginHorizontal: 10 },
	legendDot: { width: 10, height: 10, borderRadius: 5, marginRight: 6 },
	legendText: { fontSize: 12, color: "#6B7280" },
	seatNumber: { fontSize: 12, fontWeight: "700", color: "#1E1B4B" },
	notice: { flexDirection: "row", marginTop: 12, padding: 10, borderRadius: 12, backgroundColor: "#FEF3C7" },
	noticeText: { flex: 1, marginLeft: 8, fontSize: 13, lineHeight: 18, color: "#B45309" },
	inputLabel: { marginTop: 14, marginBottom: 6, fontSize: 12, fontWeight: "700", color: "#6B7280" },
	input: {
		borderWidth: 1,
		borderColor: "#E5E7EB",
		borderRadius: 12,
		paddingHorizontal: 14,
		paddingVertical: 12,
		fontSize: 16,
		color: "#1E1B4B",
		backgroundColor: "#F9FAFB",
	},
	inputError: { borderColor: "#DC2626" },
	errorText: { marginTop: 4, fontSize: 12, color: "#DC2626" },
	footer: {
		flexDirection: "row",
		alignItems: "center",
		paddingHorizontal: 16,
		paddingTop: 12,
		backgroundColor: "#FFFFFF",
		borderTopWidth: 1,
		borderTopColor: "#E5E7EB",
	},
	footerLabel: { fontSize: 12, color: "#6B7280" },
	footerSeats: { marginTop: 2, fontSize: 16, fontWeight: "700", color: "#1E1B4B" },
	bookButton: { minHeight: 48, minWidth: 130, marginLeft: 12, paddingHorizontal: 20, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: PRIMARY },
	bookButtonDisabled: { opacity: 0.45 },
	bookButtonText: { fontSize: 15, fontWeight: "700", color: "#FFFFFF" },
});
