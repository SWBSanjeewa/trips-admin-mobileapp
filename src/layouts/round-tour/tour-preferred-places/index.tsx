import React, { useState } from "react";
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useNavigation, useRoute } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { observer } from "mobx-react";
import { useStore } from "mobx-store-provider";

import AppStore from "../../../store/AppStore";
import { getComfortClassStyle } from "../../../app/schedule-format";
import { PreferredPlace, placeErrorMessage, placeKindOf, placeNameOf, savePreferredPlaces } from "../../../app/preferred-places";

const PRIMARY = "#4F46E5";

/** The open tour's preferred places of one kind (night stay, breakfast, lunch) for one comfort class. Admins change them here. */
const TourPreferredPlaces = (): React.ReactElement => {
	const appStore = useStore(AppStore);
	const navigation = useNavigation<any>();
	const insets = useSafeAreaInsets();
	const { kind, comfortClass } = (useRoute().params as any) || {};
	const kindInfo = placeKindOf(kind);
	const classStyle = getComfortClassStyle(comfortClass);
	const tour = appStore.tour;
	const isAdmin = appStore.user.isAdmin;
	const [saving, setSaving] = useState(false);

	const all: PreferredPlace[] = (tour.preferredPlaces || []).slice();
	const places = all.map((p, index) => ({ p, index })).filter(({ p }) => p.kind === kind && p.comfortClass === comfortClass);

	const save = async (next: PreferredPlace[]) => {
		if (saving) return;
		setSaving(true);
		try {
			await savePreferredPlaces(tour.id, next, appStore.user.accessToken);
			tour.setPreferredPlaces(next);
		} catch (err) {
			console.log(err);
			Alert.alert("Not saved", placeErrorMessage(err));
		} finally {
			setSaving(false);
		}
	};

	// Swaps with the next place of the same kind and class: each list has its own order.
	const onMove = (position: number, by: -1 | 1) => {
		const to = position + by;
		if (to < 0 || to >= places.length) return;
		const next = all.slice();
		const a = places[position].index, b = places[to].index;
		[next[a], next[b]] = [next[b], next[a]];
		save(next);
	};

	const onRemove = (place: PreferredPlace) => Alert.alert("Remove this place?", `${placeNameOf(place)} will be taken off the ${comfortClass} ${kindInfo.title.toLowerCase()} list.`, [
		{ text: "Keep", style: "cancel" },
		{ text: "Remove", style: "destructive", onPress: () => save(all.filter((p) => p.id !== place.id)) },
	]);

	const openMap = (place: PreferredPlace) => navigation.navigate("LocationAdd", {
		readOnly: true, latitude: Number(place.latitude), longitude: Number(place.longitude), placeName: placeNameOf(place),
	});

	return (
		<ScrollView style={styles.screen} contentContainerStyle={[styles.content, { paddingBottom: 24 + insets.bottom }]}>
			<View style={[styles.classCard, { backgroundColor: classStyle.bg, borderColor: classStyle.border }]}>
				<View style={[styles.classIcon, { borderColor: classStyle.border }]}>
					<MaterialIcons name={kindInfo.icon} size={22} color={classStyle.fg} />
				</View>
				<View style={{ flex: 1 }}>
					<Text style={[styles.className, { color: classStyle.fg }]}>{kindInfo.title}</Text>
					<Text style={styles.classDetails}>For {comfortClass} schedules{tour.title ? ` of ${tour.title}` : ""}</Text>
				</View>
				{saving ? <ActivityIndicator color={classStyle.fg} /> : <Text style={[styles.classCount, { color: classStyle.fg }]}>{places.length}</Text>}
			</View>

			<View style={styles.card}>
				{places.length === 0 ? (
					<View style={styles.empty}>
						<MaterialIcons name={kindInfo.icon} size={30} color="#A5B4FC" />
						<Text style={styles.emptyText}>No preferred {kindInfo.title.toLowerCase()} places for {comfortClass} yet.</Text>
					</View>
				) : places.map(({ p }, position) => (
					<View key={p.id} style={[styles.row, position > 0 && styles.rowBorder]}>
						<View style={styles.rank}><Text style={styles.rankText}>{position + 1}</Text></View>
						<TouchableOpacity style={styles.body} activeOpacity={0.7} disabled={!isAdmin}
							onPress={() => navigation.navigate("TourPreferredPlace", { kind, comfortClass, placeId: p.id })} accessibilityRole={isAdmin ? "button" : "text"}>
							<Text style={styles.name} numberOfLines={1}>{placeNameOf(p)}</Text>
							<TouchableOpacity style={styles.placeRow} hitSlop={6} onPress={() => openMap(p)} accessibilityRole="button" accessibilityLabel={`Show ${placeNameOf(p)} on the map`}>
								<MaterialIcons name="location-on" size={13} color={PRIMARY} />
								<Text style={styles.place} numberOfLines={1}>{p.place || "On the map"}</Text>
							</TouchableOpacity>
							{p.note ? <Text style={styles.note}>{p.note}</Text> : null}
						</TouchableOpacity>
						{isAdmin ? (
							<>
								<TouchableOpacity hitSlop={6} style={styles.move} disabled={position === 0 || saving} onPress={() => onMove(position, -1)} accessibilityRole="button" accessibilityLabel={`Move ${placeNameOf(p)} up`}>
									<MaterialIcons name="keyboard-arrow-up" size={22} color={position === 0 ? "#E5E7EB" : PRIMARY} />
								</TouchableOpacity>
								<TouchableOpacity hitSlop={6} style={styles.move} disabled={position === places.length - 1 || saving} onPress={() => onMove(position, 1)} accessibilityRole="button" accessibilityLabel={`Move ${placeNameOf(p)} down`}>
									<MaterialIcons name="keyboard-arrow-down" size={22} color={position === places.length - 1 ? "#E5E7EB" : PRIMARY} />
								</TouchableOpacity>
								<TouchableOpacity hitSlop={8} style={styles.move} disabled={saving} onPress={() => onRemove(p)} accessibilityRole="button" accessibilityLabel={`Remove ${placeNameOf(p)}`}>
									<MaterialIcons name="close" size={16} color="#9CA3AF" />
								</TouchableOpacity>
							</>
						) : null}
					</View>
				))}
				{isAdmin ? (
					<TouchableOpacity style={styles.add} activeOpacity={0.8} disabled={saving}
						onPress={() => navigation.navigate("TourPreferredPlace", { kind, comfortClass })} accessibilityRole="button">
						<MaterialIcons name="add" size={18} color={PRIMARY} />
						<Text style={styles.addText}>Add a place</Text>
					</TouchableOpacity>
				) : null}
			</View>
			{places.length > 1 ? <Text style={styles.hint}>Numbers show the order of preference, 1 is wanted most. Use the arrows to change it.</Text> : null}
		</ScrollView>
	);
};

export default observer(TourPreferredPlaces);

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: "#F5F7FF" },
	content: { padding: 16 },
	classCard: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: 16, borderWidth: 1, marginBottom: 14 },
	classIcon: { width: 42, height: 42, borderRadius: 21, borderWidth: 1, backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center" },
	className: { fontSize: 17, fontWeight: "800" },
	classDetails: { marginTop: 2, fontSize: 12, color: "#4B5563" },
	classCount: { fontSize: 20, fontWeight: "800" },
	card: { backgroundColor: "#FFFFFF", borderRadius: 16, padding: 14, borderWidth: 1, borderColor: "#EEF0F5" },
	empty: { alignItems: "center", gap: 8, paddingVertical: 14 },
	emptyText: { fontSize: 13, color: "#6B7280", textAlign: "center" },
	row: { flexDirection: "row", alignItems: "center", paddingVertical: 10 },
	rowBorder: { borderTopWidth: 1, borderTopColor: "#F3F4F6" },
	rank: { width: 26, height: 26, borderRadius: 13, backgroundColor: "#EEF2FF", alignItems: "center", justifyContent: "center" },
	rankText: { fontSize: 12, fontWeight: "800", color: PRIMARY },
	body: { flex: 1, marginLeft: 10 },
	name: { fontSize: 15, fontWeight: "700", color: "#1E1B4B" },
	placeRow: { flexDirection: "row", alignItems: "center", gap: 2, marginTop: 2, alignSelf: "flex-start" },
	place: { flexShrink: 1, fontSize: 12, color: PRIMARY },
	note: { marginTop: 3, fontSize: 12, lineHeight: 17, color: "#6B7280" },
	move: { width: 30, height: 30, alignItems: "center", justifyContent: "center" },
	add: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4, marginTop: 8, height: 44, borderRadius: 12, borderWidth: 1.5, borderStyle: "dashed", borderColor: "#A5B4FC", backgroundColor: "#F5F7FF" },
	addText: { fontSize: 14, fontWeight: "700", color: PRIMARY },
	hint: { marginTop: 8, marginLeft: 4, fontSize: 12, color: "#6B7280" },
});
