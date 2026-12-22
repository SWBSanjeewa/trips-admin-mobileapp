import React, { useState } from "react";
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useNavigation, useRoute } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { observer } from "mobx-react";
import { useStore } from "mobx-store-provider";

import AppStore from "../../../store/AppStore";
import { PlanItem, dayLabel, formatDuration, formatPlanTime, planErrorMessage, planKindOf, planTitleOf, saveTourPlan } from "../../../app/tour-plan";
import axios from "axios";
import { BASE_URL } from "../../../config";

const PRIMARY = "#4F46E5";
const MAX_PLAN_ITEMS = 100;   // as the server allows

type Stop = { place: string; latitude: string; longitude: string };

const toStop = (p: any): Stop => {
	const lat = Number(p?.latitude), lng = Number(p?.longitude);
	const hasPoint = Number.isFinite(lat) && Number.isFinite(lng) && !(lat === 0 && lng === 0);
	return { place: String(p?.place || "").trim(), latitude: hasPoint ? String(lat) : "", longitude: hasPoint ? String(lng) : "" };
};

// The same place: the same name, or map points within about 200 m.
const samePlace = (a: Stop, b: Stop): boolean => {
	if (a.place && b.place && a.place.toLowerCase() === b.place.toLowerCase()) return true;
	if (!a.latitude || !b.latitude) return false;
	return Math.abs(Number(a.latitude) - Number(b.latitude)) < 0.002 && Math.abs(Number(a.longitude) - Number(b.longitude)) < 0.002;
};

/** Plan items from the tour's stops, all on day 1 (each is moved to its day when edited);
 * when the tour doesn't end where it starts, the way back follows in reverse. */
const planFromStops = (stops: Stop[], startTime: string): PlanItem[] => {
	const item = (stop: Stop, kind: string, time = ""): PlanItem => ({
		id: "", kind, day: 1, time, endTime: "", durationMinutes: 0, title: "", place: stop.place, latitude: stop.latitude, longitude: stop.longitude, note: "",
	});
	const roundTrip = samePlace(stops[0], stops[stops.length - 1]);
	if (roundTrip) {
		return stops.map((stop, i) => item(stop, i === 0 ? "Start" : i === stops.length - 1 ? "End" : "Visit", i === 0 ? startTime : ""));
	}
	const out = stops.map((stop, i) => item(stop, i === 0 ? "Start" : "Visit", i === 0 ? startTime : ""));
	// The turning point is already there, so the way back starts after it.
	const back = stops.slice(0, -1).reverse();
	return [...out, ...back.map((stop, i) => item(stop, i === back.length - 1 ? "End" : "Visit"))];
};

/** A tour schedule's plan, day by day. Admins add to it and change it; each item opens on its own page. */
const TourPlan = (): React.ReactElement => {
	const appStore = useStore(AppStore);
	const navigation = useNavigation<any>();
	const insets = useSafeAreaInsets();
	const scheduleId: string = (useRoute().params as any)?.id || "";
	const schedule: any = appStore.tourSchedules.tourSchedules.find((s: any) => s.id === scheduleId);
	const [copying, setCopying] = useState(false);

	// The tour's stops, from the open tour when it is this one, else asked for.
	const loadStops = async (): Promise<Stop[]> => {
		if (appStore.tour.id && appStore.tour.id === schedule.tourId) return appStore.tour.stoppingsPlaces.map(toStop);
		const { data } = await axios.get(`${BASE_URL}/tours/${schedule.tourId}`, { headers: { Accept: "application/json", token: appStore.user.accessToken }, timeout: 20000 });
		if (!data?.id) throw new Error(data?.message || "Tour not found");
		return (data.stoppingsPlaces || []).map(toStop);
	};

	const copyStops = async (added: PlanItem[]) => {
		setCopying(true);
		try {
			const saved = await saveTourPlan(scheduleId, [...(schedule.tourPlan || []), ...added], appStore.user.accessToken);
			appStore.tourSchedules.updateTourScheduleFields(scheduleId, { tourPlan: saved });
		} catch (err) {
			console.log(err);
			Alert.alert("Not saved", planErrorMessage(err));
		} finally {
			setCopying(false);
		}
	};

	const onCopyStopsPress = async () => {
		setCopying(true);
		let stops: Stop[];
		try {
			stops = (await loadStops()).filter((stop) => stop.place || stop.latitude);
		} catch (err) {
			console.log(err);
			setCopying(false);
			Alert.alert("Couldn't load the tour's stops", planErrorMessage(err));
			return;
		}
		setCopying(false);
		if (stops.length < 2) {
			Alert.alert("Not enough stops", "The tour needs at least two stops. Add them on Edit Tour.");
			return;
		}
		const added = planFromStops(stops, schedule.startTime || "");
		const current: PlanItem[] = schedule.tourPlan || [];
		if (current.length) return;
		if (current.length + added.length > MAX_PLAN_ITEMS) {
			Alert.alert("Too many items", `A plan can have at most ${MAX_PLAN_ITEMS} items. Remove some first.`);
			return;
		}
		const roundTrip = added.length === stops.length;
		const how = roundTrip
			? `The tour ends where it starts, so its ${stops.length} stops are added to Day 1.`
			: `The tour ends at ${stops[stops.length - 1].place || "another place"}, so its ${stops.length} stops and the way back, in reverse, are added to Day 1.`;
		Alert.alert("Copy the tour's stops?", `${how} Open each item to set its day and time.`, [
			{ text: "Cancel", style: "cancel" },
			{ text: `Add ${added.length} items`, onPress: () => copyStops(added) },
		]);
	};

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

	const openItem = (itemId?: string) => navigation.navigate("TourPlanItem", { id: scheduleId, itemId });
	// A new item saved right after this one, on its day.
	const insertAfter = (afterId: string) => navigation.navigate("TourPlanItem", { id: scheduleId, after: afterId });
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

			{canEdit ? (
				// Only to start a plan: once it has items, the button is off.
				<TouchableOpacity style={[styles.copy, plan.length > 0 && styles.copyOff]} activeOpacity={0.8} onPress={onCopyStopsPress} disabled={copying || plan.length > 0}
					accessibilityRole="button" accessibilityState={{ disabled: plan.length > 0 }} accessibilityLabel="Copy from the tour's stops">
					<View style={[styles.copyIcon, plan.length > 0 && { backgroundColor: "#F3F4F6" }]}>
						{copying ? <ActivityIndicator size="small" color={PRIMARY} /> : <MaterialIcons name="alt-route" size={20} color={plan.length > 0 ? "#9CA3AF" : PRIMARY} />}
					</View>
					<View style={{ flex: 1 }}>
						<Text style={[styles.copyTitle, plan.length > 0 && { color: "#9CA3AF" }]}>Copy from Tour Stops</Text>
						<Text style={styles.copyText}>{plan.length > 0
							? "Only for an empty plan. Remove its items to copy the tour's stops again."
							: "Adds the tour's stops, and the way back in reverse when it doesn't end where it starts"}</Text>
					</View>
				</TouchableOpacity>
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
									<React.Fragment key={item.id}>
									<TouchableOpacity style={styles.item} activeOpacity={0.7} disabled={!canEdit}
										onPress={() => openItem(item.id)} accessibilityRole={canEdit ? "button" : "text"}>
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
									{canEdit ? (
										<TouchableOpacity style={[styles.insert, last && styles.insertLast]} activeOpacity={0.6} hitSlop={{ top: 4, bottom: 4 }} onPress={() => insertAfter(item.id)}
											accessibilityRole="button" accessibilityLabel={last ? `Add after ${planTitleOf(item)}` : `Add between ${planTitleOf(item)} and ${planTitleOf(items[index + 1])}`}>
											<View style={styles.insertRail}>
												<View style={styles.insertDot}><MaterialIcons name="add" size={14} color={PRIMARY} /></View>
											</View>
											<Text style={styles.insertText}>Add here</Text>
										</TouchableOpacity>
									) : null}
									</React.Fragment>
								);
							})}
						</View>
					</View>
				);
			})}
			{canEdit ? (
				<TouchableOpacity style={styles.add} activeOpacity={0.8} onPress={() => openItem()} accessibilityRole="button" accessibilityLabel="Add to plan">
					<MaterialIcons name="add" size={18} color={PRIMARY} />
					<Text style={styles.addText}>Add to Plan</Text>
				</TouchableOpacity>
			) : null}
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
	copy: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 16, padding: 14, borderRadius: 16, backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: "#E0E7FF" },
	copyIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: "#EEF2FF", alignItems: "center", justifyContent: "center" },
	copyOff: { backgroundColor: "#F9FAFB", borderColor: "#EEF0F5" },
	copyTitle: { fontSize: 15, fontWeight: "700", color: "#1E1B4B" },
	copyText: { marginTop: 1, fontSize: 12, lineHeight: 17, color: "#6B7280" },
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
	// Lines up with the rail: the time column is 66 wide, the rail 32.
	insert: { flexDirection: "row", alignItems: "center", marginTop: -10, marginBottom: 4, marginLeft: 66 },
	insertLast: { marginBottom: 0 },
	insertRail: { width: 32, alignItems: "center" },
	insertDot: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, borderColor: "#A5B4FC", backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center" },
	insertText: { marginLeft: 8, fontSize: 12, fontWeight: "700", color: PRIMARY },
	body: { flex: 1, marginLeft: 8, paddingBottom: 14, paddingTop: 2 },
	title: { fontSize: 15, fontWeight: "700", color: "#1E1B4B" },
	kind: { marginTop: 1, fontSize: 12, fontWeight: "600" },
	placeRow: { flexDirection: "row", alignItems: "center", gap: 2, marginTop: 3 },
	place: { flexShrink: 1, fontSize: 12, color: "#6B7280" },
	note: { marginTop: 4, fontSize: 12, lineHeight: 17, color: "#6B7280" },
	add: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4, height: 46, borderRadius: 12, borderWidth: 1.5, borderStyle: "dashed", borderColor: "#A5B4FC", backgroundColor: "#F5F7FF" },
	addText: { fontSize: 14, fontWeight: "700", color: PRIMARY },
});
