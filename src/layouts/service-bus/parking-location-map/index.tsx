import React, { useRef, useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useRoute } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import MapView, { Marker, PROVIDER_GOOGLE } from "react-native-maps";

const PRIMARY = "#4F46E5";
const PARKING = "#1D4ED8";
const ZOOM = { latitudeDelta: 0.01, longitudeDelta: 0.01 };

type ParkingLocation = { id: string; location_name: string; latitude: number; longitude: number; isDefault: boolean };

/**
 * A transport service's parking locations on the map, opened on one of them:
 * { locations, selectedId, serviceName }. Tapping another pin picks it.
 */
const ParkingLocationMap = (): React.ReactElement => {
	const params = (useRoute().params as any) || {};
	const insets = useSafeAreaInsets();
	const map = useRef<MapView>(null);
	const locations: ParkingLocation[] = (params.locations || []).filter((l: any) =>
		l && Number.isFinite(Number(l.latitude)) && Number.isFinite(Number(l.longitude)))
		.map((l: any) => ({ id: String(l.id || ""), location_name: String(l.location_name || "Parking location"), latitude: Number(l.latitude), longitude: Number(l.longitude), isDefault: l.isDefault === true }));
	const [selectedId, setSelectedId] = useState<string>(params.selectedId || locations[0]?.id || "");
	const selected = locations.find((l) => l.id === selectedId) || locations[0];

	const focus = (l: ParkingLocation) => map.current?.animateToRegion({ latitude: l.latitude, longitude: l.longitude, ...ZOOM }, 400);
	const showAll = () => {
		if (locations.length < 2) { if (selected) focus(selected); return; }
		map.current?.fitToCoordinates(locations, { edgePadding: { top: 80, right: 60, bottom: 220, left: 60 }, animated: true });
	};

	if (!selected) {
		return (
			<View style={styles.empty}>
				<MaterialIcons name="local-parking" size={40} color="#A5B4FC" />
				<Text style={styles.emptyText}>This parking location has no place on the map.</Text>
			</View>
		);
	}

	return (
		<View style={styles.screen}>
			<MapView
				ref={map}
				provider={PROVIDER_GOOGLE}
				style={StyleSheet.absoluteFill}
				initialRegion={{ latitude: selected.latitude, longitude: selected.longitude, ...ZOOM }}
				showsUserLocation={false}
				toolbarEnabled={false}>
				{locations.map((l) => {
					const active = l.id === selected.id;
					return (
						<Marker key={`${l.id}_${active ? "on" : "off"}`} coordinate={l} title={l.location_name}
							anchor={{ x: 0.5, y: 1 }} zIndex={active ? 10 : 1} tracksViewChanges={false}
							onPress={() => setSelectedId(l.id)}>
							<View style={styles.pinWrap}>
								<View style={[styles.pin, active && styles.pinActive]}>
									<MaterialIcons name="local-parking" size={active ? 20 : 16} color={active ? "#FFFFFF" : PARKING} />
								</View>
								<View style={[styles.pinTail, active && { borderTopColor: PARKING }]} />
							</View>
						</Marker>
					);
				})}
			</MapView>

			<View style={[styles.card, { bottom: 16 + insets.bottom }]}>
				<View style={styles.cardRow}>
					<View style={styles.cardIcon}><MaterialIcons name="local-parking" size={22} color={PARKING} /></View>
					<View style={{ flex: 1 }}>
						<Text style={styles.cardTitle} numberOfLines={2}>{selected.location_name}</Text>
						{selected.isDefault && (
							<View style={styles.defaultBadge}>
								<MaterialIcons name="star" size={11} color="#B45309" />
								<Text style={styles.defaultBadgeText}>DEFAULT PARKING</Text>
							</View>
						)}
						{!!params.serviceName && <Text style={styles.cardText} numberOfLines={1}>{params.serviceName}</Text>}
						<Text style={styles.cardCoords}>{selected.latitude.toFixed(5)}, {selected.longitude.toFixed(5)}</Text>
					</View>
				</View>
				<View style={styles.actions}>
					<TouchableOpacity style={styles.action} onPress={() => focus(selected)} accessibilityRole="button" accessibilityLabel={`Centre the map on ${selected.location_name}`}>
						<MaterialIcons name="my-location" size={16} color={PRIMARY} />
						<Text style={styles.actionText}>Centre</Text>
					</TouchableOpacity>
					{locations.length > 1 && (
						<TouchableOpacity style={styles.action} onPress={showAll} accessibilityRole="button" accessibilityLabel={`Show all ${locations.length} parking locations`}>
							<MaterialIcons name="zoom-out-map" size={16} color={PRIMARY} />
							<Text style={styles.actionText}>Show all {locations.length}</Text>
						</TouchableOpacity>
					)}
				</View>
			</View>
		</View>
	);
};

export default ParkingLocationMap;

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: "#F5F7FF" },
	empty: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24, backgroundColor: "#F5F7FF" },
	emptyText: { marginTop: 10, fontSize: 14, color: "#6B7280", textAlign: "center" },
	pinWrap: { alignItems: "center" },
	pin: { width: 30, height: 30, borderRadius: 15, backgroundColor: "#FFFFFF", borderWidth: 2, borderColor: PARKING, alignItems: "center", justifyContent: "center" },
	pinActive: { width: 38, height: 38, borderRadius: 19, backgroundColor: PARKING, borderColor: "#FFFFFF" },
	pinTail: { width: 0, height: 0, borderLeftWidth: 6, borderRightWidth: 6, borderTopWidth: 8, borderLeftColor: "transparent", borderRightColor: "transparent", borderTopColor: "#FFFFFF", marginTop: -1 },
	card: { position: "absolute", left: 16, right: 16, backgroundColor: "#FFFFFF", borderRadius: 18, padding: 14,
		shadowColor: "#312E81", shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.15, shadowRadius: 12, elevation: 6 },
	cardRow: { flexDirection: "row", alignItems: "center", gap: 12 },
	cardIcon: { width: 42, height: 42, borderRadius: 12, backgroundColor: "#EFF6FF", alignItems: "center", justifyContent: "center" },
	cardTitle: { fontSize: 16, fontWeight: "800", color: "#1E1B4B" },
	defaultBadge: { flexDirection: "row", alignItems: "center", alignSelf: "flex-start", gap: 3, marginTop: 3, paddingHorizontal: 6, paddingVertical: 1, borderRadius: 6, backgroundColor: "#FEF3C7" },
	defaultBadgeText: { fontSize: 10, fontWeight: "800", color: "#B45309", letterSpacing: 0.4 },
	cardText: { marginTop: 2, fontSize: 13, color: "#6B7280" },
	cardCoords: { marginTop: 2, fontSize: 12, color: "#9CA3AF" },
	actions: { flexDirection: "row", gap: 8, marginTop: 12 },
	action: { flexDirection: "row", alignItems: "center", gap: 5, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 999, backgroundColor: "#EEF2FF" },
	actionText: { fontSize: 13, fontWeight: "700", color: PRIMARY },
});
