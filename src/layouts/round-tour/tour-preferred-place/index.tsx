import React, { useEffect, useState } from "react";
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { useNavigation, useRoute } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { observer } from "mobx-react";
import { useStore } from "mobx-store-provider";

import AppStore from "../../../store/AppStore";
import { routeBusTypes } from "../../../app/routes-common";
import { getComfortClassStyle } from "../../../app/schedule-format";
import { PLACE_TAGS, PreferredPlace, newPlaceId, placeErrorMessage, savePreferredPlaces } from "../../../app/preferred-places";

const PRIMARY = "#4F46E5";
const CLASSES = routeBusTypes.map((t) => t.name);

/** Adds a preferred location or changes one: where it is, its name, the comfort classes it suits and its tags. Saved with the Save button. */
const TourPreferredPlace = (): React.ReactElement => {
	const appStore = useStore(AppStore);
	const navigation = useNavigation<any>();
	const route = useRoute<any>();
	const insets = useSafeAreaInsets();
	const placeId: string | undefined = route.params?.placeId;
	const tour = appStore.tour;
	const all: PreferredPlace[] = (tour.preferredPlaces || []).slice();
	const existing = placeId ? all.find((p) => p.id === placeId) : undefined;

	const [spot, setSpot] = useState({ place: existing?.place || "", latitude: existing?.latitude || "", longitude: existing?.longitude || "" });
	const [name, setName] = useState(existing?.name || "");
	const [classes, setClasses] = useState<string[]>(existing?.comfortClasses || []);
	const [tags, setTags] = useState<string[]>(existing?.tags || []);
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
				<Text style={styles.centerText}>{tour.id ? "This location is no longer in the list." : "The tour isn't loaded."} Go back and open it again.</Text>
			</View>
		);
	}

	const toggle = (list: string[], value: string, set: (next: string[]) => void) =>
		set(list.includes(value) ? list.filter((v) => v !== value) : [...list, value]);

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
		if (!spot.latitude) { Alert.alert("Choose the location", "Pick where it is on the map."); return; }
		const item: PreferredPlace = {
			id: existing?.id || newPlaceId(),
			name: name.trim(), place: spot.place, latitude: spot.latitude, longitude: spot.longitude, note: note.trim(),
			comfortClasses: CLASSES.filter((c) => classes.includes(c)),
			tags: PLACE_TAGS.map((t) => t.tag).filter((t) => tags.includes(t)),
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

	const chosen = !!spot.latitude;

	return (
		<KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === "ios" ? "padding" : undefined}>
			<ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
				<View style={styles.card}>
					<Text style={styles.label}>Location</Text>
					<TouchableOpacity style={[styles.input, styles.pickField, !chosen && styles.pickFieldEmpty]} onPress={onMapPress} accessibilityRole="button">
						<MaterialIcons name="add-location-alt" size={18} color={PRIMARY} />
						<Text style={[styles.pickText, !chosen && { color: PRIMARY, fontWeight: "700" }]} numberOfLines={2}>
							{spot.place || (chosen ? "Chosen on the map" : "Choose on the map")}
						</Text>
						<MaterialIcons name="chevron-right" size={20} color="#9CA3AF" />
					</TouchableOpacity>

					<Text style={styles.label}>Name</Text>
					<TextInput style={styles.input} value={name} onChangeText={setName} maxLength={100}
						placeholder="Hotel, restaurant or place" placeholderTextColor="#9CA3AF" selectionColor={PRIMARY} cursorColor={PRIMARY} />
					{spot.place && !name.trim() ? <Text style={styles.hint}>Shown as "{spot.place}" when left empty.</Text> : null}
				</View>

				<View style={styles.card}>
					<Text style={styles.label}>Good for</Text>
					<View style={styles.chips}>
						{PLACE_TAGS.map((t) => {
							const on = tags.includes(t.tag);
							return (
								<TouchableOpacity key={t.tag} style={[styles.chip, on && { backgroundColor: t.bg, borderColor: t.color }]} activeOpacity={0.8}
									onPress={() => toggle(tags, t.tag, setTags)} accessibilityRole="checkbox" accessibilityState={{ checked: on }}>
									<MaterialIcons name={on ? "check" : t.icon} size={16} color={on ? t.color : "#9CA3AF"} />
									<Text style={[styles.chipText, on && { color: t.color }]}>{t.tag}</Text>
								</TouchableOpacity>
							);
						})}
					</View>

					<Text style={styles.label}>Comfort class</Text>
					<View style={styles.chips}>
						{CLASSES.map((c) => {
							const on = classes.includes(c);
							const cs = getComfortClassStyle(c);
							return (
								<TouchableOpacity key={c} style={[styles.chip, on && { backgroundColor: cs.bg, borderColor: cs.fg }]} activeOpacity={0.8}
									onPress={() => toggle(classes, c, setClasses)} accessibilityRole="checkbox" accessibilityState={{ checked: on }}>
									<MaterialIcons name={on ? "check" : cs.icon} size={16} color={on ? cs.fg : "#9CA3AF"} />
									<Text style={[styles.chipText, on && { color: cs.fg }]}>{c}</Text>
								</TouchableOpacity>
							);
						})}
					</View>
					<Text style={styles.hint}>Choose all that apply.</Text>
				</View>

				<View style={styles.card}>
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
							<Text style={styles.saveText}>{existing ? "Save" : "Add location"}</Text>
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
	card: { backgroundColor: "#FFFFFF", borderRadius: 16, padding: 16, paddingTop: 4, marginBottom: 14, borderWidth: 1, borderColor: "#EEF0F5" },
	label: { marginTop: 12, marginBottom: 8, fontSize: 13, fontWeight: "700", color: "#374151" },
	input: { minHeight: 46, borderRadius: 12, borderWidth: 1, borderColor: "#E4E9F2", backgroundColor: "#F7F9FC", paddingHorizontal: 12, fontSize: 15, color: "#111827" },
	noteInput: { minHeight: 80, paddingTop: 12, textAlignVertical: "top" },
	pickField: { flexDirection: "row", alignItems: "center", gap: 8 },
	pickFieldEmpty: { borderStyle: "dashed", borderColor: "#A5B4FC", backgroundColor: "#F5F7FF" },
	pickText: { flex: 1, fontSize: 15, color: "#111827" },
	hint: { marginTop: 6, fontSize: 12, color: "#6B7280" },
	chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
	chip: { flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 11, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: "#E4E9F2", backgroundColor: "#F7F9FC" },
	chipText: { fontSize: 13, fontWeight: "600", color: "#374151" },
	footer: { paddingHorizontal: 16, paddingTop: 12, backgroundColor: "#F5F7FF", borderTopWidth: 1, borderTopColor: "#E5E7EB" },
	saveBtn: { flexDirection: "row", gap: 6, alignItems: "center", justifyContent: "center", borderRadius: 14, paddingVertical: 14, backgroundColor: PRIMARY },
	saveText: { fontSize: 15, fontWeight: "700", color: "#FFFFFF" },
});
