import React, { useEffect, useState } from "react";
import { StyleSheet, View, ScrollView, Text, TouchableOpacity, ActivityIndicator, Alert } from "react-native";
import { useRoute } from "@react-navigation/native";
import { observer } from "mobx-react";
import { useStore } from "mobx-store-provider";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { TimerPickerModal } from "react-native-timer-picker";
import { LinearGradient } from "expo-linear-gradient";
import axios, { AxiosRequestConfig, RawAxiosRequestHeaders } from "axios";
import AppStore from "../../../store/AppStore";
import { BASE_URL } from "../../../config";

const PRIMARY = "#4F46E5";
const client = axios.create({ baseURL: BASE_URL });

// Stop times are offsets from the first stop: "1h 20mins", "20mins" or "1 Hours 20 Mins".
const parseDuration = (value?: string): number => {
	const v = value || "";
	const h = v.match(/(\d+)\s*h/i);
	const m = v.match(/(\d+)\s*m/i);
	return (h ? Number(h[1]) : 0) * 60 + (m ? Number(m[1]) : 0);
};
const formatOffset = (mins: number): string => {
	if (mins <= 0) return "Start";
	const h = Math.floor(mins / 60);
	const m = mins % 60;
	return h > 0 ? `+${h}h${m > 0 ? ` ${m}m` : ""}` : `+${m}m`;
};
// Keeps the format this screen has always saved.
const toDurationString = (hours: number, minutes: number): string =>
	hours > 0 ? `${hours}h ${minutes}mins` : `${minutes}mins`;

const BusStoppingEditEdit = ({ navigation }): React.ReactElement => {

	const route = useRoute<any>();
	const appStore = useStore(AppStore);
	const routeBus = appStore.routeBus;

	const journeyType = route.params?.journeyType === "RouteBusReturnJourney" ? "RouteBusReturnJourney" : "RouteBusJourney";
	const isReturn = journeyType === "RouteBusReturnJourney";
	const journey = isReturn ? routeBus.returnJourney : routeBus.journey;
	const stops: any[] = journey?.stoppings?.slice() || [];
	const index = Number(route.params?.index) || 0;
	const original = stops[index];
	const prevStop = index > 0 ? stops[index - 1] : null;
	const nextStop = index + 1 < stops.length ? stops[index + 1] : null;

	const [place, setPlace] = useState<string>(route.params?.place || original?.place || "");
	const [latitude, setLatitude] = useState<number>(Number(route.params?.latitude ?? original?.latitude ?? 0));
	const [longitude, setLongitude] = useState<number>(Number(route.params?.longitude ?? original?.longitude ?? 0));
	const [duration, setDuration] = useState<string>(route.params?.duration ?? original?.duration ?? "");
	const [pickerVisible, setPickerVisible] = useState(false);
	const [busy, setBusy] = useState<"" | "save" | "delete">("");
	const [locationError, setLocationError] = useState("");

	// LocationAdd navigates back here with the picked place; apply it every time it does.
	useEffect(() => {
		if (route.params?.id === "routebus-stopping-edit-edit" && route.params?.place) {
			setPlace(route.params.place);
			setLatitude(Number(route.params.latitude));
			setLongitude(Number(route.params.longitude));
			setLocationError("");
		}
	}, [route.params?.place, route.params?.latitude, route.params?.longitude]);

	const color = isReturn ? "#0E7490" : "#047857";
	const tint = isReturn ? "#CFFAFE" : "#D1FAE5";

	const mins = parseDuration(duration);
	const hasTime = !!duration;
	const prevMins = prevStop ? parseDuration(prevStop.duration) : null;
	const nextMins = nextStop && nextStop.duration ? parseDuration(nextStop.duration) : null;
	let timeWarning = "";
	if (hasTime && prevMins != null && mins < prevMins) timeWarning = `Earlier than ${prevStop.place} (${formatOffset(prevMins)})`;
	else if (hasTime && nextMins != null && nextMins > 0 && mins > nextMins) timeWarning = `Later than ${nextStop.place} (${formatOffset(nextMins)})`;

	const changed = !original
		|| place !== (original.place || "")
		|| latitude !== Number(original.latitude)
		|| longitude !== Number(original.longitude)
		|| duration !== (original.duration || "");

	const config = (): AxiosRequestConfig => ({
		headers: { Accept: "application/json", token: appStore.user.accessToken } as RawAxiosRequestHeaders,
	});
	const basePath = `/routebuses/${routeBus.objectId}/${isReturn ? "returnJourney" : "journey"}/stoppings/${index}`;
	const backToList = () => navigation.navigate("RouteBusJourneyStoppingsListEdit", { journeyType });

	const onPickLocation = () => {
		navigation.navigate("LocationAdd", {
			id: "routebus-stopping-edit-edit",
			journeyType,
			latitude,
			longitude,
			placeName: place,
			oldLatitude: route.params?.oldLatitude,
			oldLongitude: route.params?.oldLongitude,
			returnroute: "RouteBusStoppingEditEditScreen",
			parentReturnRoute: route.params?.returnRoute,
			duration,
			index,
		});
	};

	const onSave = async () => {
		if (!place) {
			setLocationError("Choose a location for this stop");
			return;
		}
		setBusy("save");
		try {
			const response = await client.put(`${basePath}/update`, { place, latitude, longitude, duration }, config());
			if (response.data?.success === "false") throw new Error(response.data?.message || "The server refused the change");
			journey.updateStoppingAtIndex(index, place, latitude, longitude, duration);
			backToList();
		} catch (err: any) {
			Alert.alert("Couldn't save stop", err?.message || "Please check your connection and try again.");
		} finally {
			setBusy("");
		}
	};

	const doDelete = async () => {
		setBusy("delete");
		try {
			const response = await client.put(`${basePath}/delete`, {}, config());
			if (response.data?.success === "false") throw new Error(response.data?.message || "The server refused the change");
			journey.deleteStoppingAtIndex(index);
			backToList();
		} catch (err: any) {
			Alert.alert("Couldn't delete stop", err?.message || "Please check your connection and try again.");
		} finally {
			setBusy("");
		}
	};

	const onDelete = () =>
		Alert.alert("Delete stop?", `${original?.place || place} will be removed from this ${isReturn ? "return journey" : "journey"}.`, [
			{ text: "Cancel", style: "cancel" },
			{ text: "Delete", style: "destructive", onPress: doDelete },
		]);

	const onAddAfter = () =>
		navigation.navigate("RouteBusStoppingAddEditScreen", { index: index + 1, journeyType });

	const first = stops[0]?.place;
	const last = stops[stops.length - 1]?.place;

	return (
		<View style={styles.container}>
			<ScrollView contentContainerStyle={[styles.content, { paddingBottom: 170 }]} keyboardShouldPersistTaps="handled">

				{/* Context */}
				<View style={styles.headerCard}>
					<View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
						<View style={[styles.journeyBadge, { backgroundColor: tint }]}>
							<MaterialIcons name={isReturn ? "u-turn-left" : "arrow-forward"} size={14} color={color} />
							<Text style={[styles.journeyBadgeText, { color }]}>{isReturn ? "RETURN JOURNEY" : "JOURNEY"}</Text>
						</View>
						{changed ? (
							<View style={[styles.journeyBadge, { backgroundColor: "#FEF3C7" }]}>
								<Text style={[styles.journeyBadgeText, { color: "#B45309" }]}>UNSAVED</Text>
							</View>
						) : null}
					</View>
					<Text style={styles.headerTitle} numberOfLines={1}>{original?.place || place || "Stop"}</Text>
					<Text style={styles.headerSub} numberOfLines={1}>
						Stop #{index + 1} of {stops.length}
						{first && last && stops.length > 1 ? ` · ${first} → ${last}` : ""}
					</Text>
				</View>

				{/* Position preview */}
				<Text style={styles.sectionTitle}>POSITION</Text>
				<View style={styles.card}>
					{prevStop ? (
						<View style={styles.tlRow}>
							<View style={styles.tlRail}>
								<View style={[styles.tlDot, { borderColor: "#C7D2FE" }]} />
								<View style={styles.tlLine} />
							</View>
							<Text style={styles.tlMuted} numberOfLines={1}>{prevStop.place}</Text>
							<Text style={styles.tlTime}>{prevStop.duration ? formatOffset(parseDuration(prevStop.duration)) : "—"}</Text>
						</View>
					) : null}
					<View style={styles.tlRow}>
						<View style={styles.tlRail}>
							{prevStop ? <View style={styles.tlLineTop} /> : null}
							<View style={[styles.tlDotNew, { backgroundColor: color }]}>
								<MaterialIcons name="edit" size={11} color="#fff" />
							</View>
							{nextStop ? <View style={styles.tlLine} /> : null}
						</View>
						<Text style={styles.tlNew} numberOfLines={1}>{place || "—"}</Text>
						<Text style={[styles.tlTime, { color }]}>{hasTime ? formatOffset(mins) : ""}</Text>
					</View>
					{nextStop ? (
						<View style={styles.tlRow}>
							<View style={styles.tlRail}>
								<View style={styles.tlLineTop} />
								<View style={[styles.tlDot, { borderColor: "#C7D2FE" }]} />
							</View>
							<Text style={styles.tlMuted} numberOfLines={1}>{nextStop.place}</Text>
							<Text style={styles.tlTime}>{nextStop.duration ? formatOffset(parseDuration(nextStop.duration)) : "—"}</Text>
						</View>
					) : null}
				</View>

				{/* Details */}
				<Text style={styles.sectionTitle}>STOP DETAILS</Text>
				<View style={styles.card}>
					<TouchableOpacity style={styles.row} activeOpacity={0.7} onPress={onPickLocation}>
						<View style={[styles.iconTile, { backgroundColor: "#EEF2FF" }]}>
							<MaterialIcons name="place" size={20} color={PRIMARY} />
						</View>
						<View style={styles.rowBody}>
							<Text style={styles.rowLabel}>Location</Text>
							<Text style={[styles.rowValue, !place && styles.placeholder]} numberOfLines={2}>{place || "Choose on map"}</Text>
							{place ? <Text style={styles.rowHint}>{latitude.toFixed(5)}, {longitude.toFixed(5)}</Text> : null}
						</View>
						<MaterialIcons name="chevron-right" size={22} color="#9CA3AF" />
					</TouchableOpacity>
					{locationError ? (
						<View style={styles.errorRow}>
							<MaterialIcons name="error-outline" size={14} color="#DC2626" />
							<Text style={styles.errorText}>{locationError}</Text>
						</View>
					) : null}

					<View style={styles.divider} />

					<TouchableOpacity style={styles.row} activeOpacity={0.7} onPress={() => setPickerVisible(true)}>
						<View style={[styles.iconTile, { backgroundColor: "#FEF3C7" }]}>
							<MaterialIcons name="schedule" size={20} color="#B45309" />
						</View>
						<View style={styles.rowBody}>
							<Text style={styles.rowLabel}>Time from first stop</Text>
							<Text style={[styles.rowValue, !hasTime && styles.placeholder]}>
								{hasTime ? (mins > 0 ? formatOffset(mins).replace("+", "") : "0m (start)") : "Not set"}
							</Text>
						</View>
						<MaterialIcons name="chevron-right" size={22} color="#9CA3AF" />
					</TouchableOpacity>
					{timeWarning ? (
						<View style={styles.warnRow}>
							<MaterialIcons name="warning-amber" size={14} color="#B45309" />
							<Text style={styles.warnText}>{timeWarning}</Text>
						</View>
					) : null}
				</View>

				{/* More actions */}
				<Text style={styles.sectionTitle}>MORE</Text>
				<View style={styles.card}>
					<TouchableOpacity style={styles.row} activeOpacity={0.7} onPress={onAddAfter} disabled={!!busy}>
						<View style={[styles.iconTile, { backgroundColor: tint }]}>
							<MaterialIcons name="add-location-alt" size={20} color={color} />
						</View>
						<View style={styles.rowBody}>
							<Text style={styles.rowValue}>Add a stop after this one</Text>
							<Text style={styles.rowHint}>{nextStop ? `Goes before ${nextStop.place}` : "Adds to the end of the journey"}</Text>
						</View>
						<MaterialIcons name="chevron-right" size={22} color="#9CA3AF" />
					</TouchableOpacity>
					<View style={styles.divider} />
					<TouchableOpacity style={styles.row} activeOpacity={0.7} onPress={onDelete} disabled={!!busy}>
						<View style={[styles.iconTile, { backgroundColor: "#FEE2E2" }]}>
							{busy === "delete" ? <ActivityIndicator size="small" color="#DC2626" /> : <MaterialIcons name="delete-outline" size={20} color="#DC2626" />}
						</View>
						<View style={styles.rowBody}>
							<Text style={[styles.rowValue, { color: "#DC2626" }]}>{busy === "delete" ? "Deleting…" : "Delete stop"}</Text>
						</View>
					</TouchableOpacity>
				</View>
			</ScrollView>

			{/* Sticky action */}
			<View style={styles.footer}>
				<TouchableOpacity
					style={[styles.primaryBtn, (!!busy || !changed) && { opacity: 0.5 }]}
					activeOpacity={0.85}
					disabled={!!busy || !changed}
					onPress={onSave}>
					{busy === "save" ? <ActivityIndicator color="#fff" /> : <MaterialIcons name="check" size={20} color="#fff" />}
					<Text style={styles.primaryBtnText}>{busy === "save" ? "Saving…" : changed ? "Save Changes" : "No changes"}</Text>
				</TouchableOpacity>
			</View>

			<TimerPickerModal
				visible={pickerVisible}
				setIsVisible={setPickerVisible}
				hideDays
				hideSeconds
				LinearGradient={LinearGradient}
				hourLimit={{ max: 47, min: 0 }}
				hourLabel="h"
				minuteLabel="mins"
				padWithNItems={1}
				initialValue={{ hours: Math.floor(mins / 60), minutes: mins % 60 }}
				modalTitle="Time from first stop"
				onConfirm={(picked) => {
					setPickerVisible(false);
					setDuration(toDurationString(picked.hours || 0, picked.minutes || 0));
				}}
				onCancel={() => setPickerVisible(false)}
				styles={{
					confirmButton: { backgroundColor: PRIMARY, borderColor: PRIMARY, color: "#fff", borderRadius: 12 },
					cancelButton: { borderColor: "#D1D5DB", color: "#374151", borderRadius: 12 },
					modalTitle: { fontSize: 16, fontWeight: "700", color: "#1E1B4B" },
					pickerLabel: { fontSize: 16, fontWeight: "600", color: "#6B7280" },
					pickerItem: { fontSize: 24, color: "#C7D2FE" },
					selectedPickerItem: { fontSize: 28, fontWeight: "bold", color: "#1E1B4B" },
				} as any}
			/>
		</View>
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
	container: { flex: 1, backgroundColor: "#F5F7FF" },
	content: { padding: 16, paddingBottom: 120 },

	headerCard: { backgroundColor: "#fff", borderRadius: 22, padding: 18, ...shadow },
	journeyBadge: { flexDirection: "row", alignItems: "center", alignSelf: "flex-start", gap: 4, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
	journeyBadgeText: { fontSize: 11, fontWeight: "800", letterSpacing: 0.8 },
	headerTitle: { marginTop: 10, fontSize: 19, fontWeight: "800", color: "#1E1B4B" },
	headerSub: { marginTop: 4, fontSize: 13, color: "#6B7280" },

	sectionTitle: { marginTop: 22, marginBottom: 8, marginLeft: 4, fontSize: 12, fontWeight: "700", color: "#6B7280", letterSpacing: 0.8 },
	card: { backgroundColor: "#fff", borderRadius: 18, paddingHorizontal: 14, paddingVertical: 6, ...shadow },

	tlRow: { flexDirection: "row", alignItems: "center", minHeight: 44 },
	tlRail: { width: 28, alignSelf: "stretch", alignItems: "center", justifyContent: "center" },
	tlDot: { width: 12, height: 12, borderRadius: 6, borderWidth: 3, backgroundColor: "#fff" },
	tlDotNew: { width: 22, height: 22, borderRadius: 11, alignItems: "center", justifyContent: "center" },
	tlLine: { position: "absolute", top: "60%", bottom: 0, width: 2, backgroundColor: "#E0E7FF" },
	tlLineTop: { position: "absolute", top: 0, bottom: "60%", width: 2, backgroundColor: "#E0E7FF" },
	tlMuted: { flex: 1, marginLeft: 8, fontSize: 14, color: "#6B7280" },
	tlNew: { flex: 1, marginLeft: 8, fontSize: 15, fontWeight: "700", color: "#1E1B4B" },
	tlTime: { marginLeft: 8, fontSize: 12, fontWeight: "700", color: "#9CA3AF" },

	row: { flexDirection: "row", alignItems: "center", paddingVertical: 12 },
	iconTile: { width: 36, height: 36, borderRadius: 10, alignItems: "center", justifyContent: "center" },
	rowBody: { flex: 1, marginLeft: 12 },
	rowLabel: { fontSize: 12, color: "#6B7280", fontWeight: "600" },
	rowValue: { marginTop: 2, fontSize: 15, fontWeight: "700", color: "#1E1B4B" },
	rowHint: { marginTop: 2, fontSize: 11, color: "#9CA3AF" },
	placeholder: { color: "#9CA3AF", fontWeight: "500" },
	divider: { height: 1, backgroundColor: "#F1F5F9", marginLeft: 48 },
	errorRow: { flexDirection: "row", alignItems: "center", gap: 4, marginLeft: 48, marginBottom: 8 },
	errorText: { fontSize: 12, color: "#DC2626" },
	warnRow: { flexDirection: "row", alignItems: "center", gap: 4, marginLeft: 48, marginBottom: 10, alignSelf: "flex-start", backgroundColor: "#FEF3C7", paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
	warnText: { fontSize: 12, color: "#B45309", fontWeight: "600" },
	note: { marginTop: 10, marginHorizontal: 4, fontSize: 12, color: "#9CA3AF" },

	footer: { position: "absolute", left: 0, right: 0, bottom: 0, padding: 16, paddingBottom: 28, backgroundColor: "rgba(245,247,255,0.96)", borderTopWidth: 1, borderTopColor: "#E5E7EB" },
	primaryBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, backgroundColor: PRIMARY, borderRadius: 16, paddingVertical: 15 },
	primaryBtnText: { color: "#fff", fontSize: 16, fontWeight: "700" },
});

export default observer(BusStoppingEditEdit);
