import React from "react";
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from "react-native";
import { useNavigation } from "@react-navigation/native";
import { observer } from "mobx-react";
import { useStore } from "mobx-store-provider";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { format } from "date-fns/format";

import AppStore from "../../../store/AppStore";
import { getComfortClassStyle, getScheduleStatus, scheduleStatusNow, CANCELLED_STATUS } from "../../../app/schedule-format";

const PRIMARY = "#4F46E5";

const parseDate = (value: string): Date | null => {
	if (!value) return null;
	const [y, m, d] = value.split("-").map(Number);
	return y && m && d ? new Date(y, m - 1, d) : null;
};

const formatTime = (value: string): string => {
	if (!value) return "";
	const [h, min] = value.split(":").map(Number);
	const date = new Date();
	date.setHours(h, min, 0, 0);
	return format(date, "h:mm a");
};

/** For admins: the open tour's schedules with their assigned vehicles. Tap one to assign its vehicle. */
const TourScheduleVehicles = (): React.ReactElement => {
	const appStore = useStore(AppStore);
	const navigation = useNavigation<any>();

	// Tour Details loads this tour's schedules into the store.
	const all: any[] = appStore.tourSchedules.tourSchedules
		.filter((s: any) => !appStore.tour.id || s.tourId === appStore.tour.id)
		.slice()
		.sort((a: any, b: any) => `${a.startDate} ${a.startTime}`.localeCompare(`${b.startDate} ${b.startTime}`));
	const isClosed = (s: any) => {
		const key = getScheduleStatus(scheduleStatusNow(s)).key;
		return key === CANCELLED_STATUS.key || key === "Tour Completed";
	};
	const open = all.filter((s) => !isClosed(s));
	const closed = all.filter(isClosed);
	const missing = open.filter((s) => !s.assignedVehicle?.vehicleId).length;

	const renderSchedule = (schedule: any) => {
		const start = parseDate(schedule.startDate);
		const status = getScheduleStatus(scheduleStatusNow(schedule));
		const comfortClass: string = schedule.comfortClass || "";
		const classStyle = comfortClass ? getComfortClassStyle(comfortClass) : null;
		const assigned = schedule.assignedVehicle;
		const days = Math.max(Number(schedule.noOfDays) || 1, 1);
		return (
			<TouchableOpacity key={schedule.id} style={styles.card} activeOpacity={0.8}
				onPress={() => navigation.navigate("TourScheduleAssignVehicle", { id: schedule.id })}
				accessibilityRole="button"
				accessibilityLabel={`${start ? format(start, "d MMMM yyyy") : "No date"}, ${assigned ? `vehicle ${assigned.vehicleTitle || assigned.regNumber}` : "no vehicle assigned"}`}>
				<View style={styles.row}>
					<View style={styles.dateTile}>
						<Text style={styles.dateMonth}>{start ? format(start, "MMM").toUpperCase() : "—"}</Text>
						<Text style={styles.dateDay}>{start ? format(start, "d") : "?"}</Text>
					</View>
					<View style={{ flex: 1 }}>
						<Text style={styles.title} numberOfLines={1}>{start ? format(start, "EEE, d MMM yyyy") : "No date"}</Text>
						<Text style={styles.text} numberOfLines={1}>{[formatTime(schedule.startTime), `${days} ${days === 1 ? "day" : "days"}`].filter(Boolean).join(" · ")}</Text>
						<View style={styles.chips}>
							<View style={[styles.chip, { backgroundColor: status.bg, borderColor: status.border }]}>
								<MaterialIcons name={status.icon} size={12} color={status.fg} />
								<Text style={[styles.chipText, { color: status.fg }]}>{status.label}</Text>
							</View>
							{classStyle ? (
								<View style={[styles.chip, { backgroundColor: classStyle.bg, borderColor: classStyle.border }]}>
									<MaterialIcons name={classStyle.icon} size={12} color={classStyle.fg} />
									<Text style={[styles.chipText, { color: classStyle.fg }]}>{comfortClass}</Text>
								</View>
							) : (
								<View style={[styles.chip, styles.chipGrey]}>
									<Text style={[styles.chipText, { color: "#6B7280" }]}>No comfort class</Text>
								</View>
							)}
						</View>
					</View>
					<MaterialIcons name="chevron-right" size={22} color="#9CA3AF" />
				</View>
				{assigned ? (
					<View style={[styles.vehicle, styles.vehicleSet]}>
						<MaterialIcons name="directions-bus" size={18} color="#047857" />
						<View style={{ flex: 1, marginLeft: 8 }}>
							<Text style={styles.vehicleTitle} numberOfLines={1}>{assigned.vehicleTitle || assigned.regNumber || "Assigned vehicle"}</Text>
							<Text style={styles.text} numberOfLines={1}>{[assigned.regNumber, assigned.transportServiceName].filter(Boolean).join(" · ")}</Text>
						</View>
					</View>
				) : (
					<View style={[styles.vehicle, styles.vehicleMissing]}>
						<MaterialIcons name="report-problem" size={18} color="#B45309" />
						<Text style={styles.missingText}>No vehicle assigned</Text>
						{isClosed(schedule) ? null : <Text style={styles.assignText}>Assign</Text>}
					</View>
				)}
			</TouchableOpacity>
		);
	};

	if (!all.length) {
		return (
			<View style={styles.emptyState}>
				<MaterialIcons name="event-busy" size={40} color="#9CA3AF" />
				<Text style={styles.emptyTitle}>No schedules</Text>
				<Text style={styles.emptyText}>Add a schedule to this tour, then assign its vehicle here.</Text>
			</View>
		);
	}

	return (
		<ScrollView style={styles.screen} contentContainerStyle={styles.content}>
			<View style={[styles.banner, missing ? styles.bannerWarn : styles.bannerOk]}>
				<MaterialIcons name={missing ? "info-outline" : "check-circle"} size={18} color={missing ? "#B45309" : "#047857"} />
				<Text style={[styles.bannerText, { color: missing ? "#92400E" : "#065F46" }]}>
					{missing
						? `${missing} of ${open.length} ${open.length === 1 ? "schedule needs" : "schedules need"} a vehicle. A tour needs one before Tour Ready.`
						: open.length ? "Every open schedule has its vehicle." : "No open schedules."}
				</Text>
			</View>
			{open.map(renderSchedule)}
			{closed.length ? (
				<>
					<Text style={styles.sectionTitle}>COMPLETED AND CANCELLED</Text>
					{closed.map(renderSchedule)}
				</>
			) : null}
		</ScrollView>
	);
};

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: "#F5F7FB" },
	content: { padding: 16, paddingBottom: 32 },
	banner: { flexDirection: "row", alignItems: "center", gap: 8, padding: 12, borderRadius: 12, marginBottom: 14, borderWidth: 1 },
	bannerWarn: { backgroundColor: "#FFFBEB", borderColor: "#FDE68A" },
	bannerOk: { backgroundColor: "#ECFDF5", borderColor: "#A7F3D0" },
	bannerText: { flex: 1, fontSize: 13, lineHeight: 18, fontWeight: "600" },
	sectionTitle: { fontSize: 12, fontWeight: "800", color: "#6B7280", letterSpacing: 0.5, marginTop: 8, marginBottom: 10 },
	card: {
		backgroundColor: "#FFFFFF", borderRadius: 16, padding: 14, marginBottom: 12, borderWidth: 1, borderColor: "#EEF0F5",
		shadowColor: "#1E1B4B", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 8, elevation: 2,
	},
	row: { flexDirection: "row", alignItems: "center", gap: 12 },
	dateTile: { width: 50, height: 54, borderRadius: 12, backgroundColor: "#EEF2FF", alignItems: "center", justifyContent: "center" },
	dateMonth: { fontSize: 11, fontWeight: "700", color: PRIMARY },
	dateDay: { fontSize: 19, fontWeight: "800", color: "#1E1B4B" },
	title: { fontSize: 15, fontWeight: "800", color: "#1E1B4B" },
	text: { marginTop: 1, fontSize: 12, color: "#6B7280" },
	chips: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 6 },
	chip: { flexDirection: "row", alignItems: "center", gap: 4, borderWidth: 1, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
	chipGrey: { backgroundColor: "#F3F4F6", borderColor: "#E5E7EB" },
	chipText: { fontSize: 11, fontWeight: "700" },
	vehicle: { flexDirection: "row", alignItems: "center", marginTop: 12, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 12 },
	vehicleSet: { backgroundColor: "#ECFDF5" },
	vehicleMissing: { backgroundColor: "#FFFBEB" },
	vehicleTitle: { fontSize: 14, fontWeight: "800", color: "#065F46" },
	missingText: { flex: 1, marginLeft: 8, fontSize: 13, fontWeight: "700", color: "#92400E" },
	assignText: { fontSize: 13, fontWeight: "700", color: PRIMARY },
	emptyState: { flex: 1, alignItems: "center", justifyContent: "center", padding: 32, backgroundColor: "#F5F7FB" },
	emptyTitle: { marginTop: 12, fontSize: 16, fontWeight: "700", color: "#1E1B4B" },
	emptyText: { marginTop: 4, fontSize: 13, color: "#6B7280", textAlign: "center" },
});

export default observer(TourScheduleVehicles);
