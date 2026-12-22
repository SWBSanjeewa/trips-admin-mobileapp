import React from "react";
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useNavigation, useRoute } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { observer } from "mobx-react";
import { useStore } from "mobx-store-provider";

import AppStore from "../../../store/AppStore";
import { PlanItem, dayLabel, formatDuration, formatPlanTime, planKindOf, planTitleOf } from "../../../app/tour-plan";

const PRIMARY = "#4F46E5";

/** The earlier Tour Plan page, kept for Edit Schedule: an "Add to Day N" under each day, which opens
 * Add to Plan with that day chosen. The schedule details page opens the newer one (tour-plan). */
const TourPlan = (): React.ReactElement => {
	const appStore = useStore(AppStore);
	const navigation = useNavigation<any>();
	const insets = useSafeAreaInsets();
	const scheduleId: string = (useRoute().params as any)?.id || "";
	const schedule: any = appStore.tourSchedules.tourSchedules.find((s: any) => s.id === scheduleId);

	if (!schedule) {
		return (
			<View style={styles.center}>
				<MaterialIcons name="event-busy" size={36} color="#9CA3AF" />
				<Text style={styles.centerText}>Schedule not found. Go back and open it again.</Text>
			</View>
		);
	}

	const plan: PlanItem[] = schedule.tourPlan || [];
	const isAdmin = appStore.user.isAdmin;
	const locked = ["Cancelled", "Tour Completed"].includes(schedule.status);
	const canEdit = isAdmin && !locked;
	// Every day of the tour, and any later day an item is still on.
	const days = Math.max(Number(schedule.noOfDays) || 1, ...plan.map((item) => item.day), 1);

	const openItem = (day: number, itemId?: string) => navigation.navigate("TourPlanItem", { id: scheduleId, day, itemId });
	const openPlace = (item: PlanItem) => item.latitude && navigation.navigate("LocationAdd", {
		readOnly: true, latitude: Number(item.latitude), longitude: Number(item.longitude), placeName: item.place || planTitleOf(item),
	});

	return (
		<ScrollView style={styles.screen} contentContainerStyle={[styles.content, { paddingBottom: 24 + insets.bottom }]}>
			{locked ? (
				<View style={styles.notice}>
					<MaterialIcons name="lock" size={14} color="#6B7280" />
					<Text style={styles.noticeText}>The plan can't be changed once the tour is {schedule.status === "Cancelled" ? "cancelled" : "completed"}.</Text>
				</View>
			) : null}

			{Array.from({ length: days }, (_, i) => i + 1).map((day) => {
				const items = plan.filter((item) => item.day === day);
				return (
					<View key={day} style={styles.dayBlock}>
						<Text style={styles.dayTitle}>{dayLabel(schedule.startDate, day)}{day > (Number(schedule.noOfDays) || 1) ? " (after the tour's last day)" : ""}</Text>
						<View style={styles.card}>
							{items.length === 0 ? (
								<Text style={styles.empty}>Nothing planned for this day yet.</Text>
							) : items.map((item, index) => {
								const kind = planKindOf(item.kind);
								const last = index === items.length - 1;
								return (
									<TouchableOpacity key={item.id} style={styles.item} activeOpacity={0.7} disabled={!canEdit}
										onPress={() => openItem(day, item.id)} accessibilityRole={canEdit ? "button" : "text"}>
										<View style={styles.timeBox}>
											<Text style={styles.time}>{formatPlanTime(item.time) || "—"}</Text>
											{item.endTime ? <Text style={styles.endTime}>to {formatPlanTime(item.endTime)}</Text> : null}
										</View>
										<View style={styles.rail}>
											<View style={[styles.icon, { backgroundColor: kind.bg }]}>
												<MaterialIcons name={kind.icon} size={16} color={kind.color} />
											</View>
											{!last ? <View style={styles.line} /> : null}
										</View>
										<View style={styles.body}>
											<Text style={styles.title} numberOfLines={2}>{planTitleOf(item)}</Text>
											<Text style={[styles.kind, { color: kind.color }]}>
												{[item.title || (item.kind === "Visit" && item.place) ? item.kind : "", formatDuration(item.durationMinutes)].filter(Boolean).join(" · ") || " "}
											</Text>
											{item.place && planTitleOf(item) !== item.place ? (
												<TouchableOpacity style={styles.placeRow} disabled={!item.latitude} onPress={() => openPlace(item)} hitSlop={6} accessibilityRole="button" accessibilityLabel={`Show ${item.place} on the map`}>
													<MaterialIcons name="location-on" size={13} color={item.latitude ? PRIMARY : "#9CA3AF"} />
													<Text style={[styles.place, item.latitude && { color: PRIMARY }]} numberOfLines={1}>{item.place}</Text>
												</TouchableOpacity>
											) : null}
											{item.note ? <Text style={styles.note}>{item.note}</Text> : null}
										</View>
										{canEdit ? <MaterialIcons name="chevron-right" size={20} color="#D1D5DB" /> : null}
									</TouchableOpacity>
								);
							})}
							{canEdit ? (
								<TouchableOpacity style={styles.add} activeOpacity={0.8} onPress={() => openItem(day)} accessibilityRole="button" accessibilityLabel={`Add to day ${day}`}>
									<MaterialIcons name="add" size={18} color={PRIMARY} />
									<Text style={styles.addText}>Add to Day {day}</Text>
								</TouchableOpacity>
							) : null}
						</View>
					</View>
				);
			})}
		</ScrollView>
	);
};

export default observer(TourPlan);

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: "#F5F7FF" },
	content: { padding: 16 },
	center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 32, gap: 10, backgroundColor: "#F5F7FF" },
	centerText: { fontSize: 14, color: "#6B7280", textAlign: "center" },
	notice: { flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 12 },
	noticeText: { flex: 1, fontSize: 13, color: "#6B7280" },
	dayBlock: { marginBottom: 16 },
	dayTitle: { marginBottom: 8, marginLeft: 4, fontSize: 12, fontWeight: "800", color: "#6B7280", letterSpacing: 0.6, textTransform: "uppercase" },
	card: { backgroundColor: "#FFFFFF", borderRadius: 16, padding: 14, borderWidth: 1, borderColor: "#EEF0F5" },
	empty: { fontSize: 13, color: "#9CA3AF", paddingVertical: 4 },
	item: { flexDirection: "row", alignItems: "flex-start" },
	timeBox: { width: 66, paddingTop: 6 },
	time: { fontSize: 12, fontWeight: "700", color: "#4B5563" },
	endTime: { marginTop: 1, fontSize: 11, color: "#6B7280" },
	rail: { width: 32, alignItems: "center", alignSelf: "stretch" },
	icon: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center" },
	line: { flex: 1, width: 2, minHeight: 14, backgroundColor: "#E5E7EB", marginVertical: 2 },
	body: { flex: 1, marginLeft: 8, paddingBottom: 14, paddingTop: 2 },
	title: { fontSize: 15, fontWeight: "700", color: "#1E1B4B" },
	kind: { marginTop: 1, fontSize: 12, fontWeight: "600" },
	placeRow: { flexDirection: "row", alignItems: "center", gap: 2, marginTop: 3 },
	place: { flexShrink: 1, fontSize: 12, color: "#6B7280" },
	note: { marginTop: 4, fontSize: 12, lineHeight: 17, color: "#6B7280" },
	add: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4, marginTop: 6, height: 42, borderRadius: 12, borderWidth: 1.5, borderStyle: "dashed", borderColor: "#A5B4FC", backgroundColor: "#F5F7FF" },
	addText: { fontSize: 14, fontWeight: "700", color: PRIMARY },
});
