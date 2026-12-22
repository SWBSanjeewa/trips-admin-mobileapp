import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useNavigation, useRoute } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import MapView, { Marker, Polyline, PROVIDER_GOOGLE } from "react-native-maps";
import { observer } from "mobx-react";
import { useStore } from "mobx-store-provider";
import { format } from "date-fns/format";

import AppStore from "../../../store/AppStore";
import { PlanItem, dayLabel, formatPlanTime, formatPlanTimes, planErrorMessage, planKindOf, planTitleOf, saveTourPlan } from "../../../app/tour-plan";
import { timesFromRoute } from "../../../app/plan-timing";
import { scheduleStatusNow } from "../../../app/schedule-format";
import { RoadRoute, fetchRoadRoute, formatDistance, formatDriveTime, routeKey } from "../../../app/road-route";

const PRIMARY = "#4F46E5";
// A colour for each day's line and pins, repeating after seven days.
const DAY_COLORS = ["#4F46E5", "#059669", "#D97706", "#DC2626", "#0891B2", "#7C3AED", "#DB2777"];
const dayColor = (day: number) => DAY_COLORS[(day - 1) % DAY_COLORS.length];
// Centre of Sri Lanka, for a plan with no places yet.
const FALLBACK = { latitude: 7.8731, longitude: 80.7718, latitudeDelta: 3, longitudeDelta: 3 };
const EDGE = { top: 80, right: 50, bottom: 60, left: 50 };

type Point = { item: PlanItem; n: number; latitude: number; longitude: number };

const pointOf = (item: PlanItem, n: number): Point | null => {
	const latitude = Number(item.latitude), longitude = Number(item.longitude);
	return item.latitude && item.longitude && Number.isFinite(latitude) && Number.isFinite(longitude) ? { item, n, latitude, longitude } : null;
};

const scheduleDate = (startDate: string): string => {
	const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(startDate || "");
	return match ? format(new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])), "EEE, d MMM") : "No date";
};

/** The tour plan of one of the open tour's schedules on a Google map, day by day. */
const TourPlanMap = (): React.ReactElement => {
	const appStore = useStore(AppStore);
	const insets = useSafeAreaInsets();
	// "only": opened from a schedule's own page, so just that schedule, even before it has a plan.
	const params: any = useRoute().params || {};
	const navigation = useNavigation<any>();
	const map = useRef<MapView>(null);

	// The tour's schedules that have a plan, in date order. Tour Details loads them.
	const schedules: any[] = appStore.tourSchedules.tourSchedules
		.filter((s: any) => params.only ? s.id === params.id : (!appStore.tour.id || s.tourId === appStore.tour.id) && (s.tourPlan || []).length > 0)
		.slice()
		.sort((a: any, b: any) => `${a.startDate} ${a.startTime}`.localeCompare(`${b.startDate} ${b.startTime}`));
	// The one asked for, else the next that hasn't finished, else the latest.
	const today = format(new Date(), "yyyy-MM-dd");
	const firstChoice = schedules.find((s) => s.id === params.id)
		|| schedules.find((s) => !["Tour Completed", "Cancelled"].includes(scheduleStatusNow(s)) && (s.startDate || "") >= today)
		|| schedules[schedules.length - 1];
	const [scheduleId, setScheduleId] = useState<string>(firstChoice?.id || "");
	const schedule = schedules.find((s) => s.id === scheduleId) || firstChoice;
	const [day, setDay] = useState(0);   // 0: every day
	const [selected, setSelected] = useState("");
	// Drawn pins are kept as pictures after they have been drawn once, so redraw them when they change.
	const [tracks, setTracks] = useState(true);

	const plan: PlanItem[] = schedule?.tourPlan || [];
	const days = [...new Set(plan.map((item) => item.day))].sort((a, b) => a - b);
	// Numbered in plan order, over the whole tour.
	const allPoints = plan.map((item, i) => pointOf(item, i + 1));
	const shown = plan.map((item, i) => ({ item, n: i + 1, point: allPoints[i] })).filter(({ item }) => !day || item.day === day);
	const points = shown.map((s) => s.point).filter(Boolean) as Point[];
	const withoutPlace = shown.length - points.length;

	// Each day's places in plan order, joined by Google's road route once it has come.
	const dayLines = days.map((d) => {
		const coordinates = (allPoints.filter((p) => p && p.item.day === d) as Point[]).map(({ latitude, longitude }) => ({ latitude, longitude }));
		return { day: d, coordinates, key: coordinates.length > 1 ? routeKey(coordinates) : "" };
	});
	const [roads, setRoads] = useState<Record<string, RoadRoute | "failed">>({});
	const [roadsAsked, setRoadsAsked] = useState(0);   // bumped to try the failed ones again
	const lineKeys = dayLines.map((line) => line.key).join("#");
	useEffect(() => {
		let active = true;
		dayLines.forEach((line) => {
			if (!line.key) return;
			const known = roads[line.key];
			if (known && known !== "failed") return;
			fetchRoadRoute(line.coordinates)
				.then((road) => active && setRoads((all) => ({ ...all, [line.key]: road })))
				.catch((err) => {
					console.log("Road route", err?.response?.data?.error?.message || err?.message);
					if (active) setRoads((all) => ({ ...all, [line.key]: "failed" }));
				});
		});
		return () => { active = false; };
	}, [lineKeys, roadsAsked]);
	const roadOf = (d: number): RoadRoute | null => {
		const line = dayLines.find((l) => l.day === d);
		const road = line?.key ? roads[line.key] : undefined;
		return road && road !== "failed" ? road : null;
	};
	const roadsFailed = dayLines.some((line) => line.key && roads[line.key] === "failed" && (!day || line.day === day));
	// Still waiting for a road route of the days in view.
	const roadsLoading = dayLines.some((line) => line.key && !roads[line.key] && (!day || line.day === day));
	const [timing, setTiming] = useState(false);

	const fit = (animated = true) => {
		if (points.length > 1) map.current?.fitToCoordinates(points, { edgePadding: EDGE, animated });
		else if (points.length === 1) map.current?.animateCamera({ center: points[0], zoom: 13 }, { duration: animated ? 500 : 0 });
	};

	// The whole plan, or the chosen day, in view.
	useEffect(() => {
		const timer = setTimeout(() => fit(), 300);
		return () => clearTimeout(timer);
	}, [scheduleId, day]);
	useEffect(() => {
		setTracks(true);
		const timer = setTimeout(() => setTracks(false), 800);
		return () => clearTimeout(timer);
	}, [scheduleId, day, selected]);

	const onItemPress = (point: Point | null, id: string) => {
		setSelected(id);
		if (point) map.current?.animateCamera({ center: { latitude: point.latitude, longitude: point.longitude }, zoom: 14 }, { duration: 500 });
	};

	if (!schedule) {
		return (
			<View style={styles.center}>
				<MaterialIcons name="map" size={36} color="#9CA3AF" />
				<Text style={styles.centerText}>{params.only ? "Schedule not found. Go back and open it again." : "No schedule of this tour has a plan yet."}</Text>
			</View>
		);
	}

	// Admins change the plan on the Tour Plan page.
	const canEdit = appStore.user.isAdmin && !["Cancelled", "Tour Completed"].includes(schedule.status);

	// Times from the road route, for the chosen day or every day.
	const onSetTimesPress = () => {
		const scope = day ? [day] : days;
		const legsByDay: Record<number, any[]> = {};
		scope.forEach((d) => {
			const line = dayLines.find((l) => l.day === d);
			const road = roadOf(d);
			if (!line?.key) legsByDay[d] = [];
			else if (road) legsByDay[d] = road.legs;
		});
		const result = timesFromRoute(plan, legsByDay, scope, schedule.startTime || "");
		const changed = result.days.reduce((sum, d) => sum + d.changed, 0);
		const lines = result.days.map((d) => d.skipped ? `Day ${d.day}: skipped, ${d.skipped}.`
			: `Day ${d.day}: from ${formatPlanTime(d.startsAt)}, ${d.changed} ${d.changed === 1 ? "time" : "times"} changed${d.pastMidnight ? "; it runs past midnight, so the last items keep their times" : ""}.`);
		if (!changed) {
			Alert.alert("Times already match", lines.join("\n"));
			return;
		}
		Alert.alert("Set times from the route?", `${lines.join("\n")}\n\nEach day starts at its first item's time. Stays are kept, and the driving time from Google is added between places, to the nearest 5 minutes.`, [
			{ text: "Cancel", style: "cancel" },
			{ text: "Set times", onPress: async () => {
				setTiming(true);
				try {
					const saved = await saveTourPlan(schedule.id, result.plan, appStore.user.accessToken);
					appStore.tourSchedules.updateTourScheduleFields(schedule.id, { tourPlan: saved });
				} catch (err) {
					console.log(err);
					Alert.alert("Not saved", planErrorMessage(err));
				} finally {
					setTiming(false);
				}
			} },
		]);
	};
	const onEditPress = () => navigation.navigate("TourPlan", { id: schedule.id });
	const editLink = canEdit ? (
		<TouchableOpacity style={styles.editLink} onPress={onEditPress} hitSlop={8} accessibilityRole="button" accessibilityLabel="Edit the tour plan">
			<MaterialIcons name="edit" size={16} color={PRIMARY} />
			<Text style={styles.editLinkText}>Edit Plan</Text>
		</TouchableOpacity>
	) : null;

	if (!plan.length) {
		return (
			<View style={styles.center}>
				<MaterialIcons name="map" size={36} color="#9CA3AF" />
				<Text style={styles.centerText}>Nothing is planned for {scheduleDate(schedule.startDate)} yet.</Text>
				{canEdit ? (
					<TouchableOpacity style={styles.startButton} onPress={onEditPress} activeOpacity={0.85} accessibilityRole="button">
						<MaterialIcons name="add" size={18} color="#FFFFFF" />
						<Text style={styles.startButtonText}>Plan the Tour</Text>
					</TouchableOpacity>
				) : null}
			</View>
		);
	}

	// One line per day, in plan order.
	const lines = dayLines.filter((line) => line.key && (!day || line.day === day))
		.map((line) => ({ ...line, road: roadOf(line.day) }));

	return (
		<View style={styles.screen}>
			{/* Schedules and days */}
			<View style={styles.filters}>
				{schedules.length > 1 ? (
					<View style={styles.headerRow}>
					<ScrollView style={{ flex: 1 }} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
						{schedules.map((s) => {
							const active = s.id === schedule.id;
							return (
								<TouchableOpacity key={s.id} style={[styles.chip, active && styles.chipActive]} activeOpacity={0.8}
									onPress={() => { setScheduleId(s.id); setDay(0); setSelected(""); }}
									accessibilityRole="radio" accessibilityState={{ selected: active }}>
									<MaterialIcons name="event" size={14} color={active ? "#FFFFFF" : "#4B5563"} />
									<Text style={[styles.chipText, active && { color: "#FFFFFF" }]}>{scheduleDate(s.startDate)}</Text>
								</TouchableOpacity>
							);
						})}
					</ScrollView>
					{editLink}
					</View>
				) : (
					<View style={styles.headerRow}>
						<Text style={[styles.scheduleTitle, { flex: 1 }]}>{scheduleDate(schedule.startDate)}</Text>
						{editLink}
					</View>
				)}
				{days.length > 1 ? (
					<ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.chips, { marginTop: 8 }]}>
						{[0, ...days].map((d) => {
							const active = d === day;
							const color = d ? dayColor(d) : PRIMARY;
							return (
								<TouchableOpacity key={d} style={[styles.dayChip, { borderColor: color }, active && { backgroundColor: color }]} activeOpacity={0.8}
									onPress={() => { setDay(d); setSelected(""); }} accessibilityRole="radio" accessibilityState={{ selected: active }}>
									{d ? <View style={[styles.dayDot, { backgroundColor: active ? "#FFFFFF" : color }]} /> : null}
									<Text style={[styles.dayChipText, { color: active ? "#FFFFFF" : color }]}>{d ? `Day ${d}` : "All days"}</Text>
								</TouchableOpacity>
							);
						})}
					</ScrollView>
				) : null}
			</View>

			<View style={styles.mapBox}>
				<MapView
					ref={map}
					provider={PROVIDER_GOOGLE}
					style={StyleSheet.absoluteFill}
					initialRegion={points.length ? { latitude: points[0].latitude, longitude: points[0].longitude, latitudeDelta: 1, longitudeDelta: 1 } : FALLBACK}
					onMapReady={() => fit(false)}>
					{lines.map((line) => (
						line.road ? (
							<Polyline key={`road_${line.day}`} coordinates={line.road.coordinates} strokeColor={dayColor(line.day)} strokeWidth={5} lineJoin="round" lineCap="round" />
						) : (
							// Straight, dashed, until the road route comes or when it can't be had.
							<Polyline key={`line_${line.day}`} coordinates={line.coordinates} strokeColor={dayColor(line.day)} strokeWidth={3} lineDashPattern={[8, 8]} lineJoin="round" lineCap="round" />
						)
					))}
					{points.map((point) => {
						const kind = planKindOf(point.item.kind);
						const color = dayColor(point.item.day);
						const active = point.item.id === selected;
						return (
							<Marker
								key={`${point.item.id}_${active ? "on" : "off"}`}
								coordinate={{ latitude: point.latitude, longitude: point.longitude }}
								title={`${point.n}. ${planTitleOf(point.item)}`}
								description={[`Day ${point.item.day}`, formatPlanTimes(point.item), point.item.kind, point.item.place !== planTitleOf(point.item) ? point.item.place : ""].filter(Boolean).join(" · ")}
								anchor={{ x: 0.5, y: 0.5 }}
								zIndex={active ? 10 : 1}
								tracksViewChanges={tracks}
								onPress={() => setSelected(point.item.id)}>
								<View style={[styles.pin, { borderColor: color }, active && { backgroundColor: color, transform: [{ scale: 1.15 }] }]}>
									{point.item.kind === "Start" || point.item.kind === "End"
										? <MaterialIcons name={kind.icon} size={14} color={active ? "#FFFFFF" : color} />
										: <Text style={[styles.pinText, { color: active ? "#FFFFFF" : color }]}>{point.n}</Text>}
								</View>
							</Marker>
						);
					})}
				</MapView>
				{points.length ? (
					<TouchableOpacity style={styles.fitButton} onPress={() => { setSelected(""); fit(); }} activeOpacity={0.85}
						accessibilityRole="button" accessibilityLabel="Show the whole plan">
						<MaterialIcons name="zoom-out-map" size={22} color={PRIMARY} />
					</TouchableOpacity>
				) : null}
				{!points.length ? (
					<View style={styles.noPlaces}>
						<Text style={styles.noPlacesText}>No place of {day ? `Day ${day}` : "this plan"} is set on the map yet.</Text>
					</View>
				) : null}
			</View>

			{/* The plan, in order; tap one to go to it */}
			<ScrollView style={styles.list} contentContainerStyle={{ padding: 12, paddingBottom: 12 + insets.bottom }}>
				{canEdit && lines.length ? (
					<TouchableOpacity style={[styles.timesButton, (roadsLoading || timing) && { opacity: 0.6 }]} onPress={onSetTimesPress} disabled={roadsLoading || timing}
						activeOpacity={0.85} accessibilityRole="button" accessibilityLabel={day ? `Set Day ${day}'s times from the route` : "Set times from the route"}>
						{timing ? <ActivityIndicator size="small" color={PRIMARY} /> : <MaterialIcons name="schedule" size={18} color={PRIMARY} />}
						<View style={{ flex: 1 }}>
							<Text style={styles.timesButtonText}>{day ? `Set Day ${day}'s Times from the Route` : "Set Times from the Route"}</Text>
							<Text style={styles.timesButtonHint}>{roadsLoading ? "Waiting for the road route…" : "From each day's first time, with driving times added"}</Text>
						</View>
					</TouchableOpacity>
				) : null}
				{roadsFailed ? (
					<TouchableOpacity style={styles.roadNote} onPress={() => setRoadsAsked((n) => n + 1)} accessibilityRole="button">
						<MaterialIcons name="refresh" size={16} color="#B45309" />
						<Text style={styles.roadNoteText}>Couldn't get the road route, so straight lines are shown. Tap to try again.</Text>
					</TouchableOpacity>
				) : null}
				{withoutPlace > 0 ? (
					<Text style={styles.note}>{withoutPlace} {withoutPlace === 1 ? "item has" : "items have"} no place on the map.</Text>
				) : null}
				{shown.map(({ item, n, point }, i) => {
					const kind = planKindOf(item.kind);
					const newDay = i === 0 || shown[i - 1].item.day !== item.day;
					const active = item.id === selected;
					return (
						<React.Fragment key={item.id}>
							{newDay ? (() => {
								const road = roadOf(item.day);
								return (
									<View style={styles.listDayRow}>
										<Text style={[styles.listDay, { color: dayColor(item.day) }]}>{dayLabel(schedule.startDate, item.day)}</Text>
										{road ? <Text style={styles.listDayRoad}>{formatDistance(road.distanceMeters)} · about {formatDriveTime(road.durationSeconds)} driving</Text> : null}
									</View>
								);
							})() : null}
							<TouchableOpacity style={[styles.row, active && styles.rowActive]} activeOpacity={0.7} disabled={!point}
								onPress={() => onItemPress(point, item.id)} accessibilityRole="button">
								<View style={[styles.rowNumber, { backgroundColor: point ? dayColor(item.day) : "#D1D5DB" }]}>
									<Text style={styles.rowNumberText}>{n}</Text>
								</View>
								<View style={[styles.rowIcon, { backgroundColor: kind.bg }]}>
									<MaterialIcons name={kind.icon} size={15} color={kind.color} />
								</View>
								<View style={{ flex: 1 }}>
									<Text style={styles.rowTitle} numberOfLines={1}>{planTitleOf(item)}</Text>
									<Text style={styles.rowText} numberOfLines={1}>
										{[formatPlanTimes(item), item.kind, item.place && item.place !== planTitleOf(item) ? item.place : "", point ? "" : "not on the map"].filter(Boolean).join(" · ")}
									</Text>
								</View>
								{point ? <MaterialIcons name="my-location" size={18} color={active ? PRIMARY : "#9CA3AF"} /> : null}
							</TouchableOpacity>
						</React.Fragment>
					);
				})}
			</ScrollView>
		</View>
	);
};

export default observer(TourPlanMap);

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: "#F5F7FF" },
	center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 32, gap: 10, backgroundColor: "#F5F7FF" },
	centerText: { fontSize: 14, color: "#6B7280", textAlign: "center" },
	filters: { paddingHorizontal: 12, paddingVertical: 10, backgroundColor: "#FFFFFF", borderBottomWidth: 1, borderBottomColor: "#EEF0F5" },
	headerRow: { flexDirection: "row", alignItems: "center", gap: 8 },
	editLink: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 10, height: 32, borderRadius: 16, backgroundColor: "#EEF2FF" },
	editLinkText: { fontSize: 13, fontWeight: "700", color: PRIMARY },
	startButton: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 6, paddingHorizontal: 18, height: 44, borderRadius: 14, backgroundColor: PRIMARY },
	startButtonText: { fontSize: 15, fontWeight: "700", color: "#FFFFFF" },
	scheduleTitle: { fontSize: 15, fontWeight: "800", color: "#1E1B4B", paddingHorizontal: 4 },
	chips: { gap: 8, paddingRight: 8 },
	chip: { flexDirection: "row", alignItems: "center", gap: 4, height: 34, paddingHorizontal: 12, borderRadius: 17, backgroundColor: "#F3F4F6" },
	chipActive: { backgroundColor: PRIMARY },
	chipText: { fontSize: 13, fontWeight: "700", color: "#4B5563" },
	dayChip: { flexDirection: "row", alignItems: "center", gap: 6, height: 30, paddingHorizontal: 12, borderRadius: 15, borderWidth: 1.5, backgroundColor: "#FFFFFF" },
	dayDot: { width: 8, height: 8, borderRadius: 4 },
	dayChipText: { fontSize: 12, fontWeight: "800" },
	mapBox: { flex: 3 },
	fitButton: {
		position: "absolute", right: 12, bottom: 12, width: 44, height: 44, borderRadius: 22, backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center",
		shadowColor: "#000", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.2, shadowRadius: 4, elevation: 4,
	},
	noPlaces: { position: "absolute", top: 12, left: 12, right: 12, padding: 10, borderRadius: 12, backgroundColor: "rgba(255,255,255,0.95)" },
	noPlacesText: { fontSize: 13, color: "#4B5563", textAlign: "center" },
	pin: { minWidth: 28, height: 28, paddingHorizontal: 4, borderRadius: 14, borderWidth: 2.5, backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center" },
	pinText: { fontSize: 12, fontWeight: "800" },
	list: { flex: 2, backgroundColor: "#F5F7FF", borderTopWidth: 1, borderTopColor: "#E5E7EB" },
	note: { fontSize: 12, color: "#6B7280", marginBottom: 6, marginLeft: 4 },
	listDayRow: { flexDirection: "row", alignItems: "baseline", flexWrap: "wrap", columnGap: 8, marginTop: 6, marginBottom: 6, marginLeft: 4 },
	listDay: { fontSize: 12, fontWeight: "800", letterSpacing: 0.5, textTransform: "uppercase" },
	listDayRoad: { fontSize: 12, color: "#6B7280" },
	roadNote: { flexDirection: "row", alignItems: "center", gap: 6, padding: 10, marginBottom: 8, borderRadius: 10, backgroundColor: "#FFFBEB" },
	timesButton: { flexDirection: "row", alignItems: "center", gap: 10, padding: 12, marginBottom: 8, borderRadius: 12, backgroundColor: "#EEF2FF", borderWidth: 1, borderColor: "#C7D2FE" },
	timesButtonText: { fontSize: 14, fontWeight: "700", color: PRIMARY },
	timesButtonHint: { marginTop: 1, fontSize: 12, color: "#6B7280" },
	roadNoteText: { flex: 1, fontSize: 12, color: "#92400E" },
	row: { flexDirection: "row", alignItems: "center", gap: 10, padding: 10, marginBottom: 6, borderRadius: 12, backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: "#EEF0F5" },
	rowActive: { borderColor: PRIMARY, backgroundColor: "#EEF2FF" },
	rowNumber: { width: 22, height: 22, borderRadius: 11, alignItems: "center", justifyContent: "center" },
	rowNumberText: { fontSize: 11, fontWeight: "800", color: "#FFFFFF" },
	rowIcon: { width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center" },
	rowTitle: { fontSize: 14, fontWeight: "700", color: "#1E1B4B" },
	rowText: { marginTop: 1, fontSize: 12, color: "#6B7280" },
});
