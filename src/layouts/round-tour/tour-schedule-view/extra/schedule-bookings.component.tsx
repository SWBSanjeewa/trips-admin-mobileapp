import React, { useCallback, useRef, useState } from "react";
import { ActivityIndicator, Alert, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { useStore } from "mobx-store-provider";
import axios from "axios";

import AppStore from "../../../../store/AppStore";

const client = axios.create({ baseURL: "https://routes.lk:7007", timeout: 20000 });

type Booking = { id: string; name?: string; mobileNumber?: string; seatNumber?: number };

const errorMessage = (err: any): string => err?.response?.data?.message || "Please check your connection and try again.";

// By seat; bookings made without choosing a seat come last.
const bySeat = (a: Booking, b: Booking): number => (a.seatNumber ?? Infinity) === (b.seatNumber ?? Infinity) ? 0
	: (a.seatNumber ?? Infinity) - (b.seatNumber ?? Infinity);

type Props = {
	scheduleId: string;
	// Only before the tour starts.
	canCancel: boolean;
};

/** The booked seats of a schedule, each with a button to cancel it. Reloads whenever the page is shown. */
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
			appStore.tourSchedules.setTourScheduleBookedSeats(scheduleId, data.bookings.length);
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

	const cancelBooking = async (booking: Booking) => {
		setCancelling(booking.id);
		try {
			const { data } = await client.delete(`/tourSchedules/${scheduleId}/bookings/${booking.id}`, config());
			latestLoad.current++;
			setBookings((list) => (list || []).filter((b) => b.id !== booking.id));
			appStore.tourSchedules.setTourScheduleBookedSeats(scheduleId, data.bookingsCount);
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
		Alert.alert(
			"Cancel this booking?",
			`${booking.seatNumber ? `Seat ${booking.seatNumber}` : "The seat"} booked for ${who} will be free again. This can't be undone.`,
			[
				{ text: "Keep booking", style: "cancel" },
				{ text: "Cancel booking", style: "destructive", onPress: () => cancelBooking(booking) },
			],
		);
	};

	const renderBooking = (booking: Booking, index: number) => (
		<View key={booking.id || index} style={[styles.row, index > 0 && styles.rowBorder]}>
			<View style={styles.seat} accessibilityLabel={booking.seatNumber ? `Seat ${booking.seatNumber}` : "No seat number"}>
				<Text style={styles.seatLabel}>Seat</Text>
				<Text style={styles.seatNumber}>{booking.seatNumber ?? "–"}</Text>
			</View>
			<View style={styles.person}>
				<Text style={styles.name} numberOfLines={1}>{booking.name || booking.mobileNumber}</Text>
				{!!booking.name && <Text style={styles.number} numberOfLines={1}>{booking.mobileNumber}</Text>}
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
	seat: { width: 46, height: 46, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: "#EEF2FF" },
	seatLabel: { fontSize: 10, color: "#6B7280" },
	seatNumber: { fontSize: 16, fontWeight: "700", color: "#4F46E5" },
	person: { flex: 1, marginHorizontal: 12 },
	name: { fontSize: 15, fontWeight: "600", color: "#1E1B4B" },
	number: { marginTop: 2, fontSize: 13, color: "#6B7280" },
	cancelButton: { minWidth: 72, minHeight: 36, paddingHorizontal: 12, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: "#FEE2E2" },
	cancelText: { fontSize: 13, fontWeight: "700", color: "#DC2626" },
	errorRow: { marginTop: 4 },
	errorText: { fontSize: 13, lineHeight: 18, color: "#6B7280" },
	retry: { marginTop: 8, fontSize: 14, fontWeight: "700", color: "#4F46E5" },
});
