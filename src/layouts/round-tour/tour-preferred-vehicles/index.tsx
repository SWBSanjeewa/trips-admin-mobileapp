import React, { useState } from "react";
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useNavigation, useRoute } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { observer } from "mobx-react";
import { useStore } from "mobx-store-provider";

import AppStore from "../../../store/AppStore";
import { routeBusTypes } from "../../../app/routes-common";
import { getComfortClassStyle } from "../../../app/schedule-format";
import { ANY_VEHICLE_KEY, NO_LAYOUT_KEY, isSeatLayoutKey, savePreferredVehicles, seatLayoutKeyOf } from "../../../app/preferred-vehicles";
import type { PreferredVehicleData } from "../../../store/TourStore";

const PRIMARY = "#4F46E5";

type Entry = { rank: number; transportServiceId: string; vehicleId: string; vehicleTitle: string; vehicleType: string; regNumber: string; classes: string[] };
type ServiceGroup = { transportServiceId: string; name: string; entries: Entry[] };

/**
 * The open tour's preferred vehicles, grouped by transport service. For admins.
 * Opened for one comfort class ({ comfortClass }), or for one seat layout ({ seatLayoutKey, seatLayoutTitle }),
 * where a vehicle wanted for several classes is listed once, with its classes.
 */
const TourPreferredVehicles = (): React.ReactElement => {
	const appStore = useStore(AppStore);
	const navigation = useNavigation<any>();
	const insets = useSafeAreaInsets();
	const params = (useRoute().params as any) || {};
	const seatLayoutKey: string = params.seatLayoutKey || "";
	const byLayout = !!seatLayoutKey;
	const comfortClass: string = byLayout ? "" : params.comfortClass || "";
	const classStyle = byLayout
		? { fg: PRIMARY, bg: "#EEF2FF", border: "#C7D2FE", icon: "event-seat" as any }
		: getComfortClassStyle(comfortClass);
	const classInfo = routeBusTypes.find((t) => t.name === comfortClass);

	const tour = appStore.tour;
	const [tourId] = useState<string>(tour.id);
	const [removing, setRemoving] = useState("");
	const inList = (v: any) => byLayout ? seatLayoutKeyOf(v) === seatLayoutKey : v.comfortClass === comfortClass;

	// In order of preference; each service is placed where its most wanted vehicle is.
	const groups: ServiceGroup[] = [];
	appStore.tour.preferredVehicles
		.filter(inList)
		.forEach((v: any, i: number) => {
			let group = groups.find((g) => g.transportServiceId === v.transportServiceId);
			if (!group) {
				group = { transportServiceId: v.transportServiceId, name: v.transportServiceName || "Transport service", entries: [] };
				groups.push(group);
			}
			const same = byLayout ? group.entries.find((e) => e.vehicleId === v.vehicleId) : null;
			if (same) {
				if (v.comfortClass && !same.classes.includes(v.comfortClass)) same.classes.push(v.comfortClass);
				return;
			}
			group.entries.push({ rank: i + 1, transportServiceId: v.transportServiceId, vehicleId: v.vehicleId, vehicleTitle: v.vehicleTitle, vehicleType: v.vehicleType, regNumber: v.regNumber, classes: v.comfortClass ? [v.comfortClass] : [] });
		});
	const count = groups.reduce((sum, g) => sum + g.entries.length, 0);
	// A real layout's vehicles can be added from the list of the vehicles that use it.
	const canAdd = byLayout && isSeatLayoutKey(seatLayoutKey) && appStore.user.isAdmin;
	const entryKey = (e: Entry) => `${e.transportServiceId}_${e.vehicleId}`;
	const isEntry = (e: Entry, v: any) => inList(v) && v.transportServiceId === e.transportServiceId && v.vehicleId === e.vehicleId;
	const nameOf = (e: Entry) => e.vehicleId ? (e.vehicleTitle || e.regNumber || "this vehicle") : "Any vehicle";

	// Takes the vehicle out of this list: for one of its classes, or all of them, when listed by seat layout.
	const remove = async (e: Entry, onlyClass?: string) => {
		if (removing || tour.id !== tourId) return;
		const current: PreferredVehicleData[] = tour.preferredVehicles.map((v: any) => ({ ...v }));
		const next = current.filter((v) => !(isEntry(e, v) && (!onlyClass || v.comfortClass === onlyClass)));
		setRemoving(entryKey(e));
		try {
			await savePreferredVehicles(tourId, appStore.user.accessToken, next);
			if (tour.id === tourId) tour.setPreferredVehicles(next);
		} catch (err: any) {
			Alert.alert("Not removed", err.message);
		} finally {
			setRemoving("");
		}
	};
	const onRemovePress = (e: Entry) => {
		const where = byLayout ? "" : ` for ${comfortClass || "this class"}`;
		if (byLayout && e.classes.length > 1) {
			Alert.alert(`Remove ${nameOf(e)}?`, `It is preferred for ${e.classes.join(", ")}.`, [
				...e.classes.map((name) => ({ text: `Only ${name}`, onPress: () => remove(e, name) })),
				{ text: "All classes", style: "destructive" as const, onPress: () => remove(e) },
				{ text: "Cancel", style: "cancel" as const },
			]);
			return;
		}
		Alert.alert(`Remove ${nameOf(e)}?`, `It will no longer be a preferred vehicle${where} of ${tour.title || "this tour"}.`, [
			{ text: "Cancel", style: "cancel" },
			{ text: "Remove", style: "destructive", onPress: () => remove(e) },
		]);
	};

	const onAddPress = () => navigation.navigate("SeatLayoutVehicles", {
		id: seatLayoutKey, title: params.seatLayoutTitle || "Seat layout", forTour: true, comfortClasses: params.comfortClasses || [],
	});

	return (
		<ScrollView style={styles.screen} contentContainerStyle={[styles.content, { paddingBottom: 24 + insets.bottom }]}>
			<View style={[styles.classCard, { backgroundColor: classStyle.bg, borderColor: classStyle.border }]}>
				<View style={[styles.classIcon, { borderColor: classStyle.border }]}>
					<MaterialIcons name={classStyle.icon} size={22} color={classStyle.fg} />
				</View>
				<View style={styles.flex}>
					<Text style={[styles.className, { color: classStyle.fg }]}>{byLayout ? params.seatLayoutTitle || "Seat layout" : comfortClass}</Text>
					{byLayout
						? <Text style={styles.classDetails}>{seatLayoutKey === ANY_VEHICLE_KEY ? "Whichever vehicle the service sends" : seatLayoutKey === NO_LAYOUT_KEY ? "Vehicles without a seat layout" : params.scheduleCount ? `Seat layout of ${params.scheduleCount} ${params.scheduleCount === 1 ? "schedule" : "schedules"}` : "Seat layout, no schedules use it"}</Text>
						: !!classInfo?.details && <Text style={styles.classDetails}>{classInfo.details.replace(/\s*\/\s*/g, " / ")}</Text>}
				</View>
				<Text style={[styles.classCount, { color: classStyle.fg }]}>{count} {count === 1 ? "vehicle" : "vehicles"}</Text>
			</View>

			{canAdd && (
				<TouchableOpacity style={styles.addBtn} onPress={onAddPress} accessibilityRole="button" accessibilityLabel={`Add vehicles with the ${params.seatLayoutTitle || "seat"} layout`}>
					<MaterialIcons name="add" size={18} color="#FFFFFF" />
					<Text style={styles.addText}>Add vehicles with this layout</Text>
				</TouchableOpacity>
			)}

			{!!appStore.tour.title && <Text style={styles.tourTitle}>{appStore.tour.title}</Text>}

			{groups.length ? groups.map((group) => (
				<View key={group.transportServiceId} style={styles.card}>
					<View style={styles.serviceRow}>
						<View style={styles.serviceIcon}><MaterialIcons name="business" size={18} color={PRIMARY} /></View>
						<Text style={styles.serviceName} numberOfLines={1}>{group.name}</Text>
					</View>
					{group.entries.map((e) => (
						<View key={`${e.rank}_${e.vehicleId}`} style={styles.vehicleRow}>
							{!byLayout && <View style={styles.rank}><Text style={styles.rankText}>{e.rank}</Text></View>}
							<MaterialIcons name={e.vehicleId ? "directions-bus" : "all-inclusive"} size={20} color="#6B7280" />
							<View style={[styles.flex, { marginLeft: 10 }]}>
								<Text style={styles.vehicleTitle} numberOfLines={1}>{e.vehicleId ? (e.vehicleTitle || e.regNumber || "Unnamed vehicle") : "Any vehicle"}</Text>
								<Text style={styles.vehicleText} numberOfLines={1}>
									{e.vehicleId ? [e.regNumber, e.vehicleType].filter(Boolean).join(" · ") || " " : "Whichever vehicle the service sends"}
								</Text>
								{byLayout && e.classes.length > 0 && (
									<View style={styles.classChips}>
										{e.classes.map((name) => {
											const style = getComfortClassStyle(name);
											return (
												<View key={name} style={[styles.classChip, { backgroundColor: style.bg, borderColor: style.border }]}>
													<Text style={[styles.classChipText, { color: style.fg }]}>{name}</Text>
												</View>
											);
										})}
									</View>
								)}
							</View>
							{appStore.user.isAdmin && (
								<TouchableOpacity style={[styles.removeBtn, !!removing && removing !== entryKey(e) && { opacity: 0.4 }]}
									onPress={() => onRemovePress(e)} disabled={!!removing} hitSlop={8}
									accessibilityRole="button" accessibilityLabel={`Remove ${nameOf(e)} from the preferred vehicles`}>
									{removing === entryKey(e)
										? <ActivityIndicator size="small" color="#DC2626" />
										: <MaterialIcons name="delete-outline" size={20} color="#DC2626" />}
								</TouchableOpacity>
							)}
						</View>
					))}
				</View>
			)) : (
				<View style={[styles.card, styles.empty]}>
					<MaterialIcons name="directions-bus" size={32} color="#A5B4FC" />
					<Text style={styles.emptyTitle}>No preferred vehicles</Text>
					<Text style={styles.emptyText}>{byLayout ? "None of the preferred vehicles has this seat layout yet." : `None has been chosen for ${comfortClass} schedules yet.`}</Text>
					{appStore.user.isAdmin && !canAdd && (
						<TouchableOpacity style={styles.editBtn} onPress={() => navigation.navigate("TourEdit")} accessibilityRole="button">
							<MaterialIcons name="edit" size={16} color={PRIMARY} />
							<Text style={styles.editText}>Add them on Edit Tour</Text>
						</TouchableOpacity>
					)}
				</View>
			)}
			{!byLayout && count > 1 && <Text style={styles.note}>Numbers show the order of preference, 1 is wanted most.</Text>}
		</ScrollView>
	);
};

export default observer(TourPreferredVehicles);

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: "#F5F7FF" },
	content: { padding: 16 },
	flex: { flex: 1 },
	classCard: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: 16, borderWidth: 1 },
	classIcon: { width: 42, height: 42, borderRadius: 21, borderWidth: 1, backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center" },
	className: { fontSize: 17, fontWeight: "800" },
	classDetails: { marginTop: 2, fontSize: 12, color: "#4B5563" },
	classCount: { fontSize: 13, fontWeight: "700" },
	tourTitle: { marginTop: 18, marginBottom: 8, marginLeft: 4, fontSize: 12, fontWeight: "700", color: "#6B7280", letterSpacing: 0.8, textTransform: "uppercase" },
	card: { backgroundColor: "#FFFFFF", borderRadius: 16, padding: 16, marginBottom: 12, borderWidth: 1, borderColor: "#EEF0F5" },
	serviceRow: { flexDirection: "row", alignItems: "center", marginBottom: 4 },
	serviceIcon: { width: 32, height: 32, borderRadius: 10, backgroundColor: "#EEF2FF", alignItems: "center", justifyContent: "center" },
	serviceName: { flex: 1, marginLeft: 10, fontSize: 16, fontWeight: "800", color: "#1E1B4B" },
	vehicleRow: { flexDirection: "row", alignItems: "center", paddingVertical: 10, borderTopWidth: 1, borderTopColor: "#F3F4F6" },
	rank: { width: 26, height: 26, borderRadius: 13, backgroundColor: "#EEF2FF", alignItems: "center", justifyContent: "center", marginRight: 10 },
	rankText: { fontSize: 12, fontWeight: "800", color: PRIMARY },
	vehicleTitle: { fontSize: 14, fontWeight: "700", color: "#1E1B4B" },
	vehicleText: { marginTop: 1, fontSize: 12, color: "#6B7280" },
	empty: { alignItems: "center", paddingVertical: 28 },
	emptyTitle: { marginTop: 10, fontSize: 15, fontWeight: "800", color: "#1E1B4B" },
	emptyText: { marginTop: 4, fontSize: 13, color: "#6B7280", textAlign: "center" },
	editBtn: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 14, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 12, backgroundColor: "#EEF2FF" },
	removeBtn: { width: 36, height: 36, borderRadius: 18, marginLeft: 8, backgroundColor: "#FEF2F2", alignItems: "center", justifyContent: "center" },
	addBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, marginTop: 12, paddingVertical: 12, borderRadius: 14, backgroundColor: PRIMARY },
	addText: { fontSize: 14, fontWeight: "800", color: "#FFFFFF" },
	editText: { fontSize: 14, fontWeight: "700", color: PRIMARY },
	classChips: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 6 },
	classChip: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, borderWidth: 1 },
	classChipText: { fontSize: 11, fontWeight: "700" },
	note: { marginTop: 4, marginLeft: 4, fontSize: 12, color: "#6B7280" },
});
