import React, { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { useFocusEffect, useRoute } from "@react-navigation/native";
import { observer } from "mobx-react";
import { useStore } from "mobx-store-provider";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import axios from "axios";
import { differenceInMinutes, format, isToday, parse, parseISO, startOfToday } from "date-fns";

import AppStore from "../../../../store/AppStore";
import { busDateNote, isExtraDate, isNotRunningDate, runsOnDate, runsRegularly } from "../../../../services/running-days";
import { stopTime, toDate } from "../../journey-stops/stop-time";
import { BASE_URL } from "../../../../config";

const PRIMARY = "#4F46E5";
const PASSED = "#16A34A";

const client = axios.create({ baseURL: BASE_URL, timeout: 15000 });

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
	// Its name in the bus.
	field: "journey" | "returnJourney";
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

// 75 -> "1 h 15 min", 5 -> "5 min".
const formatMinutes = (minutes: number): string => {
	const h = Math.floor(minutes / 60);
	const m = minutes % 60;
	return h ? `${h} h${m ? ` ${m} min` : ""}` : `${m} min`;
};

// The exact difference; green while within 2 minutes either way.
const delayLabel = (late: number | null): { text: string; color: string; background: string } | null => {
	if (late === null) return null;
	const text = late === 0 ? "On time" : `${formatMinutes(Math.abs(late))} ${late > 0 ? "late" : "early"}`;
	if (Math.abs(late) <= 2) return { text, color: "#047857", background: "#D1FAE5" };
	if (late > 0) return { text, color: "#B45309", background: "#FEF3C7" };
	return { text, color: "#0E7490", background: "#CFFAFE" };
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
		{ type: "Journey", field: "journey", title: "Journey", journey: appStore.bus.journey, color: "#047857", tint: "#D1FAE5", icon: "east" },
		{ type: "ReturnJourney", field: "returnJourney", title: "Return Journey", journey: appStore.bus.returnJourney, color: "#0E7490", tint: "#CFFAFE", icon: "west" },
	];

	const [passed, setPassed] = useState<Record<string, PassedStop[]>>({});
	const [lastSeen, setLastSeen] = useState<Record<string, string | null>>({});
	const [loading, setLoading] = useState(true);
	const [failed, setFailed] = useState(false);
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
		} catch (err) {
			console.log("Could not load the schedule", err);
			if (mounted.current) setFailed(true);
		} finally {
			if (mounted.current) setLoading(false);
		}
	}, [busId, date, today]);

	// Loads when the page opens or comes back into view.
	useFocusEffect(useCallback(() => {
		load();
	}, [load]));

	// For the whole bus, both journeys: run on this date besides the running days (allows Go Live), or not
	// run on it at all. A date is in one list at most; the server takes it off the other.
	const [savingDate, setSavingDate] = useState<"" | "extraDates" | "notRunningDates">("");
	const setBusDate = async (list: "extraDates" | "notRunningDates", on: boolean, note = ""): Promise<boolean> => {
		setSavingDate(list);
		try {
			const response = await client.put(`/buses/${busId}/${list}`, { date, on, note }, {
				headers: { Accept: "application/json", token: appStore.user.accessToken },
			});
			if (response.data?.success !== "true") throw new Error(response.data?.message);
			// The store may hold another bus by now.
			if (appStore.bus.objectId === busId) appStore.bus.setBusDates(response.data.extraDates, response.data.notRunningDates);
			return true;
		} catch (err: any) {
			console.log("Could not save the day", err);
			Alert.alert("Not saved", err?.response?.data?.message
				|| (err?.request && !err.response ? "Please check your connection and try again." : "The server couldn't save this. Please try again later."));
			return false;
		} finally {
			if (mounted.current) setSavingDate("");
		}
	};

	// Ticking a box, or changing its note, asks why first.
	const [noteFor, setNoteFor] = useState<"" | "extraDates" | "notRunningDates">("");
	const [noteText, setNoteText] = useState("");
	const askNote = (list: "extraDates" | "notRunningDates", current = "") => { setNoteText(current); setNoteFor(list); };
	const onSaveNotePress = async () => {
		if (noteFor && await setBusDate(noteFor, true, noteText.trim())) setNoteFor("");
	};

	const bus = appStore.bus;
	const dayNote = busDateNote(bus, day);
	const extraDay = isExtraDate(bus, day);
	const dayOff = isNotRunningDate(bus, day);
	const regularJourneys = journeys.filter(({ journey }) => runsRegularly(journey, day));
	const notRegular = journeys.filter(({ journey }) => !runsRegularly(journey, day));
	// Past days can't be changed any more.
	const canChangeDay = day >= startOfToday();
	const dayWord = today ? "today" : "on this day";

	const renderDayOption = (list: "extraDates" | "notRunningDates", checked: boolean, title: string, hint: string, color: string, tint: string) => (
		<View>
		<TouchableOpacity
			style={[styles.extraRow, checked && { backgroundColor: tint }]}
			onPress={() => (checked ? setBusDate(list, false) : askNote(list))}
			disabled={!!savingDate}
			activeOpacity={0.8}
			accessibilityRole="checkbox"
			accessibilityState={{ checked, busy: savingDate === list }}
			accessibilityLabel={title}>
			{savingDate === list
				? <ActivityIndicator size="small" color={color} style={styles.extraIcon} />
				: <MaterialIcons name={checked ? "check-box" : "check-box-outline-blank"} size={24} color={checked ? color : "#6B7280"} />}
			<View style={styles.extraBody}>
				<Text style={styles.extraTitle}>{title}</Text>
				<Text style={styles.extraHint}>{hint}</Text>
			</View>
		</TouchableOpacity>
		{checked ? (
			<TouchableOpacity style={styles.noteRow} onPress={() => askNote(list, dayNote)} disabled={!!savingDate} hitSlop={6}
				accessibilityRole="button" accessibilityLabel={dayNote ? `Reason: ${dayNote}. Change it` : "Add a reason"}>
				<MaterialIcons name="notes" size={16} color="#6B7280" />
				<Text style={[styles.noteText, !dayNote && styles.noteEmpty]} numberOfLines={3}>{dayNote || "No reason given"}</Text>
				<Text style={styles.noteEdit}>{dayNote ? "Change" : "Add reason"}</Text>
			</TouchableOpacity>
		) : null}
		</View>
	);

	const renderDayCard = () => {
		if (!canChangeDay) return null;
		const status = dayOff ? `Not running ${dayWord}`
			: extraDay ? `Runs ${dayWord} as an extra day`
			: regularJourneys.length === 2 ? `Both journeys run ${dayWord}`
			: regularJourneys.length === 1 ? `Only the ${regularJourneys[0].title} runs ${dayWord}`
			: `Doesn't usually run ${dayWord}`;
		return (
			<View>
				<Text style={styles.sectionTitle}>{today ? "TODAY" : "THIS DAY"}</Text>
				<View style={styles.card}>
					<View style={styles.statusRowTop}>
						<MaterialIcons name={dayOff ? "event-busy" : "event-available"} size={18} color={dayOff ? "#B91C1C" : PASSED} />
						<Text style={styles.dayStatus}>{status}</Text>
					</View>
					{notRegular.length > 0 && !dayOff
						? renderDayOption("extraDates", extraDay, today ? "Run today" : "Run on this day",
							`${notRegular.length === 2 ? "Not one of its usual running days" : `The ${notRegular[0].title} doesn't usually run ${dayWord}`}. Tick to run ${notRegular.length === 2 ? "both journeys" : "it"} and allow Go Live${today ? "" : " on the day"}.`,
							PASSED, "#D1FAE5")
						: null}
					{regularJourneys.length > 0 || extraDay || dayOff
						? renderDayOption("notRunningDates", dayOff, today ? "Not running today" : "Not running on this day",
							`Neither journey runs ${dayWord}${dayOff ? "" : ", even on a usual running day"}, and Go Live is off.`,
							"#B91C1C", "#FEE2E2")
						: null}
				</View>
			</View>
		);
	};

	const renderJourney = ({ type, title, journey, color, tint, icon }: JourneyInfo) => {
		const journeyPassed = passed[type] || [];
		const { live, text: liveText } = liveState(lastSeen[type]);
		const stops: any[] = journey.stoppings.slice();
		const passedTime = (place: string) => journeyPassed.find((p) => p.place === place)?.time;
		const passedCount = stops.filter((s) => passedTime(s.place)).length;
		const lastPassedIndex = stops.reduce((last, s, i) => (passedTime(s.place) ? i : last), -1);
		const runsToday = runsOnDate(bus, journey, day);
		const nextIndex = runsToday ? stops.findIndex((s, i) => i > lastPassedIndex && !passedTime(s.place)) : -1;
		const first = stops[0];
		const last = stops.length > 1 ? stops[stops.length - 1] : undefined;
		const progress = stops.length ? passedCount / stops.length : 0;
		const finished = stops.length > 0 && passedCount === stops.length;

		const status = finished ? "Journey completed"
			: lastPassedIndex >= 0 ? `Last passed ${stops[lastPassedIndex].place}`
			: runsToday ? (today || day > new Date() ? "Not started yet" : "No stops were passed") : dayOff ? `Not running ${dayWord}` : `Doesn't run ${dayWord}`;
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
					accessibilityLabel={`${stop.place}. ${scheduled ? `Scheduled ${format(toDate(scheduled), "h:mm a")}. ` : ""}${passedAt ? `Arrived ${formatPassed(passedAt)}` : isNext ? "Next stop" : "Not arrived yet"}${delay ? `. ${delay.text}` : ""}`}>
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
						{isFirst || isLast ? <Text style={styles.stopMeta}>{isFirst ? "Start" : "End"}</Text> : null}
						<View style={styles.times}>
							<View style={styles.timeCol}>
								<Text style={styles.timeLabel}>SCHEDULED</Text>
								<Text style={[styles.timeValue, !scheduled && styles.timeEmpty]}>{scheduled ? format(toDate(scheduled), "h:mm a") : "—"}</Text>
							</View>
							<View style={styles.timeCol}>
								<Text style={styles.timeLabel}>ARRIVED</Text>
								<Text style={[styles.timeValue, passedAt ? styles.arrived : styles.timeEmpty]}>{passedAt ? formatPassed(passedAt) : "—"}</Text>
							</View>
							<View style={styles.diffCol}>
								<Text style={styles.timeLabel}>DIFFERENCE</Text>
								{delay ? (
									<View style={[styles.delayPill, { backgroundColor: delay.background }]}>
										<Text style={[styles.delayText, { color: delay.color }]} numberOfLines={1}>{delay.text}</Text>
									</View>
								) : (
									<Text style={[styles.timeValue, styles.timeEmpty]}>—</Text>
								)}
							</View>
						</View>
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
							{/* Passed stops count and progress, for today only. */}
							{today ? (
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
								</>
							) : null}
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
			contentContainerStyle={styles.content}>

			{failed ? (
				<TouchableOpacity style={styles.errorBanner} onPress={load} activeOpacity={0.8} accessibilityRole="button">
					<MaterialIcons name="cloud-off" size={18} color="#DC2626" />
					<Text style={styles.errorText}>Couldn't load the latest stops. Tap to try again.</Text>
				</TouchableOpacity>
			) : null}

			{renderDayCard()}
			{journeys.map(renderJourney)}

			<Modal visible={!!noteFor} transparent animationType="fade" onRequestClose={() => !savingDate && setNoteFor("")}>
				<KeyboardAvoidingView style={styles.modalBackdrop} behavior={Platform.OS === "ios" ? "padding" : undefined}>
					<View style={styles.modalCard}>
						<Text style={styles.modalTitle}>{noteFor === "notRunningDates" ? "Not running" : "Extra running day"} · {format(day, "EEE d MMM")}</Text>
						<Text style={styles.modalText}>
							{noteFor === "notRunningDates" ? "Neither journey will run, and Go Live is off." : "Both journeys can run and go live."} Add the reason so others know why.
						</Text>
						<TextInput
							style={styles.modalInput}
							value={noteText}
							onChangeText={setNoteText}
							placeholder={noteFor === "notRunningDates" ? "For example, Poya holiday" : "For example, school sports meet"}
							placeholderTextColor="#9CA3AF"
							multiline
							maxLength={200}
							autoFocus
							editable={!savingDate}
							accessibilityLabel="Reason"
						/>
						<Text style={styles.modalHint}>Optional · {noteText.trim().length}/200</Text>
						<View style={styles.modalButtons}>
							<TouchableOpacity style={styles.modalCancel} onPress={() => setNoteFor("")} disabled={!!savingDate} accessibilityRole="button">
								<Text style={styles.modalCancelText}>Cancel</Text>
							</TouchableOpacity>
							<TouchableOpacity style={[styles.modalSave, !!savingDate && { opacity: 0.6 }]} onPress={onSaveNotePress} disabled={!!savingDate} accessibilityRole="button">
								{savingDate ? <ActivityIndicator size="small" color="#FFFFFF" /> : <Text style={styles.modalSaveText}>Save</Text>}
							</TouchableOpacity>
						</View>
					</View>
				</KeyboardAvoidingView>
			</Modal>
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
	content: { padding: 14, paddingBottom: 32 },
	center: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: "#F5F7FF" },
	centerText: { marginTop: 10, fontSize: 14, color: "#6B7280" },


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
	noteRow: { flexDirection: "row", alignItems: "flex-start", gap: 6, marginTop: 6, paddingHorizontal: 12 },
	noteText: { flex: 1, fontSize: 13, lineHeight: 18, color: "#374151" },
	noteEmpty: { color: "#9CA3AF", fontStyle: "italic" },
	noteEdit: { fontSize: 13, fontWeight: "700", color: PRIMARY },
	modalBackdrop: { flex: 1, justifyContent: "center", padding: 24, backgroundColor: "rgba(17, 24, 39, 0.5)" },
	modalCard: { borderRadius: 18, padding: 20, backgroundColor: "#FFFFFF" },
	modalTitle: { fontSize: 17, fontWeight: "800", color: "#1E1B4B" },
	modalText: { marginTop: 6, fontSize: 14, lineHeight: 20, color: "#4B5563" },
	modalInput: { minHeight: 80, maxHeight: 150, marginTop: 14, borderWidth: 1, borderColor: "#E5E7EB", borderRadius: 12, padding: 12, fontSize: 15, color: "#1E1B4B", backgroundColor: "#F9FAFB", textAlignVertical: "top" },
	modalHint: { marginTop: 6, fontSize: 12, color: "#6B7280" },
	modalButtons: { flexDirection: "row", gap: 10, marginTop: 16 },
	modalCancel: { flex: 1, minHeight: 46, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: "#F3F4F6" },
	modalCancelText: { fontSize: 15, fontWeight: "700", color: "#374151" },
	modalSave: { flex: 1, minHeight: 46, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: PRIMARY },
	modalSaveText: { fontSize: 15, fontWeight: "700", color: "#FFFFFF" },
	statusRowTop: { flexDirection: "row", alignItems: "center", gap: 8 },
	dayStatus: { flex: 1, fontSize: 15, fontWeight: "700", color: "#1E1B4B" },
	extraRow: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 52, marginTop: 12, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 12, backgroundColor: "#F3F4F6" },
	extraIcon: { width: 24, height: 24 },
	extraBody: { flex: 1 },
	extraTitle: { fontSize: 14, fontWeight: "700", color: "#1E1B4B" },
	extraHint: { fontSize: 12, color: "#4B5563", marginTop: 1 },
	divider: { height: 1, backgroundColor: "#F3F4F6", marginTop: 14, marginBottom: 4 },

	stopRow: { flexDirection: "row", alignItems: "center", minHeight: 84 },
	rail: { width: 28, alignSelf: "stretch", alignItems: "center" },
	railLine: { flex: 1, width: 3 },
	dot: { width: 26, height: 26, borderRadius: 13, borderWidth: 2, backgroundColor: "#fff", alignItems: "center", justifyContent: "center" },
	dotText: { fontSize: 11, fontWeight: "800" },
	stopBody: { flex: 1, marginLeft: 12, paddingVertical: 10 },
	stopTitleRow: { flexDirection: "row", alignItems: "center", gap: 6 },
	stopName: { flexShrink: 1, fontSize: 15, fontWeight: "700", color: "#1E1B4B" },
	stopNameMuted: { color: "#6B7280" },
	stopMeta: { fontSize: 12, color: "#6B7280", marginTop: 2 },
	nextBadge: { borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 },
	nextText: { fontSize: 10, fontWeight: "800", letterSpacing: 0.6 },
	times: { flexDirection: "row", marginTop: 8 },
	timeCol: { width: 78 },
	diffCol: { flex: 1, alignItems: "flex-start" },
	timeLabel: { fontSize: 10, fontWeight: "700", color: "#9CA3AF", letterSpacing: 0.6, marginBottom: 2 },
	timeValue: { fontSize: 14, fontWeight: "700", color: "#1E1B4B" },
	arrived: { color: PASSED, fontWeight: "800" },
	timeEmpty: { color: "#D1D5DB" },
	delayPill: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
	delayText: { fontSize: 11, fontWeight: "700" },

	empty: { alignItems: "center", paddingTop: 16, paddingBottom: 4 },
	emptyTitle: { fontSize: 14, fontWeight: "700", color: "#1E1B4B" },
	emptyText: { fontSize: 13, color: "#6B7280", marginTop: 4, textAlign: "center" },

});

export default observer(BusSchedule);
