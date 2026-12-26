import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Linking, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useRoute } from "@react-navigation/native";
import { Image } from "expo-image";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import axios from "axios";
import { observer } from "mobx-react";
import { useStore } from "mobx-store-provider";

import AppStore from "../../../store/AppStore";
import { BASE_URL } from "../../../config";

const PRIMARY = "#4F46E5";

type Owner = { name: string; mobileNumber: string };
type Service = { id: string; name: string; address: string; officeNumber: string; themeColor: string; owners?: Owner[] };
type Vehicle = { id: string; title: string; regNumber: string; vehicleType: string; photo: string; transportService: Service };

const initials = (name: string): string =>
	(name || "?").trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase() || "").join("") || "?";
const photoUrl = (path: string) => (!path ? "" : path.startsWith("http") ? path : BASE_URL + path);
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const call = (number: string) => Linking.openURL("tel:" + number.replace(/[^\d+]/g, "")).catch(() => {});

const SeatLayoutVehicles = ({ navigation }): React.ReactElement => {
	const appStore = useStore(AppStore);
	const route = useRoute<any>();
	const layoutId: string = route.params?.id || "";

	const [vehicles, setVehicles] = useState<Vehicle[]>([]);
	const [loading, setLoading] = useState(true);
	const [refreshing, setRefreshing] = useState(false);
	const [error, setError] = useState("");
	const [failedPhotos, setFailedPhotos] = useState<string[]>([]);

	const load = useCallback(async () => {
		setError("");
		try {
			const response = await axios.get(`${BASE_URL}/vehicleSeatLayouts/${encodeURIComponent(layoutId)}/vehicles`, {
				headers: { Accept: "application/json", token: appStore.user.accessToken },
			});
			setVehicles(Array.isArray(response.data?.vehicles) ? response.data.vehicles : []);
		} catch (err: any) {
			setError(err?.response?.status === 404 ? "This seat layout no longer exists." : "Couldn't load the vehicles. Check your connection and try again.");
		}
	}, [layoutId]);

	useEffect(() => {
		load().finally(() => setLoading(false));
	}, [load]);

	const onRefresh = async () => {
		setRefreshing(true);
		await load();
		setRefreshing(false);
	};

	// One card per transport service, in the order the backend sorted them.
	const groups = useMemo(() => {
		const byService = new Map<string, { service: Service; vehicles: Vehicle[] }>();
		for (const v of vehicles) {
			const key = v.transportService.id;
			if (!byService.has(key)) byService.set(key, { service: v.transportService, vehicles: [] });
			byService.get(key)!.vehicles.push(v);
		}
		return [...byService.values()];
	}, [vehicles]);

	if (loading) {
		return (
			<View style={styles.center}>
				<ActivityIndicator size="large" color={PRIMARY} />
				<Text style={styles.centerText}>Loading vehicles…</Text>
			</View>
		);
	}

	const renderVehicle = (v: Vehicle, last: boolean) => {
		const url = photoUrl(v.photo);
		const showPhoto = !!url && !failedPhotos.includes(url);
		return (
			<View key={v.id || v.regNumber} style={[styles.vehicleRow, !last && styles.divider]}
				accessible accessibilityLabel={`${v.title || "Vehicle"}, ${v.regNumber || "no registration number"}${v.vehicleType ? `, ${v.vehicleType}` : ""}`}>
				<View style={styles.thumb}>
					{showPhoto ? (
						<Image source={url} style={styles.thumbImage} contentFit="cover" transition={150}
							onError={() => setFailedPhotos((prev) => (prev.includes(url) ? prev : [...prev, url]))} />
					) : (
						<MaterialIcons name="airport-shuttle" size={24} color="#A5B4FC" />
					)}
				</View>
				<View style={{ flex: 1 }}>
					<Text style={styles.vehicleTitle} numberOfLines={1}>{v.title || "Untitled vehicle"}</Text>
					<View style={styles.vehicleMeta}>
						{!!v.regNumber && (
							<View style={styles.regPill}>
								<Text style={styles.regPillText}>{v.regNumber}</Text>
							</View>
						)}
						{!!v.vehicleType && <Text style={styles.metaText}>{v.vehicleType}</Text>}
					</View>
				</View>
			</View>
		);
	};

	return (
		<ScrollView style={styles.screen} contentContainerStyle={styles.content}
			refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={PRIMARY} />}>
			{!!error && (
				<View style={styles.errorBox}>
					<MaterialIcons name="error-outline" size={20} color="#B91C1C" />
					<Text style={styles.errorText}>{error}</Text>
					<TouchableOpacity onPress={onRefresh} accessibilityRole="button" hitSlop={8}>
						<Text style={styles.retry}>Retry</Text>
					</TouchableOpacity>
				</View>
			)}

			{!error && vehicles.length === 0 && (
				<View style={styles.empty}>
					<View style={styles.emptyIcon}>
						<MaterialIcons name="airport-shuttle" size={40} color={PRIMARY} />
					</View>
					<Text style={styles.emptyTitle}>No vehicles use this layout</Text>
					<Text style={styles.emptyText}>Choose this seat layout for a vehicle under a transport service's Vehicles, and it shows up here.</Text>
				</View>
			)}

			{vehicles.length > 0 && (
				<Text style={styles.summary}>
					{plural(vehicles.length, "vehicle", "vehicles")} in {plural(groups.length, "transport service", "transport services")}
				</Text>
			)}

			{groups.map(({ service, vehicles: list }) => {
				const color = service.themeColor || "#142169";
				return (
					<View key={service.id} style={styles.card}>
						<TouchableOpacity style={styles.serviceRow} activeOpacity={0.75}
							onPress={() => navigation.navigate("TransportService", { id: service.id })}
							accessibilityRole="button" accessibilityLabel={`${service.name || "Transport service"}. Open the transport service.`}>
							<View style={[styles.logo, { backgroundColor: color }]}>
								<Text style={styles.logoText}>{initials(service.name)}</Text>
							</View>
							<View style={{ flex: 1 }}>
								<Text style={styles.serviceName} numberOfLines={2}>{service.name || "Unnamed service"}</Text>
								{!!service.address && (
									<View style={styles.serviceLine}>
										<MaterialIcons name="place" size={14} color="#6B7280" />
										<Text style={styles.serviceLineText} numberOfLines={2}>{service.address}</Text>
									</View>
								)}
							</View>
							<MaterialIcons name="chevron-right" size={22} color="#9CA3AF" />
						</TouchableOpacity>
						{(!!service.officeNumber || (service.owners || []).length > 0) && (
							<View style={styles.contacts}>
								{!!service.officeNumber && (
									<TouchableOpacity style={styles.callChip} onPress={() => call(service.officeNumber)}
										accessibilityRole="button" accessibilityLabel={`Call the office of ${service.name || "the transport service"}, ${service.officeNumber}`}>
										<MaterialIcons name="business" size={14} color="#047857" />
										<Text style={styles.callLabel}>Office</Text>
										<Text style={styles.callText}>{service.officeNumber}</Text>
									</TouchableOpacity>
								)}
								{(service.owners || []).map((o) => (
									<TouchableOpacity key={o.mobileNumber} style={styles.callChip} onPress={() => call(o.mobileNumber)}
										accessibilityRole="button" accessibilityLabel={`Call ${o.name || "the owner"}, ${o.mobileNumber}`}>
										<MaterialIcons name="call" size={14} color="#047857" />
										{!!o.name && <Text style={styles.callLabel} numberOfLines={1}>{o.name}</Text>}
										<Text style={styles.callText}>{o.mobileNumber}</Text>
									</TouchableOpacity>
								))}
							</View>
						)}
						<View style={styles.vehicles}>
							<Text style={styles.vehiclesLabel}>{plural(list.length, "vehicle", "vehicles")}</Text>
							{list.map((v, i) => renderVehicle(v, i === list.length - 1))}
						</View>
					</View>
				);
			})}
		</ScrollView>
	);
};

const shadow = { shadowColor: "#312E81", shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.08, shadowRadius: 10, elevation: 3 };

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: "#F5F7FF" },
	content: { padding: 14, paddingBottom: 32 },
	center: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: "#F5F7FF" },
	centerText: { marginTop: 10, color: "#6B7280", fontSize: 14 },
	summary: { fontSize: 12, fontWeight: "800", color: "#6B7280", textTransform: "uppercase", letterSpacing: 0.6, marginBottom: 10, marginLeft: 4 },
	card: { backgroundColor: "#FFFFFF", borderRadius: 18, padding: 14, marginBottom: 12, ...shadow },
	serviceRow: { flexDirection: "row", alignItems: "center", gap: 12 },
	logo: { width: 44, height: 44, borderRadius: 12, alignItems: "center", justifyContent: "center" },
	logoText: { color: "#FFFFFF", fontSize: 16, fontWeight: "900" },
	serviceName: { fontSize: 16, fontWeight: "800", color: "#111827" },
	serviceLine: { flexDirection: "row", alignItems: "center", marginTop: 3, gap: 3 },
	serviceLineText: { flex: 1, fontSize: 13, color: "#6B7280" },
	contacts: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 10, marginLeft: 56 },
	callChip: { flexDirection: "row", alignItems: "center", gap: 5, maxWidth: "100%", paddingVertical: 5, paddingHorizontal: 10, borderRadius: 999, backgroundColor: "#ECFDF5", borderWidth: 1, borderColor: "#A7F3D0" },
	callLabel: { flexShrink: 1, fontSize: 13, fontWeight: "600", color: "#065F46" },
	callText: { fontSize: 13, fontWeight: "800", color: "#047857" },
	vehicles: { marginTop: 12, borderTopWidth: 1, borderTopColor: "#F3F4F6", paddingTop: 8 },
	vehiclesLabel: { fontSize: 11, fontWeight: "800", color: "#9CA3AF", textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 2 },
	vehicleRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10 },
	divider: { borderBottomWidth: 1, borderBottomColor: "#F3F4F6" },
	thumb: { width: 52, height: 40, borderRadius: 10, backgroundColor: "#EEF2FF", alignItems: "center", justifyContent: "center", overflow: "hidden" },
	thumbImage: { width: "100%", height: "100%" },
	vehicleTitle: { fontSize: 15, fontWeight: "700", color: "#1F2937" },
	vehicleMeta: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 3 },
	regPill: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6, backgroundColor: "#F3F4F6", borderWidth: 1, borderColor: "#E5E7EB" },
	regPillText: { fontSize: 12, fontWeight: "800", color: "#374151", letterSpacing: 0.5 },
	metaText: { fontSize: 13, color: "#6B7280" },
	errorBox: { flexDirection: "row", alignItems: "center", gap: 8, padding: 12, borderRadius: 12, backgroundColor: "#FEF2F2", borderWidth: 1, borderColor: "#FECACA", marginBottom: 12 },
	errorText: { flex: 1, fontSize: 13, color: "#991B1B" },
	retry: { fontSize: 14, fontWeight: "800", color: PRIMARY },
	empty: { alignItems: "center", paddingTop: 60, paddingHorizontal: 24 },
	emptyIcon: { width: 80, height: 80, borderRadius: 40, backgroundColor: "#EEF2FF", alignItems: "center", justifyContent: "center", marginBottom: 14 },
	emptyTitle: { fontSize: 17, fontWeight: "800", color: "#1E1B4B" },
	emptyText: { fontSize: 14, color: "#6B7280", textAlign: "center", marginTop: 6 },
});

export default observer(SeatLayoutVehicles);
