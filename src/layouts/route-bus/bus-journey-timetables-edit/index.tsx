import React, { useState, useRef, useEffect } from "react";
import { StyleSheet, View, ScrollView, Text as RNText, TouchableOpacity, Alert, ActivityIndicator } from "react-native";
import axios, { AxiosRequestConfig, RawAxiosRequestHeaders } from "axios";
import { useRoute } from "@react-navigation/native";
import { observer } from "mobx-react";
import { useStore } from "mobx-store-provider";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import DateTimePickerModal from "react-native-modal-datetime-picker";
import RBSheet from "react-native-raw-bottom-sheet";
import { format, parse, isValid } from "date-fns";
import AppStore from "../../../store/AppStore";
import { routeBusTimetableTypes } from "../../../app/routes-common";
import { BASE_URL } from "../../../config";

const PRIMARY = "#4F46E5";

const client = axios.create({ baseURL: BASE_URL });

// Running days are stored as "2,3,4,5,6" with 1 = Sunday.
const WEEKDAYS = [
	{ day: 1, letter: "S", name: "Sun" },
	{ day: 2, letter: "M", name: "Mon" },
	{ day: 3, letter: "T", name: "Tue" },
	{ day: 4, letter: "W", name: "Wed" },
	{ day: 5, letter: "T", name: "Thu" },
	{ day: 6, letter: "F", name: "Fri" },
	{ day: 7, letter: "S", name: "Sat" },
];
const DEFAULT_DAYS = [2, 3, 4, 5, 6];

const TYPE_META: Record<string, { icon: keyof typeof MaterialIcons.glyphMap; fg: string; bg: string; hint: string }> = {
	"Everyday": { icon: "all-inclusive", fg: "#047857", bg: "#D1FAE5", hint: "Every day of the week" },
	"Weekdays": { icon: "work-outline", fg: "#4338CA", bg: "#EEF2FF", hint: "Monday to Friday" },
	"Weekends": { icon: "weekend", fg: "#B45309", bg: "#FEF3C7", hint: "Saturday and Sunday" },
	"Selected Days": { icon: "view-week", fg: "#0E7490", bg: "#CFFAFE", hint: "Pick the days it runs" },
	"Selected Dates": { icon: "event", fg: "#BE185D", bg: "#FCE7F3", hint: "Specific dates, e.g. holidays" },
};
const typeMeta = (t?: string) => TYPE_META[t || ""] || { icon: "schedule" as const, fg: "#4B5563", bg: "#F3F4F6", hint: "" };

const parseDays = (value?: string): number[] =>
	(value || "").split(",").map(d => parseInt(d, 10)).filter(d => d >= 1 && d <= 7);

const daysForType = (type: string, runningDays?: string): number[] => {
	switch (type) {
		case "Everyday": return [1, 2, 3, 4, 5, 6, 7];
		case "Weekdays": return [2, 3, 4, 5, 6];
		case "Weekends": return [1, 7];
		case "Selected Days": return parseDays(runningDays);
		default: return [];
	}
};

const parseYmd = (s?: string) => {
	const d = s ? parse(s, "yyyy-MM-dd", new Date()) : null;
	return d && isValid(d) ? d : null;
};
const prettyDate = (s?: string) => {
	const d = parseYmd(s);
	return d ? format(d, "d MMM yyyy") : s || "";
};
const shortDate = (s?: string) => {
	const d = parseYmd(s);
	return d ? format(d, "EEE d MMM") : s || "";
};
const minutesOf = (hhmm?: string) => {
	const [h, m] = (hhmm || "").split(":").map(n => parseInt(n, 10));
	return isNaN(h) ? -1 : h * 60 + (isNaN(m) ? 0 : m);
};
const plural = (n: number, one: string) => `${n} ${n === 1 ? one : one + "s"}`;

type Picker = { kind: "turn" | "turnTime" | "date"; timetableIndex: number; turnIndex?: number } | null;

const RouteBusJourneyTimetablesEdit = ({ navigation }): React.ReactElement => {

	const route = useRoute<any>();
	const appStore = useStore(AppStore);
	const isReturn = route.params?.journeyType === "RouteBusReturnJourney";
	const scheduleIndex: number = route.params?.scheduleIndex ?? 0;
	const journey = isReturn ? appStore.routeBus.returnJourney : appStore.routeBus.journey;
	const schedule = journey?.schedules?.[scheduleIndex];
	const timetables: any[] = schedule?.timetables?.slice() || [];

	// null = no form, -1 = adding, >= 0 = editing that timetable
	const [formIndex, setFormIndex] = useState<number | null>(null);
	const [formType, setFormType] = useState<string>(routeBusTimetableTypes[0]);
	const [formDays, setFormDays] = useState<number[]>(DEFAULT_DAYS);
	const [formError, setFormError] = useState("");

	const [picker, setPicker] = useState<Picker>(null);
	const [pickerDate, setPickerDate] = useState<Date>(new Date());

	const [busy, setBusy] = useState(false);
	const [selectedIndex, setSelectedIndex] = useState(-1);
	const [confirmDelete, setConfirmDelete] = useState(false);

	const config = (): AxiosRequestConfig => ({
		headers: { Accept: "application/json", token: appStore.user.accessToken } as RawAxiosRequestHeaders,
	});

	// Every change goes to the server first; the screen only changes once it accepts.
	// The server appends new turns and dates and addresses them by position, so the
	// store must keep the same order. Sorting is done only when displaying.
	const send = async (path: string, body: any = {}): Promise<boolean> => {
		const base = `/routebuses/${appStore.routeBus.objectId}/${isReturn ? "returnJourney" : "journey"}/schedules/${scheduleIndex}/`;
		setBusy(true);
		try {
			const response = await client.put(base + path, body, config());
			if (response.data?.success === "false") {
				Alert.alert("Not saved", response.data?.message || "Please try again.");
				return false;
			}
			return true;
		} catch (err: any) {
			console.log(err);
			Alert.alert("Not saved", err?.response?.data?.message || "Please check your connection and try again.");
			return false;
		} finally {
			setBusy(false);
		}
	};
	const refActions = useRef<any>();

	const openAdd = () => {
		const used = timetables.map(t => t.type);
		setFormType(routeBusTimetableTypes.find(t => !used.includes(t)) || routeBusTimetableTypes[0]);
		setFormDays(DEFAULT_DAYS);
		setFormError("");
		setFormIndex(-1);
	};

	const openEdit = (index: number) => {
		const t = timetables[index];
		if (!t) return;
		setFormType(t.type || routeBusTimetableTypes[0]);
		const days = parseDays(t.runningDays);
		setFormDays(days.length ? days : DEFAULT_DAYS);
		setFormError("");
		setFormIndex(index);
	};

	// The header's + button asks for the add form through a route param.
	useEffect(() => {
		if (route.params?.addRequest && schedule) openAdd();
	}, [route.params?.addRequest]);

	const toggleDay = (day: number) => {
		setFormError("");
		setFormDays(prev => prev.includes(day) ? prev.filter(d => d !== day) : [...prev, day].sort());
	};

	const onSaveForm = async () => {
		if (busy) return;
		if (formType === "Selected Days" && formDays.length === 0) {
			setFormError("Pick at least one day");
			return;
		}
		const runningDays = formType === "Selected Days" ? formDays.join(",") : "";
		const body = { type: formType, runningDays };
		if (formIndex === -1) {
			const newIndex = schedule.timetables.length;
			if (!(await send("timetables/add", body))) return;
			// The add endpoint only stores the type, so set the running days separately.
			if (runningDays) await send(`timetables/${newIndex}/edit`, body);
			schedule.addTimetable(formType, runningDays);
		} else if (formIndex !== null) {
			if (!(await send(`timetables/${formIndex}/edit`, body))) return;
			const t = schedule.timetables[formIndex];
			t.setTimetableType(formType);
			t.setRunningDays(runningDays);
		}
		setFormIndex(null);
	};

	const onMorePress = (index: number) => {
		setSelectedIndex(index);
		setConfirmDelete(false);
		refActions.current?.open();
	};

	const onDeleteTimetable = async () => {
		if (busy) return;
		if (!(await send(`timetables/delete/${selectedIndex}`))) return;
		schedule.deleteTimetable(selectedIndex);
		refActions.current?.close();
		if (formIndex === selectedIndex) setFormIndex(null);
		setSelectedIndex(-1);
	};

	// ---------- turns and dates ----------

	const openTurnPicker = (timetableIndex: number) => {
		const turns = timetables[timetableIndex]?.turns || [];
		const last = turns[turns.length - 1]?.startTime;
		const d = new Date();
		const mins = minutesOf(last);
		if (mins >= 0) d.setHours(Math.floor(mins / 60), mins % 60, 0, 0);
		else d.setHours(6, 0, 0, 0);
		setPickerDate(d);
		setPicker({ kind: "turn", timetableIndex });
	};

	const openDatePicker = (timetableIndex: number) => {
		const dates = timetables[timetableIndex]?.dates || [];
		setPickerDate(parseYmd(dates[dates.length - 1]) || parseYmd(schedule?.fromDate) || new Date());
		setPicker({ kind: "date", timetableIndex });
	};

	const onPickerConfirm = async (date: Date) => {
		const p = picker;
		setPicker(null);
		if (!p || busy) return;
		const tIndex = p.timetableIndex;
		const t = schedule.timetables[tIndex];
		if (!t) return;
		if (p.kind === "turn" || p.kind === "turnTime") {
			const time = format(date, "HH:mm");
			if (t.turns.some((x: any, i: number) => x.startTime === time && i !== p.turnIndex)) {
				Alert.alert("Already added", `There is already a turn at ${time}.`);
				return;
			}
			if (p.kind === "turn") {
				if (!(await send(`timetables/${tIndex}/turns/add`, { startTime: time }))) return;
				schedule.addTurnAfterIndex(tIndex, t.turns.length - 1, "", time, "", [], "", "");
			} else {
				const turnIndex = p.turnIndex as number;
				if (!(await send(`timetables/${tIndex}/turns/${turnIndex}/startTime/${encodeURIComponent(time)}`))) return;
				schedule.editTurnAtIndex(tIndex, turnIndex, time);
			}
		} else {
			const value = format(date, "yyyy-MM-dd");
			if (t.dates.includes(value)) return;
			if (!(await send(`timetables/${tIndex}/dates/add`, { date: value }))) return;
			t.addDate(t.dates.length - 1, value);
		}
	};

	const openTurnTimePicker = (timetableIndex: number, turnIndex: number) => {
		const mins = minutesOf(schedule.timetables[timetableIndex]?.turns[turnIndex]?.startTime);
		const d = new Date();
		if (mins >= 0) d.setHours(Math.floor(mins / 60), mins % 60, 0, 0);
		setPickerDate(d);
		setPicker({ kind: "turnTime", timetableIndex, turnIndex });
	};

	const onRemoveDate = async (timetableIndex: number, dateIndex: number) => {
		if (busy) return;
		if (!(await send(`timetables/${timetableIndex}/dates/${dateIndex}/delete`))) return;
		schedule.timetables[timetableIndex]?.deleteDateByIndex(dateIndex);
	};

	const onTurnPress = (timetableIndex: number, turnIndex: number) =>
		navigation.navigate("RouteBusTurnUpdate", {
			scheduleIndex,
			timetableIndex,
			turnIndex,
			journeyType: route.params?.journeyType,
		});

	const onTurnLongPress = (timetableIndex: number, turnIndex: number, time: string) =>
		Alert.alert(`Turn at ${time}`, "Change its departure time, or remove it with its stop times and buses.", [
			{ text: "Change time", onPress: () => openTurnTimePicker(timetableIndex, turnIndex) },
			{
				text: "Remove", style: "destructive", onPress: async () => {
					if (!(await send(`timetables/${timetableIndex}/turns/${turnIndex}/delete`))) return;
					schedule.deleteTurnByIndex(timetableIndex, turnIndex);
				},
			},
			{ text: "Cancel", style: "cancel" },
		]);

	// ---------- render ----------

	const renderDayDots = (days: number[]) => (
		<View style={styles.dayDots}>
			{WEEKDAYS.map(w => {
				const on = days.includes(w.day);
				return (
					<View key={w.day} style={[styles.dayDot, on && styles.dayDotOn]}>
						<RNText style={[styles.dayDotText, on && styles.dayDotTextOn]}>{w.letter}</RNText>
					</View>
				);
			})}
		</View>
	);

	const renderForm = () => (
		<View style={styles.formCard}>
			<View style={styles.formHeader}>
				<RNText style={styles.formTitle}>{formIndex === -1 ? "New timetable" : "Edit timetable"}</RNText>
				<TouchableOpacity onPress={() => setFormIndex(null)} style={styles.closeButton} accessibilityLabel="Close">
					<MaterialIcons name="close" size={18} color="#374151" />
				</TouchableOpacity>
			</View>
			<RNText style={styles.formSubtitle}>When does this timetable run?</RNText>

			<View style={styles.typeGrid}>
				{routeBusTimetableTypes.map(t => {
					const meta = typeMeta(t);
					const active = formType === t;
					return (
						<TouchableOpacity
							key={t}
							style={[styles.typeOption, active && { borderColor: meta.fg, backgroundColor: meta.bg }]}
							onPress={() => { setFormType(t); setFormError(""); }}
							activeOpacity={0.85}
							accessibilityRole="radio"
							accessibilityState={{ selected: active }}>
							<MaterialIcons name={meta.icon} size={18} color={active ? meta.fg : "#9CA3AF"} />
							<View style={{ flex: 1, marginLeft: 10 }}>
								<RNText style={[styles.typeName, active && { color: meta.fg }]}>{t}</RNText>
								<RNText style={styles.typeHint} numberOfLines={1}>{meta.hint}</RNText>
							</View>
							<MaterialIcons name={active ? "radio-button-checked" : "radio-button-unchecked"} size={20} color={active ? meta.fg : "#D1D5DB"} />
						</TouchableOpacity>
					);
				})}
			</View>

			{formType === "Selected Days" && (
				<View style={styles.dayPicker}>
					{WEEKDAYS.map(w => {
						const on = formDays.includes(w.day);
						return (
							<TouchableOpacity
								key={w.day}
								style={[styles.dayToggle, on && styles.dayToggleOn]}
								onPress={() => toggleDay(w.day)}
								accessibilityRole="checkbox"
								accessibilityState={{ checked: on }}
								accessibilityLabel={w.name}>
								<RNText style={[styles.dayToggleText, on && styles.dayToggleTextOn]}>{w.name}</RNText>
							</TouchableOpacity>
						);
					})}
				</View>
			)}
			{formType === "Selected Dates" && (
				<RNText style={styles.formNote}>Add the dates on the timetable card after saving.</RNText>
			)}
			{!!formError && <RNText style={styles.errorText}>{formError}</RNText>}

			<TouchableOpacity
				style={[styles.primaryButton, busy && { opacity: 0.7 }]}
				onPress={onSaveForm}
				disabled={busy}
				activeOpacity={0.85}
				accessibilityRole="button">
				{busy ? <ActivityIndicator color="#FFFFFF" /> : (
					<>
						<MaterialIcons name={formIndex === -1 ? "add" : "check"} size={20} color="#FFFFFF" />
						<RNText style={styles.primaryButtonText}>{formIndex === -1 ? "Add Timetable" : "Save Changes"}</RNText>
					</>
				)}
			</TouchableOpacity>
		</View>
	);

	const renderTimetable = (t: any, tIndex: number) => {
		const meta = typeMeta(t.type);
		const turns: any[] = (t.turns?.slice() || [])
			.map((turn: any, i: number) => ({ turn, i }))
			.sort((a: any, b: any) => minutesOf(a.turn.startTime) - minutesOf(b.turn.startTime));
		const dates = (t.dates?.slice() || [])
			.map((d: string, i: number) => ({ d, i }))
			.sort((a: any, b: any) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0));
		const days = daysForType(t.type, t.runningDays);
		const isDates = t.type === "Selected Dates";
		const editing = formIndex === tIndex;

		return (
			<View key={tIndex} style={[styles.card, editing && styles.cardEditing]}>
				<View style={styles.cardHeader}>
					<View style={[styles.typeIcon, { backgroundColor: meta.bg }]}>
						<MaterialIcons name={meta.icon} size={20} color={meta.fg} />
					</View>
					<View style={{ flex: 1 }}>
						<RNText style={styles.cardTitle}>{t.type || "Timetable"}</RNText>
						<RNText style={styles.cardSubtitle}>
							{plural(turns.length, "turn")}
							{turns.length > 0 ? ` · ${turns[0].turn.startTime} – ${turns[turns.length - 1].turn.startTime}` : ""}
						</RNText>
					</View>
					<TouchableOpacity
						onPress={() => onMorePress(tIndex)}
						style={styles.moreButton}
						hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
						accessibilityLabel={`Actions for ${t.type} timetable`}>
						<MaterialIcons name="more-vert" size={20} color="#6B7280" />
					</TouchableOpacity>
				</View>

				{!isDates && days.length > 0 && renderDayDots(days)}
				{t.type === "Selected Days" && days.length === 0 && (
					<RNText style={styles.warnText}>No days picked. Edit this timetable to choose them.</RNText>
				)}

				{isDates && (
					<View style={styles.block}>
						<RNText style={styles.blockLabel}>DATES</RNText>
						<View style={styles.chipWrap}>
							{dates.map(({ d, i }) => (
								<View key={d + i} style={styles.dateChip}>
									<RNText style={styles.dateChipText}>{shortDate(d)}</RNText>
									<TouchableOpacity
										onPress={() => onRemoveDate(tIndex, i)}
										disabled={busy}
										hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
										accessibilityLabel={`Remove ${prettyDate(d)}`}>
										<MaterialIcons name="close" size={14} color="#BE185D" />
									</TouchableOpacity>
								</View>
							))}
							<TouchableOpacity style={styles.addChip} onPress={() => openDatePicker(tIndex)} disabled={busy} accessibilityRole="button">
								<MaterialIcons name="add" size={16} color={PRIMARY} />
								<RNText style={styles.addChipText}>Date</RNText>
							</TouchableOpacity>
						</View>
					</View>
				)}

				<View style={styles.block}>
					<RNText style={styles.blockLabel}>DEPARTURES</RNText>
					<View style={styles.chipWrap}>
						{turns.map(({ turn, i }) => (
							<TouchableOpacity
								key={i + "_" + turn.startTime}
								style={styles.turnChip}
								onPress={() => onTurnPress(tIndex, i)}
								onLongPress={() => onTurnLongPress(tIndex, i, turn.startTime)}
								delayLongPress={350}
								activeOpacity={0.8}
								accessibilityLabel={`Turn at ${turn.startTime}${turn.runningNo ? ", running number " + turn.runningNo : ""}. Long press to change or remove`}>
								<RNText style={styles.turnTime}>{turn.startTime || "--:--"}</RNText>
								{!!turn.runningNo && <RNText style={styles.turnNo} numberOfLines={1}>{turn.runningNo}</RNText>}
							</TouchableOpacity>
						))}
						<TouchableOpacity style={[styles.addChip, styles.addTurnChip]} onPress={() => openTurnPicker(tIndex)} disabled={busy} accessibilityRole="button">
							<MaterialIcons name="add" size={16} color={PRIMARY} />
							<RNText style={styles.addChipText}>Turn</RNText>
						</TouchableOpacity>
					</View>
					{turns.length === 0 && (
						<RNText style={styles.blockHint}>Add the times the bus leaves the first stop.</RNText>
					)}
				</View>
			</View>
		);
	};

	if (!schedule) {
		return (
			<View style={[styles.screen, styles.emptyState]}>
				<View style={styles.emptyIcon}>
					<MaterialIcons name="error-outline" size={40} color={PRIMARY} />
				</View>
				<RNText style={styles.emptyTitle}>Schedule not found</RNText>
				<RNText style={styles.emptySubtitle}>Go back and open a schedule again.</RNText>
			</View>
		);
	}

	const totalTurns = timetables.reduce((n, t) => n + (t.turns?.length || 0), 0);
	const selected = selectedIndex >= 0 ? timetables[selectedIndex] : null;

	return (
		<View style={styles.screen}>
			<ScrollView style={styles.screen} contentContainerStyle={styles.content}>
				<View style={styles.banner}>
					<View style={[styles.bannerIcon, { backgroundColor: isReturn ? "#CFFAFE" : "#D1FAE5" }]}>
						<MaterialIcons name="date-range" size={20} color={isReturn ? "#0E7490" : "#047857"} />
					</View>
					<View style={{ flex: 1 }}>
						<RNText style={styles.bannerTag}>{isReturn ? "RETURN JOURNEY" : "JOURNEY"} · SCHEDULE {scheduleIndex + 1}</RNText>
						<RNText style={styles.bannerTitle} numberOfLines={1}>
							{prettyDate(schedule.fromDate) || "No start"}  →  {prettyDate(schedule.toDate) || "Ongoing"}
						</RNText>
						<RNText style={styles.bannerSubtitle}>
							{plural(timetables.length, "timetable")} · {plural(totalTurns, "turn")}
						</RNText>
					</View>
					{busy && <ActivityIndicator size="small" color={PRIMARY} style={{ marginLeft: 8 }} />}
					{formIndex === null && (
						<TouchableOpacity style={styles.bannerAdd} onPress={openAdd} activeOpacity={0.85} accessibilityRole="button">
							<MaterialIcons name="add" size={18} color="#FFFFFF" />
							<RNText style={styles.bannerAddText}>Add</RNText>
						</TouchableOpacity>
					)}
				</View>

				{formIndex !== null && renderForm()}

				{timetables.map(renderTimetable)}

				{timetables.length === 0 && formIndex === null && (
					<View style={styles.emptyState}>
						<View style={styles.emptyIcon}>
							<MaterialIcons name="view-agenda" size={40} color={PRIMARY} />
						</View>
						<RNText style={styles.emptyTitle}>No timetables yet</RNText>
						<RNText style={styles.emptySubtitle}>
							Add a timetable for when the bus runs, such as Weekdays, then add its departure times.
						</RNText>
						<TouchableOpacity style={[styles.primaryButton, { paddingHorizontal: 22 }]} onPress={openAdd} activeOpacity={0.85}>
							<MaterialIcons name="add" size={20} color="#FFFFFF" />
							<RNText style={styles.primaryButtonText}>Add Timetable</RNText>
						</TouchableOpacity>
					</View>
				)}

				{totalTurns > 0 && (
					<RNText style={styles.hint}>Tap a departure to set its stop times and bus. Long press to change or remove it. Changes save straight away.</RNText>
				)}
			</ScrollView>

			<DateTimePickerModal
				isVisible={picker !== null}
				mode={picker?.kind === "date" ? "date" : "time"}
				display={picker?.kind === "date" ? "inline" : undefined}
				date={pickerDate}
				minimumDate={picker?.kind === "date" ? parseYmd(schedule.fromDate) || undefined : undefined}
				maximumDate={picker?.kind === "date" ? parseYmd(schedule.toDate) || undefined : undefined}
				timeZoneName="Asia/Colombo"
				onConfirm={onPickerConfirm}
				onCancel={() => setPicker(null)} />

			<RBSheet
				ref={refActions}
				draggable
				height={confirmDelete ? 300 : 230}
				onClose={() => setConfirmDelete(false)}
				customStyles={{ container: styles.sheet, draggableIcon: styles.sheetHandle }}>
				{selected && (
					<View style={styles.sheetBody}>
						{confirmDelete ? (
							<View style={{ alignItems: "center" }}>
								<View style={styles.dangerIcon}>
									<MaterialIcons name="warning-amber" size={28} color="#DC2626" />
								</View>
								<RNText style={styles.sheetTitle}>Delete the {selected.type} timetable?</RNText>
								<RNText style={styles.confirmText}>
									{(selected.turns?.length || 0) > 0
										? `Its ${plural(selected.turns.length, "turn")} will be deleted too.`
										: "It has no turns yet."}
								</RNText>
								<View style={styles.buttonRow}>
									<TouchableOpacity style={[styles.secondaryButton, { flex: 1 }]} onPress={() => setConfirmDelete(false)}>
										<RNText style={styles.secondaryButtonText}>Cancel</RNText>
									</TouchableOpacity>
									<TouchableOpacity style={[styles.dangerButton, { flex: 1, marginLeft: 10 }, busy && { opacity: 0.7 }]} onPress={onDeleteTimetable} disabled={busy}>
										{busy ? <ActivityIndicator color="#FFFFFF" /> : <RNText style={styles.dangerButtonText}>Delete</RNText>}
									</TouchableOpacity>
								</View>
							</View>
						) : (
							<>
								<RNText style={styles.sheetTitle}>{selected.type || "Timetable"}</RNText>
								<RNText style={styles.sheetSubtitle}>{plural(selected.turns?.length || 0, "turn")}</RNText>
								<TouchableOpacity style={styles.actionRow} onPress={() => { refActions.current?.close(); openEdit(selectedIndex); }}>
									<View style={[styles.actionIcon, { backgroundColor: "#EEF2FF" }]}>
										<MaterialIcons name="edit" size={18} color={PRIMARY} />
									</View>
									<RNText style={styles.actionText}>Change running days</RNText>
									<MaterialIcons name="chevron-right" size={22} color="#9CA3AF" />
								</TouchableOpacity>
								<TouchableOpacity style={styles.actionRow} onPress={() => setConfirmDelete(true)}>
									<View style={[styles.actionIcon, { backgroundColor: "#FEE2E2" }]}>
										<MaterialIcons name="delete-outline" size={18} color="#DC2626" />
									</View>
									<RNText style={[styles.actionText, { color: "#DC2626" }]}>Delete timetable</RNText>
									<MaterialIcons name="chevron-right" size={22} color="#9CA3AF" />
								</TouchableOpacity>
							</>
						)}
					</View>
				)}
			</RBSheet>
		</View>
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

	banner: { flexDirection: "row", alignItems: "center", backgroundColor: "#FFFFFF", borderRadius: 18, padding: 14, ...shadow },
	bannerIcon: { width: 44, height: 44, borderRadius: 14, alignItems: "center", justifyContent: "center", marginRight: 12 },
	bannerTag: { fontSize: 10, fontWeight: "800", color: "#9CA3AF", letterSpacing: 0.8 },
	bannerTitle: { fontSize: 15, fontWeight: "800", color: "#1E1B4B", marginTop: 2 },
	bannerSubtitle: { fontSize: 12, color: "#6B7280", marginTop: 1 },
	bannerAdd: {
		flexDirection: "row", alignItems: "center", backgroundColor: PRIMARY,
		paddingVertical: 8, paddingHorizontal: 12, borderRadius: 10, marginLeft: 8,
	},
	bannerAddText: { color: "#FFFFFF", fontWeight: "700", fontSize: 14, marginLeft: 2 },

	// Form
	formCard: {
		backgroundColor: "#FFFFFF", borderRadius: 18, padding: 16, marginTop: 12,
		borderWidth: 1.5, borderColor: "#C7D2FE", ...shadow,
	},
	formHeader: { flexDirection: "row", alignItems: "center" },
	formTitle: { flex: 1, fontSize: 17, fontWeight: "800", color: "#1E1B4B" },
	formSubtitle: { fontSize: 13, color: "#6B7280", marginTop: 2, marginBottom: 10 },
	formNote: { fontSize: 12, color: "#6B7280", marginTop: 4 },
	closeButton: { width: 32, height: 32, borderRadius: 16, backgroundColor: "#F3F4F6", alignItems: "center", justifyContent: "center" },
	typeGrid: {},
	typeOption: {
		flexDirection: "row", alignItems: "center", borderWidth: 1.5, borderColor: "#E5E7EB",
		borderRadius: 14, paddingVertical: 10, paddingHorizontal: 12, marginBottom: 8,
	},
	typeName: { fontSize: 15, fontWeight: "700", color: "#111827" },
	typeHint: { fontSize: 12, color: "#6B7280", marginTop: 1 },
	dayPicker: { flexDirection: "row", justifyContent: "space-between", marginTop: 4 },
	dayToggle: {
		flex: 1, marginHorizontal: 2, paddingVertical: 9, borderRadius: 10, alignItems: "center",
		borderWidth: 1, borderColor: "#E5E7EB", backgroundColor: "#F9FAFB",
	},
	dayToggleOn: { backgroundColor: "#0E7490", borderColor: "#0E7490" },
	dayToggleText: { fontSize: 12, fontWeight: "700", color: "#6B7280" },
	dayToggleTextOn: { color: "#FFFFFF" },
	errorText: { color: "#DC2626", fontSize: 12, marginTop: 8 },
	warnText: { color: "#B45309", fontSize: 12, marginTop: 10 },

	// Timetable card
	card: { backgroundColor: "#FFFFFF", borderRadius: 18, padding: 14, marginTop: 12, ...shadow },
	cardEditing: { borderWidth: 1.5, borderColor: PRIMARY },
	cardHeader: { flexDirection: "row", alignItems: "center" },
	typeIcon: { width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center", marginRight: 12 },
	cardTitle: { fontSize: 16, fontWeight: "800", color: "#111827" },
	cardSubtitle: { fontSize: 13, color: "#6B7280", marginTop: 1 },
	moreButton: { padding: 4 },
	dayDots: { flexDirection: "row", marginTop: 12 },
	dayDot: {
		width: 26, height: 26, borderRadius: 13, backgroundColor: "#F3F4F6",
		alignItems: "center", justifyContent: "center", marginRight: 6,
	},
	dayDotOn: { backgroundColor: "#1E1B4B" },
	dayDotText: { fontSize: 11, fontWeight: "800", color: "#9CA3AF" },
	dayDotTextOn: { color: "#FDE047" },

	block: { marginTop: 14, paddingTop: 12, borderTopWidth: 1, borderTopColor: "#F3F4F6" },
	blockLabel: { fontSize: 10, fontWeight: "800", color: "#9CA3AF", letterSpacing: 1, marginBottom: 8 },
	blockHint: { fontSize: 12, color: "#9CA3AF", marginTop: 6 },
	chipWrap: { flexDirection: "row", flexWrap: "wrap", marginHorizontal: -3 },
	turnChip: {
		minWidth: 64, alignItems: "center", backgroundColor: "#EEF2FF", borderRadius: 10,
		paddingVertical: 7, paddingHorizontal: 10, margin: 3,
	},
	turnTime: { fontSize: 15, fontWeight: "800", color: "#1E1B4B", fontVariant: ["tabular-nums"] },
	turnNo: { fontSize: 10, fontWeight: "700", color: PRIMARY, marginTop: 1, maxWidth: 70 },
	dateChip: {
		flexDirection: "row", alignItems: "center", backgroundColor: "#FCE7F3", borderRadius: 999,
		paddingVertical: 6, paddingLeft: 10, paddingRight: 8, margin: 3,
	},
	dateChipText: { fontSize: 13, fontWeight: "700", color: "#9D174D", marginRight: 6 },
	addChip: {
		flexDirection: "row", alignItems: "center", justifyContent: "center", borderWidth: 1.5,
		borderStyle: "dashed", borderColor: "#A5B4FC", borderRadius: 999, paddingVertical: 6, paddingHorizontal: 10, margin: 3,
	},
	addTurnChip: { borderRadius: 10, minWidth: 64, paddingVertical: 9 },
	addChipText: { color: PRIMARY, fontSize: 13, fontWeight: "700", marginLeft: 2 },

	// Empty
	emptyState: { alignItems: "center", justifyContent: "center", paddingVertical: 50, paddingHorizontal: 30 },
	emptyIcon: {
		width: 80, height: 80, borderRadius: 40, backgroundColor: "#EEF2FF",
		alignItems: "center", justifyContent: "center", marginBottom: 16,
	},
	emptyTitle: { fontSize: 18, fontWeight: "800", color: "#1E1B4B" },
	emptySubtitle: { marginTop: 6, fontSize: 14, color: "#6B7280", textAlign: "center" },

	primaryButton: {
		flexDirection: "row", alignItems: "center", justifyContent: "center",
		backgroundColor: PRIMARY, paddingVertical: 13, borderRadius: 14, marginTop: 16,
	},
	primaryButtonText: { color: "#FFFFFF", fontSize: 15, fontWeight: "700", marginLeft: 6 },
	hint: { textAlign: "center", color: "#9CA3AF", fontSize: 12, marginTop: 16, paddingHorizontal: 20 },

	// Sheet
	sheet: { borderTopLeftRadius: 22, borderTopRightRadius: 22, backgroundColor: "#FFFFFF" },
	sheetHandle: { backgroundColor: "#D1D5DB", width: 40 },
	sheetBody: { paddingHorizontal: 18, paddingTop: 4, paddingBottom: 18 },
	sheetTitle: { fontSize: 18, fontWeight: "800", color: "#1E1B4B", textAlign: "center" },
	sheetSubtitle: { fontSize: 13, color: "#6B7280", textAlign: "center", marginTop: 2, marginBottom: 6 },
	actionRow: { flexDirection: "row", alignItems: "center", paddingVertical: 11 },
	actionIcon: { width: 36, height: 36, borderRadius: 10, alignItems: "center", justifyContent: "center", marginRight: 12 },
	actionText: { flex: 1, fontSize: 15, fontWeight: "700", color: "#111827" },
	dangerIcon: {
		width: 56, height: 56, borderRadius: 28, backgroundColor: "#FEE2E2",
		alignItems: "center", justifyContent: "center", marginBottom: 12,
	},
	confirmText: { fontSize: 14, color: "#6B7280", textAlign: "center", marginTop: 6 },
	buttonRow: { flexDirection: "row", alignSelf: "stretch", marginTop: 18 },
	secondaryButton: {
		alignItems: "center", paddingVertical: 12, borderRadius: 12,
		borderWidth: 1, borderColor: "#E5E7EB", backgroundColor: "#FFFFFF",
	},
	secondaryButtonText: { color: "#374151", fontSize: 15, fontWeight: "700" },
	dangerButton: { alignItems: "center", paddingVertical: 12, borderRadius: 12, backgroundColor: "#DC2626" },
	dangerButtonText: { color: "#FFFFFF", fontSize: 15, fontWeight: "700" },
});

export default observer(RouteBusJourneyTimetablesEdit);
