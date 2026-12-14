import React from "react";
import { StyleSheet, View, ScrollView, Text as RNText, TouchableOpacity } from "react-native";
import { observer } from "mobx-react";
import { useStore } from "mobx-store-provider";
import { useRoute } from "@react-navigation/native";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import AppStore from "../../../store/AppStore";

const PRIMARY = "#4F46E5";
const PREVIEW_STOPS = 5;

const DIRECTIONS = {
	RouteBusJourney: {
		label: "Journey",
		tagline: "Outbound trip",
		icon: "arrow-forward" as const,
		color: "#047857",
		tint: "#D1FAE5",
	},
	RouteBusReturnJourney: {
		label: "Return journey",
		tagline: "Trip back",
		icon: "arrow-back" as const,
		color: "#0E7490",
		tint: "#CFFAFE",
	},
};

const plural = (n: number, one: string, many = one + "s") => `${n} ${n === 1 ? one : many}`;

const RouteBusJourneyAdd = ({ navigation }): React.ReactElement => {

	const route = useRoute<any>();
	const appStore = useStore(AppStore);
	const routeBus = appStore.routeBus;

	const journeyType: "RouteBusJourney" | "RouteBusReturnJourney" =
		route.params?.journeyType === "RouteBusReturnJourney" ? "RouteBusReturnJourney" : "RouteBusJourney";
	const dir = DIRECTIONS[journeyType];
	const journey = journeyType === "RouteBusReturnJourney" ? routeBus.returnJourney : routeBus.journey;

	const stops: any[] = journey?.stoppings?.slice() || [];
	const schedules: any[] = journey?.schedules?.slice() || [];
	const timetableCount = schedules.reduce((n, s) => n + (s.timetables?.length || 0), 0);
	const turnCount = schedules.reduce(
		(n, s) => n + (s.timetables || []).reduce((m: number, t: any) => m + (t.turns?.length || 0), 0), 0);

	// Before the journey has its own stops, show the ends from the route's stop list (reversed for the return trip).
	const routeStops: any[] = routeBus.stoppingPlaces?.slice() || [];
	const fallbackEnds = journeyType === "RouteBusReturnJourney" ? [...routeStops].reverse() : routeStops;
	const from = stops[0]?.place || fallbackEnds[0]?.place || "";
	const to = (stops.length > 1 ? stops[stops.length - 1]?.place : "") || (fallbackEnds.length > 1 ? fallbackEnds[fallbackEnds.length - 1]?.place : "");

	const onStopsPress = () =>
		navigation.navigate("RouteBusJourneyStoppingsList", { id: appStore.routeBus.objectId, journeyType });
	const onSchedulesPress = () =>
		navigation.navigate("RouteBusJourneySchedulesList", { id: appStore.routeBus.objectId, journeyType });

	// Show the first few and the last stop, with a "+N more" line in between.
	const previewStops = stops.length <= PREVIEW_STOPS
		? stops.map((s, i) => ({ s, i }))
		: [...stops.slice(0, PREVIEW_STOPS - 1).map((s, i) => ({ s, i })), { s: stops[stops.length - 1], i: stops.length - 1 }];
	const hiddenCount = stops.length - previewStops.length;

	const isReady = stops.length >= 2 && schedules.length > 0;

	return (
		<ScrollView style={styles.screen} contentContainerStyle={styles.content}>

			{/* Header */}
			<View style={styles.hero}>
				<View style={styles.heroTop}>
					<View style={[styles.dirIcon, { backgroundColor: dir.tint }]}>
						<MaterialIcons name={dir.icon} size={22} color={dir.color} />
					</View>
					<View style={{ flex: 1 }}>
						<RNText style={[styles.heroTag, { color: dir.color }]}>{dir.tagline.toUpperCase()}</RNText>
						<RNText style={styles.heroTitle} numberOfLines={1}>
							{routeBus.routeNo ? `${routeBus.routeNo} · ` : ""}{routeBus.title || dir.label}
						</RNText>
					</View>
					<View style={[styles.statusPill, isReady ? styles.statusReady : styles.statusTodo]}>
						<MaterialIcons name={isReady ? "check-circle" : "pending"} size={13} color={isReady ? "#047857" : "#B45309"} />
						<RNText style={[styles.statusText, { color: isReady ? "#047857" : "#B45309" }]}>
							{isReady ? "Ready" : "In progress"}
						</RNText>
					</View>
				</View>

				<View style={styles.endsRow}>
					<View style={{ flex: 1 }}>
						<RNText style={styles.endLabel}>FROM</RNText>
						<RNText style={[styles.endPlace, !from && styles.endPlaceEmpty]} numberOfLines={1}>{from || "Not set"}</RNText>
					</View>
					<View style={[styles.endArrow, { backgroundColor: dir.tint }]}>
						<MaterialIcons name="arrow-forward" size={16} color={dir.color} />
					</View>
					<View style={{ flex: 1, alignItems: "flex-end" }}>
						<RNText style={styles.endLabel}>TO</RNText>
						<RNText style={[styles.endPlace, !to && styles.endPlaceEmpty]} numberOfLines={1}>{to || "Not set"}</RNText>
					</View>
				</View>

				<View style={styles.stats}>
					<View style={styles.stat}>
						<RNText style={styles.statValue}>{stops.length}</RNText>
						<RNText style={styles.statLabel}>{stops.length === 1 ? "Stop" : "Stops"}</RNText>
					</View>
					<View style={styles.statDivider} />
					<View style={styles.stat}>
						<RNText style={styles.statValue}>{schedules.length}</RNText>
						<RNText style={styles.statLabel}>{schedules.length === 1 ? "Schedule" : "Schedules"}</RNText>
					</View>
					<View style={styles.statDivider} />
					<View style={styles.stat}>
						<RNText style={styles.statValue}>{timetableCount}</RNText>
						<RNText style={styles.statLabel}>{timetableCount === 1 ? "Timetable" : "Timetables"}</RNText>
					</View>
					<View style={styles.statDivider} />
					<View style={styles.stat}>
						<RNText style={styles.statValue}>{turnCount}</RNText>
						<RNText style={styles.statLabel}>{turnCount === 1 ? "Turn" : "Turns"}</RNText>
					</View>
				</View>
			</View>

			{/* Stops */}
			<View style={styles.sectionHeader}>
				<View style={[styles.stepBadge, stops.length >= 2 && styles.stepDone]}>
					{stops.length >= 2
						? <MaterialIcons name="check" size={13} color="#FFFFFF" />
						: <RNText style={styles.stepText}>1</RNText>}
				</View>
				<RNText style={styles.sectionTitle}>Stops</RNText>
			</View>
			<View style={styles.panel}>
				{stops.length === 0 ? (
					<TouchableOpacity style={styles.emptyRow} onPress={onStopsPress} activeOpacity={0.8}>
						<View style={[styles.rowIcon, { backgroundColor: "#EEF2FF" }]}>
							<MaterialIcons name="add-location-alt" size={20} color={PRIMARY} />
						</View>
						<View style={{ flex: 1 }}>
							<RNText style={styles.rowTitle}>Add stops</RNText>
							<RNText style={styles.rowSubtitle}>Where the bus stops on this trip, in order</RNText>
						</View>
						<MaterialIcons name="chevron-right" size={22} color="#9CA3AF" />
					</TouchableOpacity>
				) : (
					<>
						<View style={styles.timeline}>
							{previewStops.map(({ s, i }, n) => {
								const isFirst = i === 0;
								const isLast = i === stops.length - 1;
								const showGap = hiddenCount > 0 && n === previewStops.length - 1;
								return (
									<React.Fragment key={i + "_" + s.place}>
										{showGap && (
											<View style={styles.stopRow}>
												<View style={styles.rail}>
													<View style={[styles.railLine, styles.railDashed]} />
												</View>
												<RNText style={styles.moreText}>+{plural(hiddenCount, "more stop")}</RNText>
											</View>
										)}
										<View style={styles.stopRow}>
											<View style={styles.rail}>
												<View style={[styles.railLine, isFirst && styles.railHidden]} />
												<View style={[styles.dot, (isFirst || isLast) && { backgroundColor: dir.color, borderColor: dir.color, width: 12, height: 12, borderRadius: 6 }]} />
												<View style={[styles.railLine, isLast && styles.railHidden]} />
											</View>
											<RNText style={[styles.stopName, (isFirst || isLast) && styles.stopNameEnd]} numberOfLines={1}>{s.place}</RNText>
											{!!s.duration && <RNText style={styles.stopTime}>{s.duration}</RNText>}
										</View>
									</React.Fragment>
								);
							})}
						</View>
						<TouchableOpacity style={styles.panelLink} onPress={onStopsPress} activeOpacity={0.8}>
							<MaterialIcons name="edit-location-alt" size={18} color={PRIMARY} />
							<RNText style={styles.panelLinkText}>Manage stops</RNText>
							<MaterialIcons name="chevron-right" size={20} color={PRIMARY} />
						</TouchableOpacity>
					</>
				)}
			</View>

			{/* Schedules */}
			<View style={styles.sectionHeader}>
				<View style={[styles.stepBadge, schedules.length > 0 && styles.stepDone]}>
					{schedules.length > 0
						? <MaterialIcons name="check" size={13} color="#FFFFFF" />
						: <RNText style={styles.stepText}>2</RNText>}
				</View>
				<RNText style={styles.sectionTitle}>Schedules</RNText>
			</View>
			<View style={styles.panel}>
				{schedules.length === 0 ? (
					<TouchableOpacity style={styles.emptyRow} onPress={onSchedulesPress} activeOpacity={0.8}>
						<View style={[styles.rowIcon, { backgroundColor: "#FEF3C7" }]}>
							<MaterialIcons name="event-note" size={20} color="#B45309" />
						</View>
						<View style={{ flex: 1 }}>
							<RNText style={styles.rowTitle}>Add a schedule</RNText>
							<RNText style={styles.rowSubtitle}>Date ranges with their timetables and turns</RNText>
						</View>
						<MaterialIcons name="chevron-right" size={22} color="#9CA3AF" />
					</TouchableOpacity>
				) : (
					<>
						{schedules.map((s, i) => {
							const tts = s.timetables?.length || 0;
							const turns = (s.timetables || []).reduce((m: number, t: any) => m + (t.turns?.length || 0), 0);
							const range = s.fromDate || s.toDate
								? `${s.fromDate || "…"}  →  ${s.toDate || "ongoing"}`
								: "No dates set";
							return (
								<View key={i} style={[styles.scheduleRow, i > 0 && styles.rowDivider]}>
									<View style={[styles.rowIcon, { backgroundColor: "#FEF3C7" }]}>
										<MaterialIcons name="date-range" size={18} color="#B45309" />
									</View>
									<View style={{ flex: 1 }}>
										<RNText style={styles.rowTitle} numberOfLines={1}>{range}</RNText>
										<RNText style={styles.rowSubtitle}>
											{plural(tts, "timetable")} · {plural(turns, "turn")}
										</RNText>
									</View>
								</View>
							);
						})}
						<TouchableOpacity style={styles.panelLink} onPress={onSchedulesPress} activeOpacity={0.8}>
							<MaterialIcons name="edit-calendar" size={18} color={PRIMARY} />
							<RNText style={styles.panelLinkText}>Manage schedules</RNText>
							<MaterialIcons name="chevron-right" size={20} color={PRIMARY} />
						</TouchableOpacity>
					</>
				)}
			</View>

			<RNText style={styles.hint}>
				This is saved with the route when you tap Create Route Bus.
			</RNText>
		</ScrollView>
	);
};

const shadow = {
	shadowColor: "#312E81",
	shadowOffset: { width: 0, height: 4 },
	shadowOpacity: 0.08,
	shadowRadius: 10,
	elevation: 3,
};

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: "#F5F7FF" },
	content: { padding: 14, paddingBottom: 40 },

	hero: { backgroundColor: "#FFFFFF", borderRadius: 22, padding: 16, ...shadow },
	heroTop: { flexDirection: "row", alignItems: "center" },
	dirIcon: { width: 44, height: 44, borderRadius: 14, alignItems: "center", justifyContent: "center", marginRight: 12 },
	heroTag: { fontSize: 11, fontWeight: "800", letterSpacing: 1 },
	heroTitle: { fontSize: 18, fontWeight: "800", color: "#1E1B4B", marginTop: 1 },
	statusPill: {
		flexDirection: "row", alignItems: "center", borderRadius: 999, paddingVertical: 4, paddingHorizontal: 8, marginLeft: 8,
	},
	statusReady: { backgroundColor: "#D1FAE5" },
	statusTodo: { backgroundColor: "#FEF3C7" },
	statusText: { fontSize: 11, fontWeight: "800", marginLeft: 3 },

	endsRow: {
		flexDirection: "row", alignItems: "center", marginTop: 16, paddingTop: 14,
		borderTopWidth: 1, borderTopColor: "#F3F4F6",
	},
	endLabel: { fontSize: 10, fontWeight: "800", color: "#9CA3AF", letterSpacing: 1 },
	endPlace: { fontSize: 16, fontWeight: "800", color: "#111827", marginTop: 2 },
	endPlaceEmpty: { color: "#D1D5DB" },
	endArrow: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center", marginHorizontal: 10 },

	stats: {
		flexDirection: "row", marginTop: 16, backgroundColor: "#F9FAFB", borderRadius: 14, paddingVertical: 10,
	},
	stat: { flex: 1, alignItems: "center" },
	statValue: { fontSize: 18, fontWeight: "800", color: "#1E1B4B" },
	statLabel: { fontSize: 11, color: "#6B7280", marginTop: 1 },
	statDivider: { width: 1, backgroundColor: "#E5E7EB", marginVertical: 4 },

	sectionHeader: { flexDirection: "row", alignItems: "center", marginTop: 22, marginBottom: 8, marginLeft: 4 },
	stepBadge: {
		width: 20, height: 20, borderRadius: 10, backgroundColor: "#E5E7EB",
		alignItems: "center", justifyContent: "center", marginRight: 8,
	},
	stepDone: { backgroundColor: "#10B981" },
	stepText: { fontSize: 11, fontWeight: "800", color: "#4B5563" },
	sectionTitle: { fontSize: 12, fontWeight: "800", color: "#6B7280", textTransform: "uppercase", letterSpacing: 0.8 },

	panel: { backgroundColor: "#FFFFFF", borderRadius: 18, overflow: "hidden", ...shadow },
	emptyRow: { flexDirection: "row", alignItems: "center", padding: 14 },
	rowIcon: { width: 36, height: 36, borderRadius: 10, alignItems: "center", justifyContent: "center", marginRight: 12 },
	rowTitle: { fontSize: 15, fontWeight: "700", color: "#111827" },
	rowSubtitle: { fontSize: 13, color: "#6B7280", marginTop: 1 },
	rowDivider: { borderTopWidth: 1, borderTopColor: "#F3F4F6" },

	timeline: { paddingHorizontal: 14, paddingTop: 10, paddingBottom: 6 },
	stopRow: { flexDirection: "row", alignItems: "center", minHeight: 34 },
	rail: { width: 20, alignItems: "center", alignSelf: "stretch" },
	railLine: { flex: 1, width: 2, backgroundColor: "#C7D2FE" },
	railHidden: { backgroundColor: "transparent" },
	railDashed: { backgroundColor: "transparent", borderLeftWidth: 2, borderStyle: "dashed", borderColor: "#C7D2FE", width: 0 },
	dot: { width: 9, height: 9, borderRadius: 5, backgroundColor: "#FFFFFF", borderWidth: 2, borderColor: "#A5B4FC" },
	stopName: { flex: 1, marginLeft: 10, fontSize: 14, color: "#374151" },
	stopNameEnd: { fontWeight: "800", color: "#111827", fontSize: 15 },
	stopTime: { fontSize: 12, color: "#6B7280", fontWeight: "600", marginLeft: 8 },
	moreText: { marginLeft: 10, fontSize: 12, color: "#9CA3AF", fontStyle: "italic" },

	scheduleRow: { flexDirection: "row", alignItems: "center", paddingHorizontal: 14, paddingVertical: 12 },

	panelLink: {
		flexDirection: "row", alignItems: "center", justifyContent: "center", paddingVertical: 13,
		borderTopWidth: 1, borderTopColor: "#F3F4F6", backgroundColor: "#FAFAFF",
	},
	panelLinkText: { color: PRIMARY, fontSize: 14, fontWeight: "700", marginHorizontal: 6 },

	hint: { textAlign: "center", color: "#9CA3AF", fontSize: 12, marginTop: 16 },
});

export default observer(RouteBusJourneyAdd);
