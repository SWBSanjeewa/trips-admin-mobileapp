import React, { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useFocusEffect, useRoute } from "@react-navigation/native";
import { observer } from "mobx-react";
import { useStore } from "mobx-store-provider";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import axios from "axios";
import { differenceInMinutes, format, isToday, parse, parseISO } from "date-fns";

import AppStore from "../../../../store/AppStore";
import { stopTime, toDate } from "../../journey-stops/stop-time";

const PRIMARY = "#4F46E5";
const PASSED = "#16A34A";
const REFRESH_EVERY_MS = 30000;

const client = axios.create({ baseURL: "https://routes.lk:7007", timeout: 15000 });

type PassedStop = { place: string; time: string };

// A position counts as live when the live page sent it within this many minutes.
// The live page sends every 10 seconds, with the time to the minute ("06:55 PM").
const LIVE_WITHIN_MINUTES = 2;

// Live state of a journey from its latest position's time, or null when none was sent today.
const liveState = (time: string | null | undefined): { live: boolean; text: string } => {
	if (!time) return { live: false, text: "Not live" };
	const sent = parse(time, "hh:mm a", new Date());
	if (isNaN(sent.getTime())) return { live: false, text: "Not live" };
	const age = differenceInMinutes(new Date(), sent);
	return age <= LIVE_WITHIN_MINUTES && age >= -1
		? { live: true, text: "LIVE" }
		: { live: false, text: `Last seen ${format(sent, "h:mm a")}` };
};

type JourneyInfo = {
	type: "Journey" | "ReturnJourney";
	title: string;
	journey: any;
	color: string;
	tint: string;
	icon: "east" | "west";
};

// "14:05:09", as the live page saves it, -> "2:05 PM".
const formatPassed = (time: string): string => {
	const [hours, minutes] = time.split(":").map((part) => parseInt(part, 10));
	if (isNaN(hours) || isNaN(minutes)) return time;
	const date = new Date();
	date.setHours(hours, minutes, 0, 0);
	return format(date, "h:mm a");
};

// Minutes the bus was late (positive) or early (negative) against the stop's time.
const minutesLate = (scheduled: string, passed: string): number | null => {
	const [hours, minutes] = passed.split(":").map((part) => parseInt(part, 10));
	if (!scheduled || isNaN(hours) || isNaN(minutes)) return null;
	const planned = toDate(scheduled);
	return hours * 60 + minutes - (planned.getHours() * 60 + planned.getMinutes());
};

const delayLabel = (late: number | null): { text: string; color: string; background: string } | null => {
	if (late === null) return null;
	if (Math.abs(late) <= 2) return { text: "On time", color: "#047857", background: "#D1FAE5" };
	if (late > 0) return { text: `${late} min late`, color: "#B45309", background: "#FEF3C7" };
	return { text: `${-late} min early`, color: "#0E7490", background: "#CFFAFE" };
};

/** A day's progress of both journeys of a bus (today unless a date is given): which stops it passed, and when. */
const BusSchedule = ({ navigation }: any): React.ReactElement => {

	const appStore = useStore(AppStore);
	const route = useRoute<any>();

	const busId: string = route.params?.id;
	const date: string = route.params?.date || format(new Date(), "yyyy-MM-dd");
	const day = parseISO(date);
	const today = isToday(day);
	const journeys: JourneyInfo[] = [
		{ type: "Journey", title: "Journey", journey: appStore.bus.journey, color: "#047857", tint: "#D1FAE5", icon: "east" },
		{ type: "ReturnJourney", title: "Return Journey", journey: appStore.bus.returnJourney, color: "#0E7490", tint: "#CFFAFE", icon: "west" },
	];

	const [passed, setPassed] = useState<Record<string, PassedStop[]>>({});
	const [lastSeen, setLastSeen] = useState<Record<string, string | null>>({});
	const [loading, setLoading] = useState(true);
	const [refreshing, setRefreshing] = useState(false);
	const [failed, setFailed] = useState(false);
	const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
	const mounted = useRef(true);

	useEffect(() => () => { mounted.current = false; }, []);

	const load = useCallback(async () => {
		try {
			const loaded = await Promise.all((["Journey", "ReturnJourney"] as const).map(async (type) => {
				const response = await client.get(`/routes/stopping/${busId}/${type}/${date}`, {
					headers: { Accept: "application/json", token: appStore.user.accessToken },
				});
				// The server sends nothing until the first stop of the day is passed.
				const stoppings = Array.isArray(response.data?.stoppings) ? response.data.stoppings : [];
				return [type, stoppings.map((s: any) => ({ place: String(s.place || ""), time: String(s.time || "") }))] as const;
			}));
			// Latest live position of each journey; the server only keeps them per day.
			const seen = today ? await Promise.all((["Journey", "ReturnJourney"] as const).map(async (type) => {
				try {
					const response = await client.get(`/routes/${busId}/${type}/${date}`, {
						headers: { Accept: "application/json", token: appStore.user.accessToken },
					});
					return [type, typeof response.data?.time === "string" ? response.data.time : null] as const;
				} catch (err) {
					console.log("Could not load live position", err);
					return [type, null] as const;
				}
			})) : [];
			if (!mounted.current) return;
			setPassed(Object.fromEntries(loaded));
			setLastSeen(Object.fromEntries(seen));
			setFailed(false);
			setUpdatedAt(new Date());
		} catch (err) {
			console.log("Could not load the schedule", err);
			if (mounted.current) setFailed(true);
		} finally {
			if (mounted.current) setLoading(false);
		}
	}, [busId, date, today]);

	// Loads on open; for today it keeps up to date while the page is on screen.
	useFocusEffect(useCallback(() => {
		load();
		if (!today) return;
		const timer = setInterval(load, REFRESH_EVERY_MS);
		return () => clearInterval(timer);
	}, [load, today]));

	const onRefresh = async () => {
		setRefreshing(true);
		await load();
		setRefreshing(false);
	};

	const renderJourney = ({ type, title, journey, color, tint, icon }: JourneyInfo) => {
		const journeyPassed = passed[type] || [];
		const { live, text: liveText } = liveState(lastSeen[type]);
		const stops: any[] = journey.stoppings.slice();
		const passedTime = (place: string) => journeyPassed.find((p) => p.place === place)?.time;
		const passedCount = stops.filter((s) => passedTime(s.place)).length;
		const lastPassedIndex = stops.reduce((last, s, i) => (passedTime(s.place) ? i : last), -1);
		const runsToday = (journey.runningDays || "").split(",").includes(String(day.getDay() + 1));
		const nextIndex = runsToday ? stops.findIndex((s, i) => i > lastPassedIndex && !passedTime(s.place)) : -1;
		const first = stops[0];
		const last = stops.length > 1 ? stops[stops.length - 1] : undefined;
		const progress = stops.length ? passedCount / stops.length : 0;
		const finished = stops.length > 0 && passedCount === stops.length;

		const status = finished ? "Journey completed"
			: lastPassedIndex >= 0 ? `Last passed ${stops[lastPassedIndex].place}`
			: runsToday ? (today || day > new Date() ? "Not started yet" : "No stops were passed") : `Doesn't run ${today ? "today" : "on this day"}`;
		const statusIcon = finished ? "flag" : lastPassedIndex >= 0 ? "directions-bus" : runsToday ? "schedule" : "event-busy";

		const renderStop = (stop: any, index: number) => {
			const isFirst = index === 0;
			const isLast = index === stops.length - 1;
			const scheduled = stopTime(stop);
			const passedAt = passedTime(stop.place);
			const isNext = index === nextIndex;
			const delay = passedAt ? delayLabel(minutesLate(scheduled, passedAt)) : null;
			const lineAbove = index > 0 && index <= lastPassedIndex ? PASSED : "#E5E7EB";
			const lineBelow = index < lastPassedIndex ? PASSED : "#E5E7EB";
			return (
				<View
					key={index}
					style={styles.stopRow}
					accessible
					accessibilityLabel={`${stop.place}. ${passedAt ? `Passed at ${formatPassed(passedAt)}` : isNext ? "Next stop" : "Not reached"}${scheduled ? `. Scheduled ${scheduled}` : ""}${delay ? `. ${delay.text}` : ""}`}>
					<View style={styles.rail}>
						<View style={[styles.railLine, { backgroundColor: isFirst ? "transparent" : lineAbove }]} />
						{passedAt ? (
							<View style={[styles.dot, { backgroundColor: PASSED, borderColor: PASSED }]}>
								<MaterialIcons name="check" size={15} color="#fff" />
							</View>
						) : (
							<View style={[styles.dot, isNext ? { borderColor: color, backgroundColor: tint } : { borderColor: "#D1D5DB" }]}>
								<Text style={[styles.dotText, { color: isNext ? color : "#9CA3AF" }]}>{index + 1}</Text>
							</View>
						)}
						<View style={[styles.railLine, { backgroundColor: isLast ? "transparent" : lineBelow }]} />
					</View>
					<View style={styles.stopBody}>
						<View style={styles.stopTitleRow}>
							<Text style={[styles.stopName, !passedAt && !isNext && styles.stopNameMuted]} numberOfLines={1}>
								{stop.place || "Unnamed stop"}
							</Text>
							{isNext ? (
								<View style={[styles.nextBadge, { backgroundColor: tint }]}>
									<Text style={[styles.nextText, { color }]}>NEXT</Text>
								</View>
							) : null}
						</View>
						<Text style={styles.stopMeta} numberOfLines={1}>
							{[isFirst ? "Start" : isLast ? "End" : "", scheduled ? `Scheduled ${scheduled}` : ""].filter(Boolean).join(" · ") || " "}
						</Text>
					</View>
					<View style={styles.stopRight}>
						{passedAt ? <Text style={styles.passedTime}>{formatPassed(passedAt)}</Text> : <Text style={styles.waiting}>—</Text>}
						{delay ? (
							<View style={[styles.delayPill, { backgroundColor: delay.background }]}>
								<Text style={[styles.delayText, { color: delay.color }]}>{delay.text}</Text>
							</View>
						) : null}
					</View>
				</View>
			);
		};

		return (
			<View key={type}>
				<Text style={styles.sectionTitle}>{title.toUpperCase()}</Text>
				<View style={styles.card}>
					<View style={styles.summaryRow}>
						<View style={[styles.summaryIcon, { backgroundColor: tint }]}>
							<MaterialIcons name={icon} size={22} color={color} />
						</View>
						<Text style={styles.summaryTitle} numberOfLines={2}>
							{first ? `${first.place}${last ? ` → ${last.place}` : ""}` : "No stops"}
						</Text>
						{/* Live positions are only kept for today. */}
						{today ? (
							<TouchableOpacity
								style={[styles.livePill, live ? styles.livePillOn : null]}
								onPress={() => navigation.navigate("BusLiveLocation", { id: busId, journeyType: type })}
								disabled={!lastSeen[type]}
								activeOpacity={0.8}
								accessibilityRole="button"
								accessibilityLabel={`${title}: ${liveText}`}
								accessibilityHint={lastSeen[type] ? "Shows where the bus is on a map" : undefined}>
								<View style={[styles.liveDot, live ? styles.liveDotOn : null]} />
								<Text style={[styles.liveText, live ? styles.liveTextOn : null]}>{liveText}</Text>
								{lastSeen[type] ? <MaterialIcons name="chevron-right" size={16} color={live ? "#DC2626" : "#6B7280"} style={styles.liveChevron} /> : null}
							</TouchableOpacity>
						) : null}
					</View>
					{stops.length > 0 ? (
						<>
							<View style={styles.progressHeader}>
								<Text style={styles.progressCount}>
									{passedCount} of {stops.length} {stops.length === 1 ? "stop" : "stops"} passed
								</Text>
								<Text style={styles.progressPercent}>{Math.round(progress * 100)}%</Text>
							</View>
							<View style={styles.progressTrack} accessibilityRole="progressbar" accessibilityLabel={`${title} progress`}
								accessibilityValue={{ min: 0, max: stops.length, now: passedCount }}>
								<View style={[styles.progressFill, { width: `${progress * 100}%` }]} />
							</View>
							<View style={styles.statusRow}>
								<MaterialIcons name={statusIcon} size={16} color={finished ? PASSED : "#6B7280"} />
								<Text style={styles.statusText} numberOfLines={1}>{status}</Text>
							</View>
							<View style={styles.divider} />
							{stops.map(renderStop)}
						</>
					) : (
						<View style={styles.empty}>
							<Text style={styles.emptyTitle}>No stops on this journey</Text>
							<Text style={styles.emptyText}>Add stops in Edit Bus to follow it here.</Text>
						</View>
					)}
				</View>
			</View>
		);
	};

	if (loading) {
		return (
			<View style={styles.center}>
				<ActivityIndicator size="large" color={PRIMARY} />
				<Text style={styles.centerText}>Loading schedule…</Text>
			</View>
		);
	}

	return (
		<ScrollView
			style={styles.screen}
			contentContainerStyle={styles.content}
			refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={PRIMARY} />}>

			{updatedAt ? (
				<View style={styles.updatedRow}>
					<View style={styles.updatedDot} />
					<Text style={styles.updated}>Updated {format(updatedAt, "h:mm a")}{today ? " · refreshes every 30 seconds" : ""}</Text>
				</View>
			) : null}

			{failed ? (
				<TouchableOpacity style={styles.errorBanner} onPress={onRefresh} activeOpacity={0.8} accessibilityRole="button">
					<MaterialIcons name="cloud-off" size={18} color="#DC2626" />
					<Text style={styles.errorText}>Couldn't load the latest stops. Tap to try again.</Text>
				</TouchableOpacity>
			) : null}

			{journeys.map(renderJourney)}

			<Text style={styles.footnote}>A stop is marked as passed when the bus comes within about 100 m of it. Pull down to refresh.</Text>
		</ScrollView>
	);
};

const shadow = {
	shadowColor: "#312E81",
	shadowOpacity: 0.08,
	shadowRadius: 10,
	shadowOffset: { width: 0, height: 4 },
	elevation: 3,
};

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: "#F5F7FF" },
	content: { padding: 16, paddingTop: 8, paddingBottom: 32 },
	center: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: "#F5F7FF" },
	centerText: { marginTop: 10, fontSize: 14, color: "#6B7280" },

	updatedRow: { flexDirection: "row", alignItems: "center", gap: 6, marginHorizontal: 4 },
	updatedDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: PASSED },
	updated: { fontSize: 12, color: "#6B7280" },

	errorBanner: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 10, backgroundColor: "#FEF2F2", borderColor: "#FECACA", borderWidth: 1, borderRadius: 14, padding: 12 },
	errorText: { flex: 1, fontSize: 13, fontWeight: "600", color: "#DC2626" },

	sectionTitle: { marginTop: 18, marginBottom: 8, marginLeft: 4, fontSize: 12, fontWeight: "700", color: "#6B7280", letterSpacing: 0.8 },
	card: { backgroundColor: "#fff", borderRadius: 18, padding: 16, ...shadow },

	summaryRow: { flexDirection: "row", alignItems: "center" },
	summaryIcon: { width: 44, height: 44, borderRadius: 14, alignItems: "center", justifyContent: "center", marginRight: 12 },
	summaryTitle: { flex: 1, fontSize: 16, fontWeight: "800", color: "#1E1B4B" },
	livePill: { flexDirection: "row", alignItems: "center", gap: 6, marginLeft: 10, backgroundColor: "#F3F4F6", paddingVertical: 5, paddingHorizontal: 10, borderRadius: 999 },
	livePillOn: { backgroundColor: "#FEE2E2" },
	liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: "#9CA3AF" },
	liveDotOn: { backgroundColor: "#DC2626" },
	liveText: { fontSize: 12, fontWeight: "700", color: "#6B7280" },
	liveTextOn: { color: "#DC2626", fontWeight: "800", letterSpacing: 0.6 },
	liveChevron: { marginLeft: -4, marginRight: -4 },
	progressHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", marginTop: 16 },
	progressCount: { fontSize: 14, fontWeight: "700", color: "#1E1B4B" },
	progressPercent: { fontSize: 13, fontWeight: "700", color: PASSED },
	progressTrack: { height: 8, borderRadius: 4, backgroundColor: "#E5E7EB", marginTop: 8, overflow: "hidden" },
	progressFill: { height: 8, borderRadius: 4, backgroundColor: PASSED },
	statusRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 12 },
	statusText: { flex: 1, fontSize: 13, fontWeight: "600", color: "#4B5563" },
	divider: { height: 1, backgroundColor: "#F3F4F6", marginTop: 14, marginBottom: 4 },

	stopRow: { flexDirection: "row", alignItems: "center", minHeight: 64 },
	rail: { width: 28, alignSelf: "stretch", alignItems: "center" },
	railLine: { flex: 1, width: 3 },
	dot: { width: 26, height: 26, borderRadius: 13, borderWidth: 2, backgroundColor: "#fff", alignItems: "center", justifyContent: "center" },
	dotText: { fontSize: 11, fontWeight: "800" },
	stopBody: { flex: 1, marginHorizontal: 12 },
	stopTitleRow: { flexDirection: "row", alignItems: "center", gap: 6 },
	stopName: { flexShrink: 1, fontSize: 15, fontWeight: "700", color: "#1E1B4B" },
	stopNameMuted: { color: "#6B7280" },
	stopMeta: { fontSize: 12, color: "#6B7280", marginTop: 2 },
	nextBadge: { borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 },
	nextText: { fontSize: 10, fontWeight: "800", letterSpacing: 0.6 },
	stopRight: { alignItems: "flex-end", minWidth: 72 },
	passedTime: { fontSize: 14, fontWeight: "800", color: PASSED },
	waiting: { fontSize: 14, fontWeight: "700", color: "#D1D5DB" },
	delayPill: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, marginTop: 4 },
	delayText: { fontSize: 11, fontWeight: "700" },

	empty: { alignItems: "center", paddingTop: 16, paddingBottom: 4 },
	emptyTitle: { fontSize: 14, fontWeight: "700", color: "#1E1B4B" },
	emptyText: { fontSize: 13, color: "#6B7280", marginTop: 4, textAlign: "center" },

	footnote: { marginTop: 12, marginHorizontal: 4, fontSize: 12, lineHeight: 17, color: "#9CA3AF" },
});

export default observer(BusSchedule);
