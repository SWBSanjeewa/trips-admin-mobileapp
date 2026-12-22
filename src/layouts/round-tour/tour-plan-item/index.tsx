import React, { useEffect, useState } from "react";
import { ActivityIndicator, Alert, KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { useNavigation, useRoute } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import DateTimePickerModal from "react-native-modal-datetime-picker";
import { format } from "date-fns/format";
import { observer } from "mobx-react";
import { useStore } from "mobx-store-provider";

import AppStore from "../../../store/AppStore";
import { PLAN_KINDS, PlanItem, dayLabel, formatDuration, formatPlanTime, planErrorMessage, planTitleOf, saveTourPlan } from "../../../app/tour-plan";
import { PreferredPlace, placeNameOf, placeTagOf } from "../../../app/preferred-places";
import { getComfortClassStyle } from "../../../app/schedule-format";
import { BASE_URL } from "../../../config";
import axios from "axios";

// The preferred location tag that fits each kind of plan item.
const TAG_FOR_KIND: Record<string, string> = {
	"Night stay": "Night stay", Breakfast: "Breakfast", Lunch: "Lunch", Dinner: "Dinner", Activity: "Activity", Visit: "Activity",
};

const PRIMARY = "#4F46E5";
const DURATIONS = [30, 60, 90, 120, 180, 240, 720];
const STEP = 15;
const MAX_DURATION = 24 * 60;

/** Adds one thing to a tour schedule's plan, or changes or removes one. Saved with the Save button. */
const TourPlanItem = (): React.ReactElement => {
	const appStore = useStore(AppStore);
	const navigation = useNavigation<any>();
	const route = useRoute<any>();
	const insets = useSafeAreaInsets();
	// "after": a new item goes right after that one, on its day.
	// "day": opened from a day's own add button (Edit Schedule's Tour Plan), so that day is chosen.
	const { id: scheduleId, itemId, after, day: startDay } = route.params || {};
	const schedule: any = appStore.tourSchedules.tourSchedules.find((s: any) => s.id === scheduleId);
	const existing: PlanItem | undefined = itemId ? (schedule?.tourPlan || []).find((item: PlanItem) => item.id === itemId) : undefined;
	const planIsEmpty = !existing && !(schedule?.tourPlan || []).length;
	const afterItem: PlanItem | undefined = !existing && after ? (schedule?.tourPlan || []).find((item: PlanItem) => item.id === after) : undefined;
	const beforeItem: PlanItem | undefined = afterItem ? (schedule?.tourPlan || []).find((item: PlanItem, i: number, all: PlanItem[]) =>
		i > 0 && all[i - 1].id === afterItem.id && item.day === afterItem.day) : undefined;

	const givenDay = Number(startDay) || 0;
	const firstOfGivenDay = !existing && givenDay > 0 && !(schedule?.tourPlan || []).some((item: PlanItem) => item.day === givenDay);

	const [kind, setKind] = useState(existing?.kind || (givenDay ? (firstOfGivenDay && givenDay === 1 ? "Start" : "Visit") : planIsEmpty ? "Start" : "Visit"));
	// Otherwise a new item has no day until one is chosen.
	const [day, setDay] = useState<number>(existing?.day || afterItem?.day || givenDay);
	const [time, setTime] = useState(existing?.time || "");
	// "Between" two times, or "at" one.
	const [between, setBetween] = useState(!!existing?.endTime);
	const [endTime, setEndTime] = useState(existing?.endTime || "");
	const [duration, setDuration] = useState<number>(existing?.durationMinutes || 0);
	const [title, setTitle] = useState(existing?.title || "");
	const [place, setPlace] = useState({ place: existing?.place || "", latitude: existing?.latitude || "", longitude: existing?.longitude || "" });
	const [note, setNote] = useState(existing?.note || "");
	const [pickingTime, setPickingTime] = useState<"" | "start" | "end">("");
	const [saving, setSaving] = useState(false);

	// The tour's preferred locations: from the open tour when it is this one, else asked for.
	const [choosingPreferred, setChoosingPreferred] = useState(false);
	const [fetchedPlaces, setFetchedPlaces] = useState<{ tourId: string; list: PreferredPlace[] } | null>(null);
	const [placesError, setPlacesError] = useState(false);
	const tourId: string = schedule?.tourId || "";
	const tourInStore = !!tourId && appStore.tour.id === tourId;
	const loadPlaces = async () => {
		setPlacesError(false);
		try {
			const { data } = await axios.get(`${BASE_URL}/tours/${tourId}`, { headers: { Accept: "application/json", token: appStore.user.accessToken }, timeout: 20000 });
			if (!data?.id) throw new Error(data?.message || "Tour not found");
			setFetchedPlaces({ tourId, list: Array.isArray(data.preferredPlaces) ? data.preferredPlaces : [] });
		} catch (err) {
			console.log(err);
			setPlacesError(true);
		}
	};
	const preferredPlaces: PreferredPlace[] | null = tourInStore ? (appStore.tour.preferredPlaces || []).slice()
		: fetchedPlaces?.tourId === tourId ? fetchedPlaces.list : null;
	const onPreferredPress = () => {
		setChoosingPreferred(true);
		if (!tourInStore && fetchedPlaces?.tourId !== tourId) loadPlaces();
	};
	const onPreferredPick = (p: PreferredPlace) => {
		setPlace({ place: p.place || p.name, latitude: p.latitude, longitude: p.longitude });
		if (!title.trim() && p.name) setTitle(p.name);
		setChoosingPreferred(false);
	};

	// Back from the map with a place.
	const planPlace = route.params?.planPlace;
	useEffect(() => {
		if (!planPlace) return;
		setPlace({ place: planPlace.place || "", latitude: String(planPlace.latitude), longitude: String(planPlace.longitude) });
		navigation.setParams({ planPlace: undefined });
	}, [planPlace?.at]);

	if (!schedule || (itemId && !existing)) {
		return (
			<View style={styles.center}>
				<MaterialIcons name="event-busy" size={36} color="#9CA3AF" />
				<Text style={styles.centerText}>{schedule ? "This item is no longer in the plan." : "Schedule not found."} Go back and open it again.</Text>
			</View>
		);
	}

	const days = Math.max(Number(schedule.noOfDays) || 1, day);
	// Today at that time. Not an old date: Sri Lanka's clock was half an hour different before 2006,
	// and the phone's picker and the app would then read the same time differently.
	const timeDate = (value: string, fallback: number) => {
		const match = /^(\d{2}):(\d{2})$/.exec(value);
		const date = new Date();
		date.setHours(match ? Number(match[1]) : fallback, match ? Number(match[2]) : 0, 0, 0);
		return date;
	};

	const onPlacePress = () => {
		const tour: any = appStore.tour?.id === schedule.tourId ? appStore.tour : null;
		const first: any = tour?.stoppingsPlaces?.[0];
		navigation.navigate("LocationAdd", {
			id: "tour-plan-place",
			returnroute: "TourPlanItem",
			placeName: place.place,
			latitude: place.latitude ? Number(place.latitude) : Number(first?.latitude) || undefined,
			longitude: place.longitude ? Number(place.longitude) : Number(first?.longitude) || undefined,
		});
	};

	const save = async (next: PlanItem[]): Promise<boolean> => {
		setSaving(true);
		try {
			const saved = await saveTourPlan(scheduleId, next, appStore.user.accessToken);
			appStore.tourSchedules.updateTourScheduleFields(scheduleId, { tourPlan: saved });
			return true;
		} catch (err) {
			console.log(err);
			Alert.alert("Not saved", planErrorMessage(err));
			return false;
		} finally {
			setSaving(false);
		}
	};

	const onSavePress = async () => {
		if (!day) { Alert.alert("Choose a day", "Pick the day of the tour this is on."); return; }
		if (between && (!time || !endTime)) { Alert.alert("Choose both times", "Pick when it starts and when it ends, or choose At for one time."); return; }
		if (between && time === endTime) { Alert.alert("Choose a different end time", "It can't start and end at the same time."); return; }
		const item: PlanItem = {
			id: existing?.id || "", kind, day, time, endTime: between ? endTime : "", durationMinutes: between ? 0 : duration,
			title: title.trim(), place: place.place, latitude: place.latitude, longitude: place.longitude, note: note.trim(),
		};
		const plan: PlanItem[] = (schedule.tourPlan || []).slice();
		const afterIndex = afterItem ? plan.findIndex((p) => p.id === afterItem.id) : -1;
		const next = existing ? plan.map((p) => (p.id === existing.id ? item : p))
			: afterIndex >= 0 ? [...plan.slice(0, afterIndex + 1), item, ...plan.slice(afterIndex + 1)] : [...plan, item];
		if (await save(next)) navigation.goBack();
	};

	const onDeletePress = () => existing && Alert.alert("Remove from the plan?", `${existing.title || existing.kind} will be taken off ${dayLabel(schedule.startDate, existing.day)}.`, [
		{ text: "Keep", style: "cancel" },
		{ text: "Remove", style: "destructive", onPress: async () => {
			if (await save((schedule.tourPlan || []).filter((p: PlanItem) => p.id !== existing.id))) navigation.goBack();
		} },
	]);

	const Label = ({ children }: { children: string }) => <Text style={styles.label}>{children}</Text>;

	return (
		<KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === "ios" ? "padding" : undefined}>
			<ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
				<View style={styles.card}>
					<Label>What</Label>
					<View style={styles.chips}>
						{PLAN_KINDS.map((k) => {
							const active = k.kind === kind;
							return (
								<TouchableOpacity key={k.kind} style={[styles.chip, active && { backgroundColor: k.bg, borderColor: k.color }]} activeOpacity={0.8}
									onPress={() => setKind(k.kind)} accessibilityRole="radio" accessibilityState={{ selected: active }}>
									<MaterialIcons name={k.icon} size={16} color={active ? k.color : "#9CA3AF"} />
									<Text style={[styles.chipText, active && { color: k.color }]}>{k.kind}</Text>
								</TouchableOpacity>
							);
						})}
					</View>

					<Label>Name (optional)</Label>
					<TextInput style={styles.input} value={title} onChangeText={setTitle} maxLength={100}
						placeholder={kind === "Night stay" ? "Hotel name" : kind === "Visit" ? "Temple of the Tooth" : `${kind} at …`}
						placeholderTextColor="#9CA3AF" selectionColor={PRIMARY} cursorColor={PRIMARY} />
				</View>

				<View style={styles.card}>
					<Label>Day</Label>
					<ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
						{Array.from({ length: days }, (_, i) => i + 1).map((d) => (
							<TouchableOpacity key={d} style={[styles.dayChip, d === day && styles.dayChipActive]} onPress={() => setDay(d)}
								accessibilityRole="radio" accessibilityState={{ selected: d === day }}>
								<Text style={[styles.dayChipText, d === day && { color: "#FFFFFF" }]}>{d}</Text>
							</TouchableOpacity>
						))}
					</ScrollView>
					<Text style={styles.hint}>{day ? dayLabel(schedule.startDate, day) : "Choose a day"}</Text>
					{afterItem && day === afterItem.day ? (
						<Text style={styles.hint}>
							Goes after {planTitleOf(afterItem)}{beforeItem ? ` and before ${planTitleOf(beforeItem)}` : ""}.
							{afterItem.time || beforeItem?.time ? ` Times are kept in order, so pick one${afterItem.time ? ` from ${formatPlanTime(afterItem.time)}` : ""}${beforeItem?.time ? ` up to ${formatPlanTime(beforeItem.time)}` : ""}, or leave it without a time.` : ""}
						</Text>
					) : null}

					<Label>Time</Label>
					<View style={styles.segment}>
						{[["At", false], ["Between", true]].map(([label, value]) => (
							<TouchableOpacity key={String(label)} style={[styles.segmentItem, between === value && styles.segmentItemActive]}
								onPress={() => setBetween(value as boolean)} accessibilityRole="radio" accessibilityState={{ selected: between === value }}>
								<Text style={[styles.segmentText, between === value && styles.segmentTextActive]}>{label as string}</Text>
							</TouchableOpacity>
						))}
					</View>
					<View style={[styles.row, { marginTop: 8 }]}>
						<TouchableOpacity style={[styles.input, styles.pickField]} onPress={() => setPickingTime("start")} accessibilityRole="button" accessibilityLabel={between ? "Start time" : "Time"}>
							<MaterialIcons name="schedule" size={18} color={PRIMARY} />
							<Text style={[styles.pickText, !time && { color: "#9CA3AF" }]}>{formatPlanTime(time) || (between ? "From" : "Choose a time")}</Text>
						</TouchableOpacity>
						{between ? (
							<>
								<Text style={styles.to}>to</Text>
								<TouchableOpacity style={[styles.input, styles.pickField]} onPress={() => setPickingTime("end")} accessibilityRole="button" accessibilityLabel="End time">
									<MaterialIcons name="schedule" size={18} color={PRIMARY} />
									<Text style={[styles.pickText, !endTime && { color: "#9CA3AF" }]}>{formatPlanTime(endTime) || "Until"}</Text>
								</TouchableOpacity>
							</>
						) : null}
						{time || endTime ? (
							<TouchableOpacity hitSlop={8} onPress={() => { setTime(""); setEndTime(""); }} accessibilityRole="button" accessibilityLabel="Clear the time">
								<MaterialIcons name="close" size={20} color="#9CA3AF" />
							</TouchableOpacity>
						) : null}
					</View>
					{between && time && endTime && endTime < time ? <Text style={styles.hint}>Ends the next day.</Text> : null}

					{!between ? <>
					<Label>How long</Label>
					<View style={styles.row}>
						<TouchableOpacity style={styles.step} disabled={duration <= 0} onPress={() => setDuration(Math.max(0, duration - STEP))} accessibilityRole="button" accessibilityLabel="Shorter">
							<MaterialIcons name="remove" size={20} color={duration <= 0 ? "#D1D5DB" : PRIMARY} />
						</TouchableOpacity>
						<Text style={styles.durationText}>{formatDuration(duration) || "Not set"}</Text>
						<TouchableOpacity style={styles.step} disabled={duration >= MAX_DURATION} onPress={() => setDuration(Math.min(MAX_DURATION, duration + STEP))} accessibilityRole="button" accessibilityLabel="Longer">
							<MaterialIcons name="add" size={20} color={duration >= MAX_DURATION ? "#D1D5DB" : PRIMARY} />
						</TouchableOpacity>
					</View>
					<View style={[styles.chips, { marginTop: 8 }]}>
						{DURATIONS.map((m) => (
							<TouchableOpacity key={m} style={[styles.smallChip, m === duration && styles.smallChipActive]} onPress={() => setDuration(m === duration ? 0 : m)}>
								<Text style={[styles.smallChipText, m === duration && { color: PRIMARY }]}>{formatDuration(m)}</Text>
							</TouchableOpacity>
						))}
					</View>
					</> : null}
				</View>

				<View style={styles.card}>
					<Label>Place</Label>
					<TouchableOpacity style={[styles.input, styles.pickField]} onPress={onPlacePress} accessibilityRole="button">
						<MaterialIcons name="add-location-alt" size={18} color={PRIMARY} />
						<Text style={[styles.pickText, !place.place && { color: "#9CA3AF" }]} numberOfLines={2}>{place.place || "Choose on the map"}</Text>
						{place.place ? (
							<TouchableOpacity hitSlop={8} onPress={() => setPlace({ place: "", latitude: "", longitude: "" })} accessibilityRole="button" accessibilityLabel="Clear the place">
								<MaterialIcons name="close" size={18} color="#9CA3AF" />
							</TouchableOpacity>
						) : null}
					</TouchableOpacity>
					<TouchableOpacity style={styles.preferredLink} onPress={onPreferredPress} hitSlop={6} accessibilityRole="button">
						<MaterialIcons name="star-outline" size={16} color={PRIMARY} />
						<Text style={styles.preferredLinkText}>Choose from preferred locations</Text>
					</TouchableOpacity>

					<Label>Note (optional)</Label>
					<TextInput style={[styles.input, styles.noteInput]} value={note} onChangeText={setNote} maxLength={500} multiline
						placeholder="Anything passengers should know" placeholderTextColor="#9CA3AF" selectionColor={PRIMARY} cursorColor={PRIMARY} />
				</View>
			</ScrollView>

			<View style={[styles.footer, { paddingBottom: 12 + insets.bottom }]}>
				{existing ? (
					<TouchableOpacity style={[styles.btn, styles.deleteBtn]} disabled={saving} onPress={onDeletePress} accessibilityRole="button">
						<MaterialIcons name="delete-outline" size={18} color="#DC2626" />
						<Text style={styles.deleteText}>Remove</Text>
					</TouchableOpacity>
				) : null}
				<TouchableOpacity style={[styles.btn, styles.saveBtn, { flex: 2 }, saving && { opacity: 0.7 }]} disabled={saving} onPress={onSavePress} accessibilityRole="button">
					{saving ? <ActivityIndicator color="#FFFFFF" /> : (
						<>
							<MaterialIcons name="check" size={18} color="#FFFFFF" />
							<Text style={styles.saveText}>{existing ? "Save" : "Add to plan"}</Text>
						</>
					)}
				</TouchableOpacity>
			</View>

			<Modal visible={choosingPreferred} transparent animationType="fade" onRequestClose={() => setChoosingPreferred(false)}>
				<View style={styles.backdrop}>
					<View style={styles.sheet}>
						<View style={styles.sheetHeader}>
							<Text style={styles.sheetTitle}>Preferred locations</Text>
							<TouchableOpacity hitSlop={10} onPress={() => setChoosingPreferred(false)} accessibilityRole="button" accessibilityLabel="Close">
								<MaterialIcons name="close" size={22} color="#6B7280" />
							</TouchableOpacity>
						</View>
						{(() => {
							if (placesError) return (
								<TouchableOpacity style={styles.retry} onPress={loadPlaces} accessibilityRole="button">
									<MaterialIcons name="refresh" size={18} color="#DC2626" />
									<Text style={styles.retryText}>Couldn't load the preferred locations. Tap to retry.</Text>
								</TouchableOpacity>
							);
							if (!preferredPlaces) return <ActivityIndicator color={PRIMARY} style={{ marginVertical: 16 }} />;
							if (!preferredPlaces.length) return <Text style={styles.hint}>This tour has no preferred locations yet. Add them from Tour Details.</Text>;
							// Those tagged for this kind of item and marked for the schedule's comfort class come first.
							const tag = TAG_FOR_KIND[kind] || "";
							const comfortClass: string = schedule.comfortClass || "";
							const fits = (p: PreferredPlace) => (!tag || (p.tags || []).includes(tag)) && (!comfortClass || (p.comfortClasses || []).includes(comfortClass));
							const suggested = tag || comfortClass ? preferredPlaces.filter(fits) : [];
							const others = preferredPlaces.filter((p) => !suggested.includes(p));
							const renderPlace = (p: PreferredPlace) => (
								<TouchableOpacity key={p.id} style={styles.prefRow} activeOpacity={0.7} onPress={() => onPreferredPick(p)} accessibilityRole="button">
									<MaterialIcons name="place" size={20} color={PRIMARY} />
									<View style={{ flex: 1, marginLeft: 10 }}>
										<Text style={styles.prefName} numberOfLines={1}>{placeNameOf(p)}</Text>
										{p.name && p.place ? <Text style={styles.prefPlace} numberOfLines={1}>{p.place}</Text> : null}
										<View style={styles.prefChips}>
											{(p.tags || []).map((t) => {
												const info = placeTagOf(t);
												return <Text key={t} style={[styles.prefChip, { backgroundColor: info.bg, color: info.color }]}>{t}</Text>;
											})}
											{(p.comfortClasses || []).map((c) => {
												const cs = getComfortClassStyle(c);
												return <Text key={c} style={[styles.prefChip, { backgroundColor: cs.bg, color: cs.fg }]}>{c}</Text>;
											})}
										</View>
									</View>
								</TouchableOpacity>
							);
							return (
								<ScrollView style={{ maxHeight: 420 }}>
									{suggested.length ? (
										<>
											<Text style={styles.groupTitle}>Suggested{tag ? ` for ${tag}` : ""}{comfortClass ? ` · ${comfortClass}` : ""}</Text>
											{suggested.map(renderPlace)}
										</>
									) : null}
									{others.length ? (
										<>
											{suggested.length || tag || comfortClass ? <Text style={styles.groupTitle}>{suggested.length ? "Other locations" : `None tagged for ${tag || comfortClass} yet · all locations`}</Text> : null}
											{others.map(renderPlace)}
										</>
									) : null}
								</ScrollView>
							);
						})()}
					</View>
				</View>
			</Modal>

			<DateTimePickerModal
				isVisible={!!pickingTime}
				mode="time"
				date={pickingTime === "end" ? timeDate(endTime || time, 9) : timeDate(time, 8)}
				onConfirm={(date) => {
					const value = format(date, "HH:mm");
					if (pickingTime === "end") setEndTime(value); else setTime(value);
					setPickingTime("");
				}}
				onCancel={() => setPickingTime("")} />
		</KeyboardAvoidingView>
	);
};

export default observer(TourPlanItem);

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: "#F5F7FF" },
	content: { padding: 16, paddingBottom: 24 },
	center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 32, gap: 10, backgroundColor: "#F5F7FF" },
	centerText: { fontSize: 14, color: "#6B7280", textAlign: "center" },
	card: { backgroundColor: "#FFFFFF", borderRadius: 16, padding: 16, paddingTop: 4, marginBottom: 14, borderWidth: 1, borderColor: "#EEF0F5" },
	label: { marginTop: 12, marginBottom: 8, fontSize: 13, fontWeight: "700", color: "#374151" },
	chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
	preferredLink: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 10, alignSelf: "flex-start" },
	preferredLinkText: { fontSize: 13, fontWeight: "700", color: PRIMARY },
	backdrop: { flex: 1, backgroundColor: "rgba(17,24,39,0.45)", justifyContent: "center", padding: 20 },
	sheet: { backgroundColor: "#FFFFFF", borderRadius: 18, padding: 16 },
	sheetHeader: { flexDirection: "row", alignItems: "center", marginBottom: 6 },
	sheetTitle: { flex: 1, fontSize: 17, fontWeight: "800", color: "#1E1B4B" },
	groupTitle: { marginTop: 10, marginBottom: 2, fontSize: 11, fontWeight: "800", color: "#6B7280", letterSpacing: 0.6, textTransform: "uppercase" },
	prefRow: { flexDirection: "row", alignItems: "flex-start", paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: "#F3F4F6" },
	prefName: { fontSize: 15, fontWeight: "700", color: "#1E1B4B" },
	prefPlace: { marginTop: 1, fontSize: 12, color: "#6B7280" },
	prefChips: { flexDirection: "row", flexWrap: "wrap", gap: 4, marginTop: 4 },
	prefChip: { fontSize: 10, fontWeight: "700", paddingHorizontal: 6, paddingVertical: 2, borderRadius: 999, overflow: "hidden" },
	retry: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 12 },
	retryText: { flex: 1, fontSize: 13, fontWeight: "600", color: "#DC2626" },
	chip: { flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 11, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: "#E4E9F2", backgroundColor: "#F7F9FC" },
	chipText: { fontSize: 13, fontWeight: "600", color: "#374151" },
	input: { minHeight: 46, borderRadius: 12, borderWidth: 1, borderColor: "#E4E9F2", backgroundColor: "#F7F9FC", paddingHorizontal: 12, fontSize: 15, color: "#111827" },
	noteInput: { minHeight: 80, paddingTop: 12, textAlignVertical: "top" },
	row: { flexDirection: "row", alignItems: "center", gap: 10 },
	pickField: { flex: 1, flexDirection: "row", alignItems: "center", gap: 8 },
	pickText: { flex: 1, fontSize: 15, color: "#111827" },
	dayChip: { minWidth: 42, height: 42, borderRadius: 12, borderWidth: 1, borderColor: "#E4E9F2", backgroundColor: "#F7F9FC", alignItems: "center", justifyContent: "center", paddingHorizontal: 8 },
	dayChipActive: { backgroundColor: PRIMARY, borderColor: PRIMARY },
	dayChipText: { fontSize: 14, fontWeight: "700", color: "#374151" },
	hint: { marginTop: 6, fontSize: 12, color: "#6B7280" },
	segment: { flexDirection: "row", backgroundColor: "#EEF2FF", borderRadius: 12, padding: 3, alignSelf: "flex-start" },
	segmentItem: { paddingHorizontal: 16, paddingVertical: 7, borderRadius: 10 },
	segmentItemActive: { backgroundColor: "#FFFFFF" },
	segmentText: { fontSize: 13, fontWeight: "700", color: "#6B7280" },
	segmentTextActive: { color: PRIMARY },
	to: { fontSize: 13, color: "#6B7280" },
	step: { width: 42, height: 42, borderRadius: 12, backgroundColor: "#EEF2FF", alignItems: "center", justifyContent: "center" },
	durationText: { flex: 1, textAlign: "center", fontSize: 16, fontWeight: "700", color: "#1E1B4B" },
	smallChip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, borderWidth: 1, borderColor: "#E4E9F2", backgroundColor: "#F7F9FC" },
	smallChipActive: { borderColor: PRIMARY, backgroundColor: "#EEF2FF" },
	smallChipText: { fontSize: 12, fontWeight: "600", color: "#374151" },
	footer: { flexDirection: "row", gap: 10, paddingHorizontal: 16, paddingTop: 12, backgroundColor: "#F5F7FF", borderTopWidth: 1, borderTopColor: "#E5E7EB" },
	btn: { flex: 1, flexDirection: "row", gap: 6, alignItems: "center", justifyContent: "center", borderRadius: 14, paddingVertical: 14 },
	saveBtn: { backgroundColor: PRIMARY },
	saveText: { fontSize: 15, fontWeight: "700", color: "#FFFFFF" },
	deleteBtn: { backgroundColor: "#FEE2E2" },
	deleteText: { fontSize: 15, fontWeight: "700", color: "#DC2626" },
});
