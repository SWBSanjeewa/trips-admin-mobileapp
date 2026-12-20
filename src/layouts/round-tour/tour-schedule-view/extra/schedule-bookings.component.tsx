import React, { useCallback, useRef, useState } from "react";
import { ActivityIndicator, Alert, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useStore } from "mobx-store-provider";
import axios from "axios";

import AppStore from "../../../../store/AppStore";
import { bookingSeats, countBookedSeats } from "../../../../app/schedule-format";

const client = axios.create({ baseURL: "https://routes.lk:7007", timeout: 20000 });

type Booking = { id: string; name?: string; mobileNumber?: string; seatNumbers?: number[] };

const errorMessage = (err: any): string => err?.response?.data?.message || "Please check your connection and try again.";

// By seat; bookings made without choosing a seat come last.
const firstSeat = (booking: Booking): number => bookingSeats(booking)[0] ?? 100000;
const bySeat = (a: Booking, b: Booking): number => firstSeat(a) - firstSeat(b);

type Props = {
	scheduleId: string;
	// Only before the tour starts.
	canCancel: boolean;
};

/** The bookings of a schedule. A whole booking can be cancelled, or one of its seats. Reloads whenever the page is shown. */
export const ScheduleBookings = ({ scheduleId, canCancel }: Props): React.ReactElement => {
	const appStore = useStore(AppStore);
	const [bookings, setBookings] = useState<Booking[] | null>(null);
	const [loadError, setLoadError] = useState("");
	const [cancelling, setCancelling] = useState("");
	const shown = useRef(false);
	// Only the newest load counts: an older answer could bring a cancelled booking back.
	const latestLoad = useRef(0);

	const config = () => ({ headers: { Accept: "application/json", token: appStore.user.accessToken } });

	const load = async () => {
		const thisLoad = ++latestLoad.current;
		const isLatest = () => shown.current && thisLoad === latestLoad.current;
		setLoadError("");
		try {
			const { data } = await client.get(`/tourSchedules/${scheduleId}/bookings`, config());
			if (!Array.isArray(data?.bookings)) throw new Error("Unexpected bookings response");
			if (!isLatest()) return;
			setBookings(data.bookings.slice().sort(bySeat));
			appStore.tourSchedules.setTourScheduleBookedSeats(scheduleId, countBookedSeats(data.bookings));
		} catch (err) {
			console.log(err);
			if (isLatest()) setLoadError(errorMessage(err));
		}
	};

	useFocusEffect(useCallback(() => {
		shown.current = true;
		load();
		return () => { shown.current = false; };
	}, [scheduleId]));

	// The whole booking, or only one of its seats.
	const cancelBooking = async (booking: Booking, seat?: number) => {
		setCancelling(booking.id);
		try {
			const { data } = await client.delete(
				`/tourSchedules/${scheduleId}/bookings/${booking.id}${seat === undefined ? "" : `/seats/${seat}`}`, config());
			latestLoad.current++;
			setBookings((list) => (seat === undefined
				? (list || []).filter((b) => b.id !== booking.id)
				: (list || []).map((b) => (b.id === booking.id ? { ...b, seatNumbers: bookingSeats(b).filter((s) => s !== seat) } : b)).sort(bySeat)));
			appStore.tourSchedules.setTourScheduleBookedSeats(scheduleId, data.bookedSeats);
		} catch (err: any) {
			console.log(err);
			Alert.alert("Could not cancel", errorMessage(err));
			// The list is out of date: cancelled elsewhere, or the tour has started.
			if (err?.response) load();
		} finally {
			setCancelling("");
		}
	};

	const onCancelPress = (booking: Booking) => {
		const who = booking.name || booking.mobileNumber || "this passenger";
		const seats = bookingSeats(booking);
		const what = seats.length > 1 ? `Seats ${seats.join(", ")}` : seats.length ? `Seat ${seats[0]}` : "The seat";
		Alert.alert(
			"Cancel this booking?",
			`${what} booked for ${who} will be free again. This can't be undone.`,
			[
				{ text: "Keep booking", style: "cancel" },
				{ text: "Cancel booking", style: "destructive", onPress: () => cancelBooking(booking) },
			],
		);
	};

	const onSeatPress = (booking: Booking, seat: number) => {
		Alert.alert(
			`Cancel seat ${seat}?`,
			`Only seat ${seat} of ${booking.name || booking.mobileNumber || "this passenger"} will be free again. The other seats stay booked.`,
			[
				{ text: "Keep seat", style: "cancel" },
				{ text: "Cancel seat", style: "destructive", onPress: () => cancelBooking(booking, seat) },
			],
		);
	};

	const renderSeats = (booking: Booking) => {
		const seats = bookingSeats(booking);
		if (!seats.length) return <Text style={styles.number}>1 seat, no number</Text>;
		const removable = canCancel && seats.length > 1 && !!booking.id;
		return (
			<View style={styles.seats}>
				{seats.map((seat) => (
					<TouchableOpacity
						key={seat}
						style={styles.seat}
						onPress={() => onSeatPress(booking, seat)}
						disabled={!removable || !!cancelling}
						accessibilityRole={removable ? "button" : undefined}
						accessibilityLabel={removable ? `Cancel seat ${seat}` : `Seat ${seat}`}>
						<MaterialIcons name="event-seat" size={13} color="#4F46E5" />
						<Text style={styles.seatNumber}>{seat}</Text>
						{removable && <MaterialIcons name="close" size={13} color="#6B7280" style={{ marginLeft: 4 }} />}
					</TouchableOpacity>
				))}
			</View>
		);
	};

	const renderBooking = (booking: Booking, index: number) => (
		<View key={booking.id || index} style={[styles.row, index > 0 && styles.rowBorder]}>
			<View style={styles.person}>
				<Text style={styles.name} numberOfLines={1}>{booking.name || booking.mobileNumber}</Text>
				{!!booking.name && <Text style={styles.number} numberOfLines={1}>{booking.mobileNumber}</Text>}
				{renderSeats(booking)}
			</View>
			{canCancel && !!booking.id && (
				<TouchableOpacity
					style={[styles.cancelButton, !!cancelling && cancelling !== booking.id && { opacity: 0.5 }]}
					onPress={() => onCancelPress(booking)}
					disabled={!!cancelling}
					hitSlop={6}
					accessibilityRole="button"
					accessibilityLabel={`Cancel the booking of ${booking.name || booking.mobileNumber}`}>
					{cancelling === booking.id
						? <ActivityIndicator size="small" color="#DC2626" />
						: <Text style={styles.cancelText}>Cancel</Text>}
				</TouchableOpacity>
			)}
		</View>
	);

	return (
		<View style={styles.card}>
			<Text style={styles.title}>Bookings{bookings?.length ? ` (${bookings.length})` : ""}</Text>
			{loadError ? (
				<View style={styles.errorRow}>
					<Text style={styles.errorText}>Could not load the bookings. {loadError}</Text>
					<TouchableOpacity onPress={load} hitSlop={10} accessibilityRole="button">
						<Text style={styles.retry}>Try again</Text>
					</TouchableOpacity>
				</View>
			) : null}
			{bookings ? (
				bookings.length ? bookings.map(renderBooking) : <Text style={styles.empty}>No bookings yet</Text>
			) : loadError ? null : <ActivityIndicator style={{ marginTop: 12 }} color="#4F46E5" />}
		</View>
	);
};

const styles = StyleSheet.create({
	// Same card as the rest of the page.
	card: {
		backgroundColor: "#FFFFFF",
		borderRadius: 16,
		padding: 16,
		marginBottom: 16,
		borderWidth: 1,
		borderColor: "#EEF0F5",
	},
	title: { fontSize: 15, fontWeight: "700", color: "#111827", marginBottom: 4 },
	empty: { marginTop: 4, fontSize: 14, color: "#6B7280" },
	row: { flexDirection: "row", alignItems: "center", paddingVertical: 10 },
	rowBorder: { borderTopWidth: 1, borderTopColor: "#F3F4F6" },
	seats: { flexDirection: "row", flexWrap: "wrap", marginTop: 6 },
	seat: { flexDirection: "row", alignItems: "center", minHeight: 30, marginRight: 6, marginBottom: 4, paddingHorizontal: 9, borderRadius: 10, backgroundColor: "#EEF2FF" },
	seatNumber: { marginLeft: 4, fontSize: 14, fontWeight: "700", color: "#4F46E5" },
	person: { flex: 1, marginRight: 12 },
	name: { fontSize: 15, fontWeight: "600", color: "#1E1B4B" },
	number: { marginTop: 2, fontSize: 13, color: "#6B7280" },
	cancelButton: { minWidth: 72, minHeight: 36, paddingHorizontal: 12, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: "#FEE2E2" },
	cancelText: { fontSize: 13, fontWeight: "700", color: "#DC2626" },
	errorRow: { marginTop: 4 },
	errorText: { fontSize: 13, lineHeight: 18, color: "#6B7280" },
	retry: { marginTop: 8, fontSize: 14, fontWeight: "700", color: "#4F46E5" },
});
