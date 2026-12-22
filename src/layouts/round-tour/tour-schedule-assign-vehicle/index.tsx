import React, { useEffect, useState } from "react";
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert, ActivityIndicator, Modal } from "react-native";
import { useRoute, useNavigation } from "@react-navigation/native";
import axios from "axios";
import { observer } from "mobx-react";
import { useStore } from "mobx-store-provider";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { format } from "date-fns/format";

import AppStore from "../../../store/AppStore";
import { getComfortClassStyle, getScheduleStatus, scheduleStatusNow, CANCELLED_STATUS } from "../../../app/schedule-format";
import { BASE_URL } from "../../../config";

// A tour needs its vehicle assigned to reach these, and keeps one while in them (the server checks too).
export const NEEDS_VEHICLE = ["Tour Ready", "Tour Start", "Tour Completed"];

const PRIMARY = "#4F46E5";

const parseDate = (value: string): Date | null => {
	if (!value) return null;
	const [y, m, d] = value.split("-").map(Number);
	return y && m && d ? new Date(y, m - 1, d) : null;
};

const formatTime = (value: string): string => {
	if (!value) return "";
	const [h, min] = value.split(":").map(Number);
	const date = new Date();
	date.setHours(h, min, 0, 0);
	return format(date, "h:mm a");
};

/** For admins: assigns one schedule's vehicle from the tour's preferred vehicles for its comfort class. */
const TourScheduleAssignVehicle = (): React.ReactElement => {
	const appStore = useStore(AppStore);
	const route = useRoute<any>();
	const navigation = useNavigation<any>();
	const schedule: any = appStore.tourSchedules.tourSchedules.find((s: any) => s.id === route.params?.id);

	// The tour's preferred vehicles. From the open tour when it is this one, else asked for.
	const tourId: string = schedule?.tourId || "";
	const tourInStore = !!tourId && appStore.tour.id === tourId;
	const [fetchedPreferred, setFetchedPreferred] = useState<{ tourId: string; list: any[] } | null>(null);
	const [preferredError, setPreferredError] = useState(false);
	const loadPreferred = async (isActive: () => boolean = () => true) => {
		setPreferredError(false);
		try {
			const { data } = await axios.get(`${BASE_URL}/tours/${tourId}`, { headers: { Accept: "application/json", token: appStore.user.accessToken }, timeout: 20000 });
			if (!data?.id) throw new Error(data?.message || "Tour not found");
			if (isActive()) setFetchedPreferred({ tourId, list: Array.isArray(data.preferredVehicles) ? data.preferredVehicles : [] });
		} catch (err) {
			console.log(err);
			if (isActive()) setPreferredError(true);
		}
	};
	useEffect(() => {
		if (!tourId || tourInStore) return;
		let active = true;
		loadPreferred(() => active);
		return () => { active = false; };
	}, [tourId, tourInStore]);

	const [assigning, setAssigning] = useState("");   // the key of the vehicle being assigned, "remove" while taking it away
	// "Any vehicle" of a service: its vehicles to choose from.
	const [anyService, setAnyService] = useState<{ id: string; name: string } | null>(null);
	const [anyVehicles, setAnyVehicles] = useState<any[] | null>(null);
	const [anyError, setAnyError] = useState(false);

	const saveAssigned = async (key: string, transportServiceId: string, vehicleId: string): Promise<boolean> => {
		setAssigning(key);
		try {
			const { data } = await axios.put(`${BASE_URL}/tourSchedules/${schedule.id}/assignedVehicle`, { transportServiceId, vehicleId }, {
				headers: { Accept: "application/json", token: appStore.user.accessToken }, timeout: 20000,
			});
			if (data?.success !== "true") throw new Error(data?.message || "The server refused the change");
			appStore.tourSchedules.updateTourScheduleFields(schedule.id, { assignedVehicle: data.assignedVehicle || null });
			setAnyService(null);
			return true;
		} catch (err: any) {
			console.log(err);
			Alert.alert("Not saved", err?.response?.data?.message || err?.message || "Please check your connection and try again.");
			return false;
		} finally {
			setAssigning("");
		}
	};

	const onAssignPress = (transportServiceId: string, vehicleId: string, label: string) => {
		const current = schedule.assignedVehicle;
		if (current?.transportServiceId === transportServiceId && current?.vehicleId === vehicleId) return;
		const assign = () => saveAssigned(`${transportServiceId}_${vehicleId}`, transportServiceId, vehicleId);
		if (!current) { assign(); return; }
		Alert.alert("Change the vehicle?", `${label} will be assigned in place of ${current.vehicleTitle || current.regNumber || "the current vehicle"}.`, [
			{ text: "Keep current", style: "cancel" },
			{ text: "Change", onPress: assign },
		]);
	};

	const onRemoveAssignedPress = () => Alert.alert("Remove the assigned vehicle?", "The schedule will have no vehicle until one is assigned again.", [
		{ text: "Keep", style: "cancel" },
		{ text: "Remove", style: "destructive", onPress: () => saveAssigned("remove", "", "") },
	]);

	const loadAnyVehicles = async (service: { id: string; name: string }) => {
		setAnyVehicles(null);
		setAnyError(false);
		try {
			const { data } = await axios.get(`${BASE_URL}/transportServices/${service.id}/vehicles`, {
				headers: { Accept: "application/json", token: appStore.user.accessToken }, timeout: 20000,
			});
			if (!data || !Array.isArray(data.vehicles || [])) throw new Error("Unexpected vehicles response");
			setAnyVehicles((data.vehicles || []).filter((v: any) => v.id));
		} catch (err) {
			console.log(err);
			setAnyError(true);
		}
	};
	const onChooseFromServicePress = (service: { id: string; name: string }) => {
		setAnyService(service);
		loadAnyVehicles(service);
	};

	if (!schedule) {
		return (
			<View style={styles.emptyState}>
				<MaterialIcons name="event-busy" size={40} color="#9CA3AF" />
				<Text style={styles.emptyTitle}>Schedule not found</Text>
				<Text style={styles.emptyText}>Go back and open it again.</Text>
			</View>
		);
	}

	const start = parseDate(schedule.startDate);
	const status = getScheduleStatus(scheduleStatusNow(schedule));
	const isCancelled = status.key === CANCELLED_STATUS.key;
	const isCompleted = status.key === "Tour Completed";
	const vehicleFixed = isCancelled || isCompleted;
	const comfortClass: string = schedule.comfortClass || "";
	const classStyle = comfortClass ? getComfortClassStyle(comfortClass) : null;
	const assigned = schedule.assignedVehicle;

	const allPreferred: any[] | null = tourInStore ? appStore.tour.preferredVehicles.slice()
		: fetchedPreferred?.tourId === tourId ? fetchedPreferred.list : null;
	const preferredVehicles = allPreferred ? allPreferred.filter((v: any) => v.comfortClass === comfortClass) : null;
	// By transport service, in order of preference; each keeps its number within the class.
	const preferredGroups: { id: string; name: string; entries: { rank: number; v: any }[] }[] = [];
	(preferredVehicles || []).forEach((v: any, i: number) => {
		let group = preferredGroups.find((g) => g.id === v.transportServiceId);
		if (!group) {
			group = { id: v.transportServiceId, name: v.transportServiceName || "Transport service", entries: [] };
			preferredGroups.push(group);
		}
		group.entries.push({ rank: i + 1, v });
	});

	return (
		<View style={styles.screen}>
		<ScrollView style={styles.screen} contentContainerStyle={styles.content}>

			{/* The schedule */}
			<View style={[styles.card, styles.summary]}>
				<View style={styles.dateTile}>
					<Text style={styles.dateMonth}>{start ? format(start, "MMM").toUpperCase() : "—"}</Text>
					<Text style={styles.dateDay}>{start ? format(start, "d") : "?"}</Text>
				</View>
				<View style={{ flex: 1 }}>
					<Text style={styles.summaryTitle} numberOfLines={1}>{start ? format(start, "EEEE, d MMMM yyyy") : "No date"}</Text>
					<Text style={styles.prefText} numberOfLines={1}>{[formatTime(schedule.startTime), `${Math.max(Number(schedule.noOfDays) || 1, 1)} ${Number(schedule.noOfDays) > 1 ? "days" : "day"}`].filter(Boolean).join(" · ")}</Text>
					<View style={styles.chips}>
						<View style={[styles.chip, { backgroundColor: status.bg, borderColor: status.border }]}>
							<MaterialIcons name={status.icon} size={12} color={status.fg} />
							<Text style={[styles.chipText, { color: status.fg }]}>{status.label}</Text>
						</View>
						{classStyle ? (
							<View style={[styles.chip, { backgroundColor: classStyle.bg, borderColor: classStyle.border }]}>
								<MaterialIcons name={classStyle.icon} size={12} color={classStyle.fg} />
								<Text style={[styles.chipText, { color: classStyle.fg }]}>{comfortClass}</Text>
							</View>
						) : null}
					</View>
				</View>
			</View>

			{/* Assigned vehicle */}
			<View style={styles.card}>
				<Text style={styles.sectionTitle}>Assigned Vehicle</Text>
				{assigned ? (
					<View style={styles.assignedRow}>
						<MaterialIcons name="directions-bus" size={20} color="#047857" />
						<View style={{ flex: 1, marginLeft: 10 }}>
							<Text style={styles.assignedTitle} numberOfLines={1}>{assigned.vehicleTitle || assigned.regNumber || "Assigned vehicle"}</Text>
							<Text style={styles.prefText} numberOfLines={1}>{[assigned.regNumber, assigned.vehicleType, assigned.transportServiceName].filter(Boolean).join(" · ")}</Text>
						</View>
						{vehicleFixed || NEEDS_VEHICLE.includes(status.key) ? null : assigning === "remove" ? <ActivityIndicator size="small" color="#DC2626" /> : (
							<TouchableOpacity hitSlop={8} disabled={!!assigning} onPress={onRemoveAssignedPress} accessibilityRole="button" accessibilityLabel="Remove the assigned vehicle">
								<Text style={styles.removeAssignedText}>Remove</Text>
							</TouchableOpacity>
						)}
					</View>
				) : (
					<Text style={styles.prefNote}>No vehicle assigned yet. Choose one below; the tour needs it before Tour Ready.</Text>
				)}
				{vehicleFixed ? (
					<Text style={[styles.prefNote, { marginTop: 10 }]}>The vehicle can't be changed once the tour is {isCancelled ? "cancelled" : "completed"}.</Text>
				) : assigned && NEEDS_VEHICLE.includes(status.key) ? (
					<Text style={[styles.prefNote, { marginTop: 10 }]}>At {status.label} the tour must keep a vehicle. You can change it, but not remove it.</Text>
				) : null}
			</View>

			{/* Preferred vehicles for the schedule's comfort class */}
			<View style={styles.card}>
				<View style={styles.prefHeader}>
					<Text style={[styles.sectionTitle, { flex: 1, marginBottom: 0 }]}>Preferred Vehicles{comfortClass ? ` · ${comfortClass}` : ""}</Text>
					{!!comfortClass && tourInStore && (
						<TouchableOpacity hitSlop={10} onPress={() => navigation.navigate("TourPreferredVehicles", { comfortClass })} accessibilityRole="button">
							<Text style={styles.prefLink}>Open</Text>
						</TouchableOpacity>
					)}
				</View>
				{!comfortClass ? (
					<Text style={styles.prefNote}>This schedule has no comfort class. Set one with Edit Schedule to see its preferred vehicles.</Text>
				) : preferredError ? (
					<TouchableOpacity style={styles.prefRetry} onPress={() => loadPreferred()} accessibilityRole="button">
						<MaterialIcons name="refresh" size={18} color="#DC2626" />
						<Text style={styles.prefRetryText}>Couldn't load the preferred vehicles. Tap to retry.</Text>
					</TouchableOpacity>
				) : !preferredVehicles ? (
					<ActivityIndicator color={PRIMARY} style={{ marginVertical: 8 }} />
				) : preferredGroups.length ? preferredGroups.map((group, g) => (
					<View key={group.id} style={g > 0 && { marginTop: 10 }}>
						<View style={styles.prefService}>
							<MaterialIcons name="business" size={16} color={PRIMARY} />
							<Text style={styles.prefServiceName} numberOfLines={1}>{group.name}</Text>
						</View>
						{group.entries.map(({ rank, v }) => {
							const label = v.vehicleId ? (v.vehicleTitle || v.regNumber || "Unnamed vehicle") : "Any vehicle";
							const isAssigned = !!v.vehicleId && assigned?.transportServiceId === v.transportServiceId && assigned?.vehicleId === v.vehicleId;
							const key = `${v.transportServiceId}_${v.vehicleId}`;
							return (
								<View key={`${rank}_${v.vehicleId}`} style={[styles.prefRow, styles.prefRowBorder]}>
									<View style={styles.prefRank}><Text style={styles.prefRankText}>{rank}</Text></View>
									<View style={{ flex: 1, marginLeft: 10 }}>
										<Text style={styles.prefTitle} numberOfLines={1}>{label}</Text>
										<Text style={styles.prefText} numberOfLines={1}>
											{v.vehicleId ? [v.regNumber, v.vehicleType].filter(Boolean).join(" · ") || " " : "Choose one of the service's vehicles"}
										</Text>
									</View>
									{isAssigned ? (
										<View style={styles.assignedBadge}>
											<MaterialIcons name="check" size={12} color="#047857" />
											<Text style={styles.assignedBadgeText}>Assigned</Text>
										</View>
									) : vehicleFixed ? null : assigning === key ? (
										<ActivityIndicator size="small" color={PRIMARY} />
									) : (
										<TouchableOpacity style={styles.assignBtn} disabled={!!assigning} activeOpacity={0.8}
											onPress={() => v.vehicleId ? onAssignPress(v.transportServiceId, v.vehicleId, label) : onChooseFromServicePress({ id: v.transportServiceId, name: group.name })}
											accessibilityRole="button" accessibilityLabel={v.vehicleId ? `Assign ${label}` : `Choose a vehicle of ${group.name}`}>
											<Text style={styles.assignBtnText}>{v.vehicleId ? "Assign" : "Choose"}</Text>
										</TouchableOpacity>
									)}
								</View>
							);
						})}
					</View>
				)) : (
					<Text style={styles.prefNote}>None for {comfortClass} yet. Add them on Edit Tour.</Text>
				)}
			</View>
		</ScrollView>

		<Modal visible={!!anyService} transparent animationType="fade" onRequestClose={() => setAnyService(null)}>
			<View style={styles.anyBackdrop}>
				<View style={styles.anyBox}>
					<View style={styles.prefHeader}>
						<Text style={[styles.sectionTitle, { flex: 1, marginBottom: 0 }]} numberOfLines={1}>{anyService?.name || "Transport service"}</Text>
						<TouchableOpacity hitSlop={10} onPress={() => setAnyService(null)} accessibilityRole="button" accessibilityLabel="Close">
							<MaterialIcons name="close" size={22} color="#6B7280" />
						</TouchableOpacity>
					</View>
					<ScrollView style={{ maxHeight: 360 }}>
						{(anyVehicles || []).map((vehicle: any) => {
							const label = vehicle.title || vehicle.regNumber || vehicle.regNo || "Unnamed vehicle";
							const key = `${anyService?.id}_${vehicle.id}`;
							const isAssigned = assigned?.transportServiceId === anyService?.id && assigned?.vehicleId === vehicle.id;
							return (
								<TouchableOpacity key={vehicle.id} style={[styles.prefRow, styles.prefRowBorder]} disabled={isAssigned || !!assigning} activeOpacity={0.7}
									onPress={() => anyService && onAssignPress(anyService.id, vehicle.id, label)} accessibilityRole="button">
									<MaterialIcons name="directions-bus" size={20} color={PRIMARY} />
									<View style={{ flex: 1, marginLeft: 10 }}>
										<Text style={styles.prefTitle} numberOfLines={1}>{label}</Text>
										<Text style={styles.prefText} numberOfLines={1}>{[vehicle.regNumber || vehicle.regNo, vehicle.vehicleType].filter(Boolean).join(" · ") || " "}</Text>
									</View>
									{isAssigned ? <Text style={styles.assignedBadgeText}>Assigned</Text>
										: assigning === key ? <ActivityIndicator size="small" color={PRIMARY} /> : <Text style={styles.assignBtnText}>Assign</Text>}
								</TouchableOpacity>
							);
						})}
						{!anyVehicles && !anyError ? <ActivityIndicator color={PRIMARY} style={{ marginVertical: 12 }} /> : null}
						{anyError ? (
							<TouchableOpacity style={styles.prefRetry} onPress={() => anyService && loadAnyVehicles(anyService)} accessibilityRole="button">
								<MaterialIcons name="refresh" size={18} color="#DC2626" />
								<Text style={styles.prefRetryText}>Couldn't load the vehicles. Tap to retry.</Text>
							</TouchableOpacity>
						) : anyVehicles && anyVehicles.length === 0 ? (
							<Text style={styles.prefNote}>This transport service has no vehicles yet.</Text>
						) : null}
					</ScrollView>
				</View>
			</View>
		</Modal>
		</View>
	);
};

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: "#F5F7FB" },
	content: { padding: 16, paddingBottom: 32 },
	card: {
		backgroundColor: "#FFFFFF", borderRadius: 16, padding: 16, marginBottom: 16, borderWidth: 1, borderColor: "#EEF0F5",
		shadowColor: "#1E1B4B", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 8, elevation: 2,
	},
	sectionTitle: { fontSize: 13, fontWeight: "700", color: "#374151", marginBottom: 10 },
	summary: { flexDirection: "row", alignItems: "center", gap: 12 },
	summaryTitle: { fontSize: 15, fontWeight: "800", color: "#1E1B4B" },
	dateTile: { width: 50, height: 54, borderRadius: 12, backgroundColor: "#EEF2FF", alignItems: "center", justifyContent: "center" },
	dateMonth: { fontSize: 11, fontWeight: "700", color: PRIMARY },
	dateDay: { fontSize: 19, fontWeight: "800", color: "#1E1B4B" },
	chips: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 6 },
	chip: { flexDirection: "row", alignItems: "center", gap: 4, borderWidth: 1, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
	chipText: { fontSize: 11, fontWeight: "700" },
	prefRow: { flexDirection: "row", alignItems: "center", paddingVertical: 8 },
	prefRowBorder: { borderTopWidth: 1, borderTopColor: "#F3F4F6" },
	prefRank: { width: 26, height: 26, borderRadius: 13, backgroundColor: "#EEF2FF", alignItems: "center", justifyContent: "center" },
	prefRankText: { fontSize: 12, fontWeight: "800", color: PRIMARY },
	prefTitle: { fontSize: 14, fontWeight: "700", color: "#1E1B4B" },
	prefText: { marginTop: 1, fontSize: 12, color: "#6B7280" },
	assignedRow: { flexDirection: "row", alignItems: "center", padding: 12, borderRadius: 12, backgroundColor: "#ECFDF5" },
	assignedTitle: { fontSize: 15, fontWeight: "800", color: "#065F46" },
	assignedBadge: { flexDirection: "row", alignItems: "center", gap: 2, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, backgroundColor: "#D1FAE5" },
	assignedBadgeText: { fontSize: 11, fontWeight: "800", color: "#047857" },
	assignBtn: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 10, backgroundColor: "#EEF2FF" },
	assignBtnText: { fontSize: 13, fontWeight: "700", color: PRIMARY },
	removeAssignedText: { fontSize: 13, fontWeight: "700", color: "#DC2626" },
	anyBackdrop: { flex: 1, backgroundColor: "rgba(17,24,39,0.45)", justifyContent: "center", padding: 24 },
	anyBox: { backgroundColor: "#FFFFFF", borderRadius: 18, padding: 18 },
	prefHeader: { flexDirection: "row", alignItems: "center", marginBottom: 10 },
	prefLink: { fontSize: 13, fontWeight: "700", color: PRIMARY },
	prefNote: { fontSize: 13, lineHeight: 19, color: "#6B7280" },
	prefService: { flexDirection: "row", alignItems: "center", gap: 6, paddingBottom: 6 },
	prefServiceName: { flex: 1, fontSize: 14, fontWeight: "800", color: "#1E1B4B" },
	prefRetry: { flexDirection: "row", alignItems: "center", gap: 8 },
	prefRetryText: { flex: 1, fontSize: 13, fontWeight: "600", color: "#DC2626" },
	emptyState: { flex: 1, alignItems: "center", justifyContent: "center", padding: 32, backgroundColor: "#F5F7FB" },
	emptyTitle: { marginTop: 12, fontSize: 16, fontWeight: "700", color: "#1E1B4B" },
	emptyText: { marginTop: 4, fontSize: 13, color: "#6B7280", textAlign: "center" },
});

export default observer(TourScheduleAssignVehicle);
