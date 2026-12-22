import React from "react";
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useNavigation, useRoute } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { observer } from "mobx-react";
import { useStore } from "mobx-store-provider";

import AppStore from "../../../store/AppStore";
import { routeBusTypes } from "../../../app/routes-common";
import { getComfortClassStyle } from "../../../app/schedule-format";

const PRIMARY = "#4F46E5";

type Entry = { rank: number; vehicleId: string; vehicleTitle: string; vehicleType: string; regNumber: string };
type ServiceGroup = { transportServiceId: string; name: string; entries: Entry[] };

/** One comfort class's preferred vehicles of the open tour, grouped by transport service. For admins. */
const TourPreferredVehicles = (): React.ReactElement => {
	const appStore = useStore(AppStore);
	const navigation = useNavigation<any>();
	const insets = useSafeAreaInsets();
	const comfortClass: string = (useRoute().params as any)?.comfortClass || "";
	const classStyle = getComfortClassStyle(comfortClass);
	const classInfo = routeBusTypes.find((t) => t.name === comfortClass);

	// In order of preference; each service is placed where its most wanted vehicle is.
	const groups: ServiceGroup[] = [];
	appStore.tour.preferredVehicles
		.filter((v: any) => v.comfortClass === comfortClass)
		.forEach((v: any, i: number) => {
			let group = groups.find((g) => g.transportServiceId === v.transportServiceId);
			if (!group) {
				group = { transportServiceId: v.transportServiceId, name: v.transportServiceName || "Transport service", entries: [] };
				groups.push(group);
			}
			group.entries.push({ rank: i + 1, vehicleId: v.vehicleId, vehicleTitle: v.vehicleTitle, vehicleType: v.vehicleType, regNumber: v.regNumber });
		});
	const count = groups.reduce((sum, g) => sum + g.entries.length, 0);

	return (
		<ScrollView style={styles.screen} contentContainerStyle={[styles.content, { paddingBottom: 24 + insets.bottom }]}>
			<View style={[styles.classCard, { backgroundColor: classStyle.bg, borderColor: classStyle.border }]}>
				<View style={[styles.classIcon, { borderColor: classStyle.border }]}>
					<MaterialIcons name={classStyle.icon} size={22} color={classStyle.fg} />
				</View>
				<View style={styles.flex}>
					<Text style={[styles.className, { color: classStyle.fg }]}>{comfortClass}</Text>
					{!!classInfo?.details && <Text style={styles.classDetails}>{classInfo.details.replace(/\s*\/\s*/g, " / ")}</Text>}
				</View>
				<Text style={[styles.classCount, { color: classStyle.fg }]}>{count} {count === 1 ? "vehicle" : "vehicles"}</Text>
			</View>

			{!!appStore.tour.title && <Text style={styles.tourTitle}>{appStore.tour.title}</Text>}

			{groups.length ? groups.map((group) => (
				<View key={group.transportServiceId} style={styles.card}>
					<View style={styles.serviceRow}>
						<View style={styles.serviceIcon}><MaterialIcons name="business" size={18} color={PRIMARY} /></View>
						<Text style={styles.serviceName} numberOfLines={1}>{group.name}</Text>
					</View>
					{group.entries.map((e) => (
						<View key={`${e.rank}_${e.vehicleId}`} style={styles.vehicleRow}>
							<View style={styles.rank}><Text style={styles.rankText}>{e.rank}</Text></View>
							<MaterialIcons name={e.vehicleId ? "directions-bus" : "all-inclusive"} size={20} color="#6B7280" />
							<View style={[styles.flex, { marginLeft: 10 }]}>
								<Text style={styles.vehicleTitle} numberOfLines={1}>{e.vehicleId ? (e.vehicleTitle || e.regNumber || "Unnamed vehicle") : "Any vehicle"}</Text>
								<Text style={styles.vehicleText} numberOfLines={1}>
									{e.vehicleId ? [e.regNumber, e.vehicleType].filter(Boolean).join(" · ") || " " : "Whichever vehicle the service sends"}
								</Text>
							</View>
						</View>
					))}
				</View>
			)) : (
				<View style={[styles.card, styles.empty]}>
					<MaterialIcons name="directions-bus" size={32} color="#A5B4FC" />
					<Text style={styles.emptyTitle}>No preferred vehicles</Text>
					<Text style={styles.emptyText}>None has been chosen for {comfortClass} schedules yet.</Text>
					{appStore.user.isAdmin && (
						<TouchableOpacity style={styles.editBtn} onPress={() => navigation.navigate("TourEdit")} accessibilityRole="button">
							<MaterialIcons name="edit" size={16} color={PRIMARY} />
							<Text style={styles.editText}>Add them on Edit Tour</Text>
						</TouchableOpacity>
					)}
				</View>
			)}
			{count > 1 && <Text style={styles.note}>Numbers show the order of preference, 1 is wanted most.</Text>}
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
	editText: { fontSize: 14, fontWeight: "700", color: PRIMARY },
	note: { marginTop: 4, marginLeft: 4, fontSize: 12, color: "#6B7280" },
});
