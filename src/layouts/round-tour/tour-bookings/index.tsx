import React from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useRoute } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { format, isValid, parseISO } from "date-fns";
import { observer } from "mobx-react";
import { useStore } from "mobx-store-provider";

import AppStore from "../../../store/AppStore";
import { canCancelSchedule, getScheduleStatus, scheduleStatusNow } from "../../../app/schedule-format";
import { ScheduleBookings } from "../tour-schedule-view/extra/schedule-bookings.component";

/** Everyone's bookings on one schedule, for admins. */
const TourBookings = (): React.ReactElement => {
	const appStore = useStore(AppStore);
	const insets = useSafeAreaInsets();
	const id: string = useRoute<any>().params?.id;
	const schedule: any = appStore.tourSchedules.tourSchedules.find((s: any) => s.id === id);

	if (!schedule || !appStore.user.isAdmin) {
		return (
			<View style={styles.missing}>
				<MaterialIcons name="event-busy" size={40} color="#9CA3AF" />
				<Text style={styles.missingText}>{schedule ? "Only admins can see all bookings" : "Schedule not found"}</Text>
			</View>
		);
	}

	const leaves = parseISO(`${schedule.startDate}T${schedule.startTime || "00:00"}`);
	const status = getScheduleStatus(scheduleStatusNow(schedule));
	const booked = Number(schedule.bookedSeats) || 0;
	const max = Number(schedule.maximumSeats) || 0;
	const min = Number(schedule.minimumSeats) || 0;
	const note = max > 0 && booked >= max ? "Fully booked"
		: min > 0 && booked < min ? `${min - booked} more to reach the minimum`
		: max > 0 ? `${max - booked} left` : "";

	return (
		<ScrollView style={styles.screen} contentContainerStyle={[styles.content, { paddingBottom: 24 + insets.bottom }]}>
			<View style={styles.card}>
				<Text style={styles.date}>{isValid(leaves) ? format(leaves, schedule.startTime ? "EEE, d MMM yyyy · h:mm a" : "EEE, d MMM yyyy") : "No date"}</Text>
				<Text style={[styles.status, { color: status.fg }]}>{status.label}</Text>
				<Text style={styles.count}>{booked}<Text style={styles.countOf}>{max > 0 ? ` of ${max}` : ""} {(max || booked) === 1 ? "seat" : "seats"} booked</Text></Text>
				{max > 0 && (
					<View style={styles.track}>
						<View style={[styles.fill, { width: `${Math.min(booked / max, 1) * 100}%` }]} />
					</View>
				)}
				{!!note && <Text style={styles.note}>{note}</Text>}
			</View>
			<ScheduleBookings scheduleId={schedule.id} show="all" status={status.key} canCancel={canCancelSchedule(scheduleStatusNow(schedule))} />
		</ScrollView>
	);
};

export default observer(TourBookings);

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: "#F5F7FF" },
	content: { padding: 16 },
	card: { backgroundColor: "#FFFFFF", borderRadius: 16, padding: 16, marginBottom: 16, borderWidth: 1, borderColor: "#EEF0F5" },
	date: { fontSize: 15, fontWeight: "700", color: "#1E1B4B" },
	status: { marginTop: 2, fontSize: 13, fontWeight: "700" },
	count: { marginTop: 12, fontSize: 28, fontWeight: "800", color: "#1E1B4B" },
	countOf: { fontSize: 15, fontWeight: "600", color: "#6B7280" },
	track: { height: 8, borderRadius: 4, marginTop: 10, backgroundColor: "#EEF2FF", overflow: "hidden" },
	fill: { height: 8, borderRadius: 4, backgroundColor: "#4F46E5" },
	note: { marginTop: 8, fontSize: 13, color: "#6B7280" },
	missing: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24, backgroundColor: "#F5F7FF" },
	missingText: { marginTop: 10, fontSize: 15, fontWeight: "600", color: "#6B7280" },
});
