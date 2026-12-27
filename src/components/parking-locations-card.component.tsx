import React, { useEffect } from "react";
import { Alert, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useNavigation, useRoute } from "@react-navigation/native";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { observer } from "mobx-react";
import { useStore } from "mobx-store-provider";

import AppStore from "../store/AppStore";

const PRIMARY = "#4F46E5";
const PARKING = "#1D4ED8";

/** The service has a parking location and one of them is the default: needed to save it. */
export const parkingProblem = (locations: { isDefault: boolean }[]): string =>
	!locations.length ? "Add a parking location. The default one is required."
		: !locations.some((l) => l.isDefault) ? "Choose the default parking location: tap its star."
		: "";

type Props = {
	/** The page this card is on, where the map page sends a picked place back to. */
	returnRoute: string;
	/** After any change, so the page knows it has unsaved changes. */
	onChange?: () => void;
	/** Shown under the list, when saving found no default. */
	error?: string;
};

/**
 * The open transport service's parking locations: add on the map, open on the map page, remove,
 * and the star that makes one the default. Changes stay in the store until the page saves.
 */
export const ParkingLocationsCard = observer(({ returnRoute, onChange, error }: Props): React.ReactElement => {
	const appStore = useStore(AppStore);
	const navigation = useNavigation<any>();
	const route = useRoute<any>();
	const service = appStore.transportService;
	const locations = service.parkingLocations;

	// A place picked on the map page comes back in the params.
	const picked = route.params?.parkingLocation;
	useEffect(() => {
		if (!picked?.at) return;
		const added = service.addParkingLocation(picked.location_name, Number(picked.latitude), Number(picked.longitude));
		if (added) onChange?.();
		else Alert.alert("Already added", `${picked.location_name || "That place"} is already a parking location.`);
	}, [picked?.at]);

	const onAddPress = () => {
		const last = locations.length ? locations[locations.length - 1] : undefined;
		navigation.navigate("LocationAdd", {
			id: "parking-location",
			returnroute: returnRoute,
			...(last ? { latitude: last.latitude, longitude: last.longitude } : {}),
		});
	};

	// The map page, with all the parking locations, opened on this one. Unsaved ones show too.
	const onOpenPress = (id: string) => navigation.navigate("ParkingLocationMap", {
		serviceName: service.name || "Parking Locations",
		selectedId: id,
		locations: locations.map((l) => ({ id: l.id, location_name: l.location_name, latitude: l.latitude, longitude: l.longitude, isDefault: l.isDefault })),
	});

	const onDefaultPress = (id: string) => {
		if (locations.find((l) => l.id === id)?.isDefault) return;
		service.setDefaultParkingLocation(id);
		onChange?.();
	};

	const onRemovePress = (id: string) => {
		service.removeParkingLocation(id);
		onChange?.();
	};

	return (
		<View style={[styles.card, !!error && styles.cardError]}>
			{locations.length === 0 && (
				<Text style={styles.empty}>No parking locations yet. Add the places where this service keeps its vehicles; one of them is the default.</Text>
			)}
			{locations.map((location) => (
				<View key={location.id} style={[styles.row, styles.divider]}>
					<TouchableOpacity style={styles.open} onPress={() => onOpenPress(location.id)} activeOpacity={0.75}
						accessibilityRole="button" accessibilityLabel={`${location.location_name}${location.isDefault ? ", default" : ""}. Show on the map.`}>
						<View style={[styles.icon, { backgroundColor: "#EFF6FF" }]}>
							<MaterialIcons name="local-parking" size={19} color={PARKING} />
						</View>
						<View style={{ flex: 1 }}>
							<Text style={styles.title} numberOfLines={2}>{location.location_name}</Text>
							{location.isDefault && (
								<View style={styles.defaultBadge}>
									<MaterialIcons name="star" size={11} color="#B45309" />
									<Text style={styles.defaultBadgeText}>DEFAULT</Text>
								</View>
							)}
							<View style={styles.mapHint}>
								<MaterialIcons name="map" size={13} color={PARKING} />
								<Text style={styles.mapHintText}>Show on map</Text>
							</View>
						</View>
					</TouchableOpacity>
					<TouchableOpacity style={[styles.roundButton, location.isDefault && styles.defaultOn]} onPress={() => onDefaultPress(location.id)} hitSlop={8}
						accessibilityRole="button" accessibilityState={{ selected: location.isDefault }}
						accessibilityLabel={location.isDefault ? `${location.location_name} is the default parking location` : `Make ${location.location_name} the default parking location`}>
						<MaterialIcons name={location.isDefault ? "star" : "star-outline"} size={19} color={location.isDefault ? "#D97706" : "#9CA3AF"} />
					</TouchableOpacity>
					<TouchableOpacity style={styles.roundButton} onPress={() => onRemovePress(location.id)} hitSlop={8}
						accessibilityRole="button" accessibilityLabel={`Remove ${location.location_name}`}>
						<MaterialIcons name="close" size={18} color="#6B7280" />
					</TouchableOpacity>
				</View>
			))}
			<TouchableOpacity style={styles.row} onPress={onAddPress} activeOpacity={0.75} accessibilityRole="button" accessibilityLabel="Add parking location">
				<View style={[styles.icon, { backgroundColor: "#EEF2FF" }]}>
					<MaterialIcons name="add-location-alt" size={19} color={PRIMARY} />
				</View>
				<Text style={[styles.title, { flex: 1, color: PRIMARY }]}>Add parking location</Text>
				<MaterialIcons name="chevron-right" size={22} color="#9CA3AF" />
			</TouchableOpacity>
			{!!error && (
				<View style={styles.errorRow}>
					<MaterialIcons name="error-outline" size={15} color="#B91C1C" />
					<Text style={styles.errorText}>{error}</Text>
				</View>
			)}
		</View>
	);
});

const styles = StyleSheet.create({
	card: {
		backgroundColor: "#FFFFFF", borderRadius: 18, paddingHorizontal: 14, borderWidth: 1, borderColor: "transparent",
		shadowColor: "#312E81", shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.08, shadowRadius: 10, elevation: 3,
	},
	cardError: { borderColor: "#FCA5A5" },
	empty: { paddingTop: 14, paddingBottom: 4, fontSize: 13, color: "#6B7280" },
	row: { flexDirection: "row", alignItems: "center", paddingVertical: 12 },
	divider: { borderBottomWidth: 1, borderBottomColor: "#F3F4F6" },
	open: { flex: 1, flexDirection: "row", alignItems: "center" },
	icon: { width: 36, height: 36, borderRadius: 10, alignItems: "center", justifyContent: "center", marginRight: 12 },
	title: { fontSize: 15, fontWeight: "700", color: "#1F2937" },
	defaultBadge: { flexDirection: "row", alignItems: "center", alignSelf: "flex-start", gap: 3, marginTop: 3, paddingHorizontal: 6, paddingVertical: 1, borderRadius: 6, backgroundColor: "#FEF3C7" },
	defaultBadgeText: { fontSize: 10, fontWeight: "800", color: "#B45309", letterSpacing: 0.4 },
	mapHint: { flexDirection: "row", alignItems: "center", gap: 3, marginTop: 2 },
	mapHintText: { fontSize: 12, fontWeight: "600", color: PARKING },
	roundButton: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: "#F3F4F6", marginLeft: 8 },
	defaultOn: { backgroundColor: "#FEF3C7" },
	errorRow: { flexDirection: "row", alignItems: "center", gap: 6, paddingBottom: 12 },
	errorText: { flex: 1, fontSize: 12, fontWeight: "600", color: "#B91C1C" },
});
