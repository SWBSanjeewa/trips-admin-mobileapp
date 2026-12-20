import React, { useState, useRef, useEffect } from "react";
import { StyleSheet, View, ScrollView, Text as RNText, TouchableOpacity, ActivityIndicator, Alert } from "react-native";
import axios, { AxiosRequestConfig, RawAxiosRequestHeaders } from "axios";
import { useRoute } from "@react-navigation/native";
import { observer } from "mobx-react";
import { useStore } from "mobx-store-provider";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import DateTimePickerModal from "react-native-modal-datetime-picker";
import RBSheet from "react-native-raw-bottom-sheet";
import { format, parse, isValid, differenceInCalendarDays } from "date-fns";
import AppStore from "../../../store/AppStore";
import { BASE_URL } from "../../../config";

const PRIMARY = "#4F46E5";

const client = axios.create({ baseURL: BASE_URL });

// Schedules are stored as "yyyy-MM-dd".
const parseDate = (s?: string): Date | null => {
	if (!s) return null;
	const d = parse(s, "yyyy-MM-dd", new Date());
	return isValid(d) ? d : null;
};
const prettyDate = (s?: string) => {
	const d = parseDate(s);
	return d ? format(d, "d MMM yyyy") : "";
};

type Status = { label: string; fg: string; bg: string; icon: keyof typeof MaterialIcons.glyphMap };
const getStatus = (from?: string, to?: string): Status => {
	const today = new Date();
	const f = parseDate(from);
	const t = parseDate(to);
	if (t && differenceInCalendarDays(t, today) < 0) return { label: "Ended", fg: "#6B7280", bg: "#F3F4F6", icon: "history" };
	if (f && differenceInCalendarDays(f, today) > 0) return { label: "Upcoming", fg: "#B45309", bg: "#FEF3C7", icon: "schedule" };
	if (f || t) return { label: "Active", fg: "#047857", bg: "#D1FAE5", icon: "play-circle-outline" };
	return { label: "No dates", fg: "#6B7280", bg: "#F3F4F6", icon: "help-outline" };
};

const plural = (n: number, one: string) => `${n} ${n === 1 ? one : one + "s"}`;

const RouteBusJourneySchedulesEdit = ({ navigation }): React.ReactElement => {

	const route = useRoute<any>();
	const appStore = useStore(AppStore);
	const isReturn = route.params?.journeyType === "RouteBusReturnJourney";
	const journey = isReturn ? appStore.routeBus.returnJourney : appStore.routeBus.journey;
	const schedules: any[] = journey?.schedules?.slice() || [];

	// null = list only, -1 = adding, >= 0 = editing that schedule
	const [formIndex, setFormIndex] = useState<number | null>(null);
	const [fromDate, setFromDate] = useState("");
	const [toDate, setToDate] = useState("");
	const [error, setError] = useState("");
	const [picker, setPicker] = useState<"from" | "to" | null>(null);

	const [saving, setSaving] = useState(false);
	const [selectedIndex, setSelectedIndex] = useState(-1);
	const [confirmDelete, setConfirmDelete] = useState(false);
	const refActions = useRef<any>();

	const openAdd = () => {
		// Start the new schedule the day after the last one ends, when there is one.
		const lastEnd = parseDate(schedules[schedules.length - 1]?.toDate);
		const start = lastEnd ? new Date(lastEnd.getTime() + 86400000) : new Date();
		setFromDate(format(start, "yyyy-MM-dd"));
		setToDate("");
		setError("");
		setFormIndex(-1);
	};

	const openEdit = (index: number) => {
		const s = schedules[index];
		if (!s) return;
		setFromDate(s.fromDate || "");
		setToDate(s.toDate || "");
		setError("");
		setFormIndex(index);
	};

	// The header's + button asks for the add form through a route param.
	useEffect(() => {
		if (route.params?.addRequest) openAdd();
	}, [route.params?.addRequest]);

	const closeForm = () => {
		setFormIndex(null);
		setError("");
	};

	const journeyPath = isReturn ? "returnJourney" : "journey";
	const config = (): AxiosRequestConfig => ({
		headers: { Accept: "application/json", token: appStore.user.accessToken } as RawAxiosRequestHeaders,
	});

	// Saves straight to the server; the screen only changes once it accepts.
	const send = async (path: string, body: any = {}): Promise<boolean> => {
		try {
			const response = await client.put(`/routebuses/${appStore.routeBus.objectId}/${journeyPath}/schedules/${path}`, body, config());
			if (response.data?.success === "false") {
				Alert.alert("Not saved", response.data?.message || "Please try again.");
				return false;
			}
			return true;
		} catch (err: any) {
			console.log(err);
			Alert.alert("Not saved", err?.response?.data?.message || "Please check your connection and try again.");
			return false;
		}
	};

	const onSave = async () => {
		if (saving) return;
		const f = parseDate(fromDate);
		const t = parseDate(toDate);
		if (!f) {
			setError("Choose the date this schedule starts");
			return;
		}
		if (t && differenceInCalendarDays(t, f) < 0) {
			setError("The end date must be on or after the start date");
			return;
		}
		const body = { fromDate, toDate };
		setSaving(true);
		try {
			if (formIndex === -1) {
				if (!(await send("add", body))) return;
				if (isReturn) appStore.routeBus.addReturnJourneySchedule(fromDate, toDate);
				else appStore.routeBus.addJourneySchedule(fromDate, toDate);
			} else if (formIndex !== null) {
				if (!(await send(`${formIndex}/edit`, body))) return;
				journey.schedules[formIndex].setFromDate(fromDate);
				journey.schedules[formIndex].setToDate(toDate);
			}
			closeForm();
		} finally {
			setSaving(false);
		}
	};

	const onSchedulePress = (index: number) =>
		navigation.navigate("RouteBusJourneyTimetablesEdit", {
			id: appStore.routeBus.id,
			journeyType: route.params?.journeyType,
			scheduleIndex: index,
		});

	const onMorePress = (index: number) => {
		setSelectedIndex(index);
		setConfirmDelete(false);
		refActions.current?.open();
	};

	const onDelete = async () => {
		if (saving) return;
		setSaving(true);
		const ok = await send(`delete/${selectedIndex}`);
		setSaving(false);
		if (!ok) return;
		journey.deleteScheduleByIndex(selectedIndex);
		refActions.current?.close();
		setSelectedIndex(-1);
		if (formIndex === selectedIndex) closeForm();
	};

	const onPickerConfirm = (date: Date) => {
		const value = format(date, "yyyy-MM-dd");
		if (picker === "from") setFromDate(value);
		else setToDate(value);
		setPicker(null);
		setError("");
	};

	// ---------- render ----------

	const renderDateField = (which: "from" | "to", label: string, value: string, placeholder: string) => (
		<TouchableOpacity
			style={[styles.dateField, picker === which && styles.dateFieldActive]}
			onPress={() => setPicker(which)}
			activeOpacity={0.8}
			accessibilityRole="button"
			accessibilityLabel={`${label}: ${value ? prettyDate(value) : placeholder}`}>
			<RNText style={styles.dateLabel}>{label}</RNText>
			<View style={styles.dateValueRow}>
				<MaterialIcons name="event" size={16} color={value ? PRIMARY : "#9CA3AF"} />
				<RNText style={[styles.dateValue, !value && styles.datePlaceholder]} numberOfLines={1}>
					{value ? prettyDate(value) : placeholder}
				</RNText>
			</View>
			{which === "to" && !!value && (
				<TouchableOpacity
					style={styles.dateClear}
					onPress={() => setToDate("")}
					hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
					accessibilityLabel="Clear end date">
					<MaterialIcons name="close" size={14} color="#6B7280" />
				</TouchableOpacity>
			)}
		</TouchableOpacity>
	);

	const renderForm = () => {
		const days = (() => {
			const f = parseDate(fromDate);
			const t = parseDate(toDate);
			return f && t ? differenceInCalendarDays(t, f) + 1 : 0;
		})();
		return (
			<View style={styles.formCard}>
				<View style={styles.formHeader}>
					<RNText style={styles.formTitle}>{formIndex === -1 ? "New schedule" : "Edit schedule"}</RNText>
					<TouchableOpacity onPress={closeForm} style={styles.closeButton} accessibilityLabel="Close">
						<MaterialIcons name="close" size={18} color="#374151" />
					</TouchableOpacity>
				</View>
				<RNText style={styles.formSubtitle}>The period these timetables run for.</RNText>

				<View style={styles.dateRow}>
					{renderDateField("from", "STARTS", fromDate, "Choose date")}
					<MaterialIcons name="arrow-forward" size={18} color="#9CA3AF" style={{ marginHorizontal: 6 }} />
					{renderDateField("to", "ENDS", toDate, "No end date")}
				</View>
				{days > 0 && <RNText style={styles.daysText}>{plural(days, "day")}</RNText>}
				{!toDate && !!fromDate && <RNText style={styles.daysText}>Runs until you set an end date</RNText>}
				{!!error && <RNText style={styles.errorText}>{error}</RNText>}

				<TouchableOpacity
					style={[styles.primaryButton, saving && { opacity: 0.7 }]}
					onPress={onSave}
					disabled={saving}
					activeOpacity={0.85}
					accessibilityRole="button">
					{saving ? <ActivityIndicator color="#FFFFFF" /> : (
						<>
							<MaterialIcons name={formIndex === -1 ? "add" : "check"} size={20} color="#FFFFFF" />
							<RNText style={styles.primaryButtonText}>{formIndex === -1 ? "Add Schedule" : "Save Changes"}</RNText>
						</>
					)}
				</TouchableOpacity>
			</View>
		);
	};

	const renderSchedule = (s: any, index: number) => {
		const status = getStatus(s.fromDate, s.toDate);
		const timetables: any[] = s.timetables?.slice() || [];
		const turns = timetables.reduce((n, t) => n + (t.turns?.length || 0), 0);
		const types = Array.from(new Set(timetables.map(t => t.type).filter(Boolean)));
		const editing = formIndex === index;

		return (
			<TouchableOpacity
				key={index}
				style={[styles.card, editing && styles.cardEditing]}
				onPress={() => onSchedulePress(index)}
				onLongPress={() => onMorePress(index)}
				delayLongPress={300}
				activeOpacity={0.85}
				accessibilityRole="button"
				accessibilityLabel={`Schedule ${index + 1}, open timetables`}>
				<View style={styles.cardTop}>
					<View style={styles.cardIndex}>
						<RNText style={styles.cardIndexText}>{index + 1}</RNText>
					</View>
					<View style={[styles.statusPill, { backgroundColor: status.bg }]}>
						<MaterialIcons name={status.icon} size={12} color={status.fg} />
						<RNText style={[styles.statusText, { color: status.fg }]}>{status.label}</RNText>
					</View>
					<TouchableOpacity
						style={styles.moreButton}
						onPress={() => onMorePress(index)}
						hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
						accessibilityLabel={`Actions for schedule ${index + 1}`}>
						<MaterialIcons name="more-vert" size={20} color="#6B7280" />
					</TouchableOpacity>
				</View>

				<View style={styles.rangeRow}>
					<View style={{ flex: 1 }}>
						<RNText style={styles.rangeLabel}>FROM</RNText>
						<RNText style={[styles.rangeValue, !s.fromDate && styles.rangeEmpty]}>{prettyDate(s.fromDate) || "Not set"}</RNText>
					</View>
					<MaterialIcons name="arrow-forward" size={18} color="#C7D2FE" />
					<View style={{ flex: 1, alignItems: "flex-end" }}>
						<RNText style={styles.rangeLabel}>TO</RNText>
						<RNText style={[styles.rangeValue, !s.toDate && styles.rangeEmpty]}>{prettyDate(s.toDate) || "Ongoing"}</RNText>
					</View>
				</View>

				<View style={styles.cardFooter}>
					<View style={styles.metaChip}>
						<MaterialIcons name="view-agenda" size={13} color={PRIMARY} />
						<RNText style={styles.metaChipText}>{plural(timetables.length, "timetable")}</RNText>
					</View>
					<View style={styles.metaChip}>
						<MaterialIcons name="departure-board" size={13} color={PRIMARY} />
						<RNText style={styles.metaChipText}>{plural(turns, "turn")}</RNText>
					</View>
					{types.slice(0, 2).map(t => (
						<View key={t} style={[styles.metaChip, styles.typeChip]}>
							<RNText style={styles.typeChipText} numberOfLines={1}>{t}</RNText>
						</View>
					))}
					<MaterialIcons name="chevron-right" size={22} color="#9CA3AF" style={{ marginLeft: "auto" }} />
				</View>
			</TouchableOpacity>
		);
	};

	const pickerValue = parseDate(picker === "to" ? (toDate || fromDate) : fromDate) || new Date();
	const selected = selectedIndex >= 0 ? schedules[selectedIndex] : null;

	return (
		<View style={styles.screen}>
			<ScrollView style={styles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
				<View style={styles.banner}>
					<View style={[styles.bannerIcon, { backgroundColor: isReturn ? "#CFFAFE" : "#D1FAE5" }]}>
						<MaterialIcons name={isReturn ? "arrow-back" : "arrow-forward"} size={20} color={isReturn ? "#0E7490" : "#047857"} />
					</View>
					<View style={{ flex: 1 }}>
						<RNText style={styles.bannerTitle} numberOfLines={1}>
							{appStore.routeBus.routeNo ? `${appStore.routeBus.routeNo} · ` : ""}{appStore.routeBus.title || (isReturn ? "Return journey" : "Journey")}
						</RNText>
						<RNText style={styles.bannerSubtitle}>
							{isReturn ? "Return journey" : "Journey"} · {plural(schedules.length, "schedule")}
						</RNText>
					</View>
					{formIndex === null && (
						<TouchableOpacity style={styles.bannerAdd} onPress={openAdd} activeOpacity={0.85} accessibilityRole="button">
							<MaterialIcons name="add" size={18} color="#FFFFFF" />
							<RNText style={styles.bannerAddText}>Add</RNText>
						</TouchableOpacity>
					)}
				</View>

				{formIndex !== null && renderForm()}

				{schedules.map(renderSchedule)}

				{schedules.length === 0 && formIndex === null && (
					<View style={styles.emptyState}>
						<View style={styles.emptyIcon}>
							<MaterialIcons name="date-range" size={40} color={PRIMARY} />
						</View>
						<RNText style={styles.emptyTitle}>No schedules yet</RNText>
						<RNText style={styles.emptySubtitle}>
							A schedule is a date range, for example a season. Add one, then add its timetables.
						</RNText>
						<TouchableOpacity style={[styles.primaryButton, { paddingHorizontal: 22 }]} onPress={openAdd} activeOpacity={0.85}>
							<MaterialIcons name="add" size={20} color="#FFFFFF" />
							<RNText style={styles.primaryButtonText}>Add Schedule</RNText>
						</TouchableOpacity>
					</View>
				)}

				{schedules.length > 0 && (
					<RNText style={styles.hint}>Tap a schedule to manage its timetables. Changes save straight away.</RNText>
				)}
			</ScrollView>

			<DateTimePickerModal
				isVisible={picker !== null}
				date={pickerValue}
				minimumDate={picker === "to" ? parseDate(fromDate) || undefined : undefined}
				mode="date"
				display="inline"
				onConfirm={onPickerConfirm}
				onCancel={() => setPicker(null)} />

			<RBSheet
				ref={refActions}
				draggable
				height={confirmDelete ? 300 : 260}
				onClose={() => setConfirmDelete(false)}
				customStyles={{ container: styles.sheet, draggableIcon: styles.sheetHandle }}>
				{selected && (
					<View style={styles.sheetBody}>
						{confirmDelete ? (
							<View style={{ alignItems: "center" }}>
								<View style={styles.dangerIcon}>
									<MaterialIcons name="warning-amber" size={28} color="#DC2626" />
								</View>
								<RNText style={styles.sheetTitle}>Delete schedule {selectedIndex + 1}?</RNText>
								<RNText style={styles.confirmText}>
									{(selected.timetables?.length || 0) > 0
										? `Its ${plural(selected.timetables.length, "timetable")} and their turns will be deleted too.`
										: "This schedule has no timetables yet."}
								</RNText>
								<View style={styles.buttonRow}>
									<TouchableOpacity style={[styles.secondaryButton, { flex: 1 }]} onPress={() => setConfirmDelete(false)}>
										<RNText style={styles.secondaryButtonText}>Cancel</RNText>
									</TouchableOpacity>
									<TouchableOpacity style={[styles.dangerButton, { flex: 1, marginLeft: 10 }, saving && { opacity: 0.7 }]} onPress={onDelete} disabled={saving}>
										{saving ? <ActivityIndicator color="#FFFFFF" /> : <RNText style={styles.dangerButtonText}>Delete</RNText>}
									</TouchableOpacity>
								</View>
							</View>
						) : (
							<>
								<RNText style={styles.sheetTitle}>Schedule {selectedIndex + 1}</RNText>
								<RNText style={styles.sheetSubtitle}>
									{prettyDate(selected.fromDate) || "No start"}  →  {prettyDate(selected.toDate) || "Ongoing"}
								</RNText>
								<TouchableOpacity style={styles.actionRow} onPress={() => { refActions.current?.close(); onSchedulePress(selectedIndex); }}>
									<View style={[styles.actionIcon, { backgroundColor: "#EEF2FF" }]}>
										<MaterialIcons name="view-agenda" size={18} color={PRIMARY} />
									</View>
									<RNText style={styles.actionText}>Open timetables</RNText>
									<MaterialIcons name="chevron-right" size={22} color="#9CA3AF" />
								</TouchableOpacity>
								<TouchableOpacity style={styles.actionRow} onPress={() => { refActions.current?.close(); openEdit(selectedIndex); }}>
									<View style={[styles.actionIcon, { backgroundColor: "#FEF3C7" }]}>
										<MaterialIcons name="edit-calendar" size={18} color="#B45309" />
									</View>
									<RNText style={styles.actionText}>Change dates</RNText>
									<MaterialIcons name="chevron-right" size={22} color="#9CA3AF" />
								</TouchableOpacity>
								<TouchableOpacity style={styles.actionRow} onPress={() => setConfirmDelete(true)}>
									<View style={[styles.actionIcon, { backgroundColor: "#FEE2E2" }]}>
										<MaterialIcons name="delete-outline" size={18} color="#DC2626" />
									</View>
									<RNText style={[styles.actionText, { color: "#DC2626" }]}>Delete schedule</RNText>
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
	bannerTitle: { fontSize: 16, fontWeight: "800", color: "#1E1B4B" },
	bannerSubtitle: { fontSize: 13, color: "#6B7280", marginTop: 1 },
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
	formSubtitle: { fontSize: 13, color: "#6B7280", marginTop: 2 },
	closeButton: { width: 32, height: 32, borderRadius: 16, backgroundColor: "#F3F4F6", alignItems: "center", justifyContent: "center" },
	dateRow: { flexDirection: "row", alignItems: "center", marginTop: 14 },
	dateField: {
		flex: 1, borderWidth: 1, borderColor: "#E5E7EB", backgroundColor: "#F9FAFB",
		borderRadius: 12, paddingVertical: 10, paddingHorizontal: 12,
	},
	dateFieldActive: { borderColor: PRIMARY, backgroundColor: "#FFFFFF" },
	dateLabel: { fontSize: 10, fontWeight: "800", color: "#9CA3AF", letterSpacing: 1 },
	dateValueRow: { flexDirection: "row", alignItems: "center", marginTop: 4 },
	dateValue: { flex: 1, marginLeft: 6, fontSize: 15, fontWeight: "700", color: "#111827" },
	datePlaceholder: { color: "#9CA3AF", fontWeight: "500" },
	dateClear: {
		position: "absolute", top: 6, right: 6, width: 20, height: 20, borderRadius: 10,
		backgroundColor: "#F3F4F6", alignItems: "center", justifyContent: "center",
	},
	daysText: { fontSize: 12, color: "#6B7280", marginTop: 8 },
	errorText: { color: "#DC2626", fontSize: 12, marginTop: 8 },

	// Schedule card
	card: { backgroundColor: "#FFFFFF", borderRadius: 18, padding: 14, marginTop: 12, ...shadow },
	cardEditing: { borderWidth: 1.5, borderColor: PRIMARY },
	cardTop: { flexDirection: "row", alignItems: "center" },
	cardIndex: {
		width: 26, height: 26, borderRadius: 8, backgroundColor: "#1E1B4B",
		alignItems: "center", justifyContent: "center", marginRight: 8,
	},
	cardIndexText: { color: "#FDE047", fontSize: 13, fontWeight: "900" },
	statusPill: { flexDirection: "row", alignItems: "center", borderRadius: 999, paddingVertical: 3, paddingHorizontal: 8 },
	statusText: { fontSize: 11, fontWeight: "800", marginLeft: 3 },
	moreButton: { marginLeft: "auto", padding: 2 },
	rangeRow: { flexDirection: "row", alignItems: "center", marginTop: 12 },
	rangeLabel: { fontSize: 10, fontWeight: "800", color: "#9CA3AF", letterSpacing: 1 },
	rangeValue: { fontSize: 16, fontWeight: "800", color: "#111827", marginTop: 2 },
	rangeEmpty: { color: "#9CA3AF", fontWeight: "600" },
	cardFooter: {
		flexDirection: "row", alignItems: "center", flexWrap: "wrap", marginTop: 12,
		paddingTop: 10, borderTopWidth: 1, borderTopColor: "#F3F4F6",
	},
	metaChip: {
		flexDirection: "row", alignItems: "center", backgroundColor: "#EEF2FF",
		borderRadius: 999, paddingVertical: 4, paddingHorizontal: 8, marginRight: 6, marginVertical: 2,
	},
	metaChipText: { color: PRIMARY, fontSize: 12, fontWeight: "700", marginLeft: 4 },
	typeChip: { backgroundColor: "#F3F4F6", maxWidth: 120 },
	typeChipText: { color: "#4B5563", fontSize: 12, fontWeight: "700" },

	// Empty
	emptyState: { alignItems: "center", paddingVertical: 50, paddingHorizontal: 30 },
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
	hint: { textAlign: "center", color: "#9CA3AF", fontSize: 12, marginTop: 16 },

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

export default observer(RouteBusJourneySchedulesEdit);
