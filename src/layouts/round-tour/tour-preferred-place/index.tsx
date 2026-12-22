import React, { useEffect, useState } from "react";
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { useNavigation, useRoute } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { observer } from "mobx-react";
import { useStore } from "mobx-store-provider";

import AppStore from "../../../store/AppStore";
import { PreferredPlace, newPlaceId, placeErrorMessage, placeKindOf, placeNameOf, savePreferredPlaces } from "../../../app/preferred-places";

const PRIMARY = "#4F46E5";

/** Adds a preferred place to stay or eat for one comfort class, or changes one. Saved with the Save button. */
const TourPreferredPlace = (): React.ReactElement => {
	const appStore = useStore(AppStore);
	const navigation = useNavigation<any>();
	const route = useRoute<any>();
	const insets = useSafeAreaInsets();
	const { kind, comfortClass, placeId } = route.params || {};
	const tour = appStore.tour;
	const kindInfo = placeKindOf(kind);
	const all: PreferredPlace[] = (tour.preferredPlaces || []).slice();
	const existing = placeId ? all.find((p) => p.id === placeId) : undefined;

	const [name, setName] = useState(existing?.name || "");
	const [spot, setSpot] = useState({ place: existing?.place || "", latitude: existing?.latitude || "", longitude: existing?.longitude || "" });
	const [note, setNote] = useState(existing?.note || "");
	const [saving, setSaving] = useState(false);

	// Back from the map with a place.
	const picked = route.params?.preferredPlace;
	useEffect(() => {
		if (!picked) return;
		setSpot({ place: picked.place || "", latitude: String(picked.latitude), longitude: String(picked.longitude) });
		navigation.setParams({ preferredPlace: undefined });
	}, [picked?.at]);

	if (!tour.id || (placeId && !existing)) {
		return (
			<View style={styles.center}>
				<MaterialIcons name="place" size={36} color="#9CA3AF" />
				<Text style={styles.centerText}>{tour.id ? "This place is no longer in the list." : "The tour isn't loaded."} Go back and open it again.</Text>
			</View>
		);
	}

	const onMapPress = () => {
		const first: any = tour.stoppingsPlaces?.[0];
		navigation.navigate("LocationAdd", {
			id: "preferred-place",
			returnroute: "TourPreferredPlace",
			placeName: spot.place,
			latitude: spot.latitude ? Number(spot.latitude) : Number(first?.latitude) || undefined,
			longitude: spot.longitude ? Number(spot.longitude) : Number(first?.longitude) || undefined,
		});
	};

	const onSavePress = async () => {
		if (!spot.latitude) { Alert.alert("Choose the place", "Pick where it is on the map."); return; }
		const item: PreferredPlace = {
			id: existing?.id || newPlaceId(), kind, comfortClass,
			name: name.trim(), place: spot.place, latitude: spot.latitude, longitude: spot.longitude, note: note.trim(),
		};
		const next = existing ? all.map((p) => (p.id === existing.id ? item : p)) : [...all, item];
		setSaving(true);
		try {
			await savePreferredPlaces(tour.id, next, appStore.user.accessToken);
			tour.setPreferredPlaces(next);
			navigation.goBack();
		} catch (err) {
			console.log(err);
			Alert.alert("Not saved", placeErrorMessage(err));
		} finally {
			setSaving(false);
		}
	};

	return (
		<KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === "ios" ? "padding" : undefined}>
			<ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
				<View style={styles.banner}>
					<MaterialIcons name={kindInfo.icon} size={18} color={PRIMARY} />
					<Text style={styles.bannerText}>{kindInfo.title} for {comfortClass} schedules</Text>
				</View>
				<View style={styles.card}>
					<Text style={styles.label}>Place</Text>
					<TouchableOpacity style={[styles.input, styles.pickField]} onPress={onMapPress} accessibilityRole="button">
						<MaterialIcons name="add-location-alt" size={18} color={PRIMARY} />
						<Text style={[styles.pickText, !spot.place && !spot.latitude && { color: "#9CA3AF" }]} numberOfLines={2}>
							{spot.place || (spot.latitude ? "Chosen on the map" : "Choose on the map")}
						</Text>
						<MaterialIcons name="chevron-right" size={20} color="#9CA3AF" />
					</TouchableOpacity>

					<Text style={styles.label}>Name</Text>
					<TextInput style={styles.input} value={name} onChangeText={setName} maxLength={100}
						placeholder={kind === "Night stay" ? "Hotel or guest house" : "Restaurant"} placeholderTextColor="#9CA3AF" selectionColor={PRIMARY} cursorColor={PRIMARY} />
					<Text style={styles.hint}>{spot.place && !name.trim() ? `Shown as "${spot.place}" when left empty.` : " "}</Text>

					<Text style={styles.label}>Note (optional)</Text>
					<TextInput style={[styles.input, styles.noteInput]} value={note} onChangeText={setNote} maxLength={300} multiline
						placeholder="Contact, price, rooms, menu…" placeholderTextColor="#9CA3AF" selectionColor={PRIMARY} cursorColor={PRIMARY} />
				</View>
			</ScrollView>
			<View style={[styles.footer, { paddingBottom: 12 + insets.bottom }]}>
				<TouchableOpacity style={[styles.saveBtn, saving && { opacity: 0.7 }]} disabled={saving} onPress={onSavePress} accessibilityRole="button">
					{saving ? <ActivityIndicator color="#FFFFFF" /> : (
						<>
							<MaterialIcons name="check" size={18} color="#FFFFFF" />
							<Text style={styles.saveText}>{existing ? "Save" : "Add place"}</Text>
						</>
					)}
				</TouchableOpacity>
			</View>
		</KeyboardAvoidingView>
	);
};

export default observer(TourPreferredPlace);

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: "#F5F7FF" },
	content: { padding: 16, paddingBottom: 24 },
	center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 32, gap: 10, backgroundColor: "#F5F7FF" },
	centerText: { fontSize: 14, color: "#6B7280", textAlign: "center" },
	banner: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 12, marginLeft: 4 },
	bannerText: { fontSize: 13, fontWeight: "700", color: "#4B5563" },
	card: { backgroundColor: "#FFFFFF", borderRadius: 16, padding: 16, paddingTop: 4, borderWidth: 1, borderColor: "#EEF0F5" },
	label: { marginTop: 12, marginBottom: 8, fontSize: 13, fontWeight: "700", color: "#374151" },
	input: { minHeight: 46, borderRadius: 12, borderWidth: 1, borderColor: "#E4E9F2", backgroundColor: "#F7F9FC", paddingHorizontal: 12, fontSize: 15, color: "#111827" },
	noteInput: { minHeight: 80, paddingTop: 12, textAlignVertical: "top" },
	pickField: { flexDirection: "row", alignItems: "center", gap: 8 },
	pickText: { flex: 1, fontSize: 15, color: "#111827" },
	hint: { marginTop: 4, fontSize: 12, color: "#6B7280" },
	footer: { paddingHorizontal: 16, paddingTop: 12, backgroundColor: "#F5F7FF", borderTopWidth: 1, borderTopColor: "#E5E7EB" },
	saveBtn: { flexDirection: "row", gap: 6, alignItems: "center", justifyContent: "center", borderRadius: 14, paddingVertical: 14, backgroundColor: PRIMARY },
	saveText: { fontSize: 15, fontWeight: "700", color: "#FFFFFF" },
});
