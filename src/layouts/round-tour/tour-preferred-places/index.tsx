import React, { useState } from "react";
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useNavigation } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { observer } from "mobx-react";
import { useStore } from "mobx-store-provider";

import AppStore from "../../../store/AppStore";
import { routeBusTypes } from "../../../app/routes-common";
import { getComfortClassStyle } from "../../../app/schedule-format";
import { PLACE_TAGS, PreferredPlace, placeErrorMessage, placeNameOf, placeTagOf, savePreferredPlaces } from "../../../app/preferred-places";

const PRIMARY = "#4F46E5";
const CLASSES = routeBusTypes.map((t) => t.name);

/** The open tour's preferred locations, in order of preference, with their comfort classes and tags. Admins change them here. */
const TourPreferredPlaces = (): React.ReactElement => {
	const appStore = useStore(AppStore);
	const navigation = useNavigation<any>();
	const insets = useSafeAreaInsets();
	const tour = appStore.tour;
	const isAdmin = appStore.user.isAdmin;
	const [saving, setSaving] = useState(false);
	// Shows only the locations with this tag or class; "" for all.
	const [filter, setFilter] = useState("");

	const all: PreferredPlace[] = (tour.preferredPlaces || []).slice();
	const shown = all.map((p, index) => ({ p, index }))
		.filter(({ p }) => !filter || (p.tags || []).includes(filter) || (p.comfortClasses || []).includes(filter));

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

	// Swaps with the next one shown, so the arrows also work while filtered.
	const onMove = (position: number, by: -1 | 1) => {
		const to = position + by;
		if (to < 0 || to >= shown.length) return;
		const next = all.slice();
		const a = shown[position].index, b = shown[to].index;
		[next[a], next[b]] = [next[b], next[a]];
		save(next);
	};

	const onRemove = (place: PreferredPlace) => Alert.alert("Remove this location?", `${placeNameOf(place)} will be taken off the preferred locations.`, [
		{ text: "Keep", style: "cancel" },
		{ text: "Remove", style: "destructive", onPress: () => save(all.filter((p) => p.id !== place.id)) },
	]);

	const openMap = (place: PreferredPlace) => navigation.navigate("LocationAdd", {
		readOnly: true, latitude: Number(place.latitude), longitude: Number(place.longitude), placeName: placeNameOf(place),
	});

	const filters = [
		...PLACE_TAGS.map((t) => ({ key: t.tag, icon: t.icon, count: all.filter((p) => (p.tags || []).includes(t.tag)).length })),
		...CLASSES.map((c) => ({ key: c, icon: getComfortClassStyle(c).icon, count: all.filter((p) => (p.comfortClasses || []).includes(c)).length })),
	].filter((f) => f.count > 0 || f.key === filter);

	return (
		<ScrollView style={styles.screen} contentContainerStyle={[styles.content, { paddingBottom: 24 + insets.bottom }]}>
			{!!tour.title && <Text style={styles.tourTitle}>{tour.title}</Text>}

			{filters.length > 0 && (
				<ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
					<TouchableOpacity style={[styles.filter, !filter && styles.filterActive]} onPress={() => setFilter("")} accessibilityRole="button" accessibilityState={{ selected: !filter }}>
						<Text style={[styles.filterText, !filter && styles.filterTextActive]}>All {all.length}</Text>
					</TouchableOpacity>
					{filters.map((f) => (
						<TouchableOpacity key={f.key} style={[styles.filter, filter === f.key && styles.filterActive]} onPress={() => setFilter(filter === f.key ? "" : f.key)}
							accessibilityRole="button" accessibilityState={{ selected: filter === f.key }}>
							<MaterialIcons name={f.icon} size={14} color={filter === f.key ? "#FFFFFF" : "#6B7280"} />
							<Text style={[styles.filterText, filter === f.key && styles.filterTextActive]}>{f.key} {f.count}</Text>
						</TouchableOpacity>
					))}
				</ScrollView>
			)}

			<View style={styles.card}>
				{shown.length === 0 ? (
					<View style={styles.empty}>
						<MaterialIcons name="place" size={30} color="#A5B4FC" />
						<Text style={styles.emptyText}>{filter ? `No preferred locations for ${filter}.` : "No preferred locations yet. Add hotels, restaurants and places to visit."}</Text>
					</View>
				) : shown.map(({ p }, position) => (
					<View key={p.id} style={[styles.row, position > 0 && styles.rowBorder]}>
						<View style={styles.rank}><Text style={styles.rankText}>{position + 1}</Text></View>
						<TouchableOpacity style={styles.body} activeOpacity={0.7} disabled={!isAdmin}
							onPress={() => navigation.navigate("TourPreferredPlace", { placeId: p.id })} accessibilityRole={isAdmin ? "button" : "text"}>
							<Text style={styles.name} numberOfLines={1}>{placeNameOf(p)}</Text>
							<TouchableOpacity style={styles.placeRow} hitSlop={6} onPress={() => openMap(p)} accessibilityRole="button" accessibilityLabel={`Show ${placeNameOf(p)} on the map`}>
								<MaterialIcons name="location-on" size={13} color={PRIMARY} />
								<Text style={styles.place} numberOfLines={1}>{p.place || "On the map"}</Text>
							</TouchableOpacity>
							{(p.tags || []).length + (p.comfortClasses || []).length > 0 ? (
								<View style={styles.chips}>
									{(p.tags || []).map((tag) => {
										const t = placeTagOf(tag);
										return (
											<View key={tag} style={[styles.chip, { backgroundColor: t.bg }]}>
												<MaterialIcons name={t.icon} size={11} color={t.color} />
												<Text style={[styles.chipText, { color: t.color }]}>{tag}</Text>
											</View>
										);
									})}
									{(p.comfortClasses || []).map((c) => {
										const cs = getComfortClassStyle(c);
										return (
											<View key={c} style={[styles.chip, { backgroundColor: cs.bg, borderColor: cs.border, borderWidth: 1 }]}>
												<Text style={[styles.chipText, { color: cs.fg }]}>{c}</Text>
											</View>
										);
									})}
								</View>
							) : isAdmin ? <Text style={styles.untagged}>No tags yet. Tap to add them.</Text> : null}
							{p.note ? <Text style={styles.note}>{p.note}</Text> : null}
						</TouchableOpacity>
						{isAdmin ? (
							<View style={styles.actions}>
								<TouchableOpacity hitSlop={4} style={styles.move} disabled={position === 0 || saving} onPress={() => onMove(position, -1)} accessibilityRole="button" accessibilityLabel={`Move ${placeNameOf(p)} up`}>
									<MaterialIcons name="keyboard-arrow-up" size={22} color={position === 0 ? "#E5E7EB" : PRIMARY} />
								</TouchableOpacity>
								<TouchableOpacity hitSlop={4} style={styles.move} disabled={position === shown.length - 1 || saving} onPress={() => onMove(position, 1)} accessibilityRole="button" accessibilityLabel={`Move ${placeNameOf(p)} down`}>
									<MaterialIcons name="keyboard-arrow-down" size={22} color={position === shown.length - 1 ? "#E5E7EB" : PRIMARY} />
								</TouchableOpacity>
								<TouchableOpacity hitSlop={4} style={styles.move} disabled={saving} onPress={() => onRemove(p)} accessibilityRole="button" accessibilityLabel={`Remove ${placeNameOf(p)}`}>
									<MaterialIcons name="close" size={16} color="#9CA3AF" />
								</TouchableOpacity>
							</View>
						) : null}
					</View>
				))}
				{isAdmin ? (
					<TouchableOpacity style={styles.add} activeOpacity={0.8} disabled={saving}
						onPress={() => navigation.navigate("TourPreferredPlace", {})} accessibilityRole="button">
						{saving ? <ActivityIndicator color={PRIMARY} /> : (
							<>
								<MaterialIcons name="add-location-alt" size={18} color={PRIMARY} />
								<Text style={styles.addText}>Add a location</Text>
							</>
						)}
					</TouchableOpacity>
				) : null}
			</View>
			{shown.length > 1 ? <Text style={styles.hint}>Numbers show the order of preference, 1 is wanted most. Use the arrows to change it.</Text> : null}
		</ScrollView>
	);
};

export default observer(TourPreferredPlaces);

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: "#F5F7FF" },
	content: { padding: 16 },
	tourTitle: { marginBottom: 10, marginLeft: 4, fontSize: 12, fontWeight: "700", color: "#6B7280", letterSpacing: 0.8, textTransform: "uppercase" },
	filters: { gap: 8, paddingBottom: 12 },
	filter: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, borderWidth: 1, borderColor: "#E4E9F2", backgroundColor: "#FFFFFF" },
	filterActive: { backgroundColor: PRIMARY, borderColor: PRIMARY },
	filterText: { fontSize: 12, fontWeight: "700", color: "#374151" },
	filterTextActive: { color: "#FFFFFF" },
	card: { backgroundColor: "#FFFFFF", borderRadius: 16, padding: 14, borderWidth: 1, borderColor: "#EEF0F5" },
	empty: { alignItems: "center", gap: 8, paddingVertical: 14 },
	emptyText: { fontSize: 13, color: "#6B7280", textAlign: "center" },
	row: { flexDirection: "row", alignItems: "flex-start", paddingVertical: 10 },
	rowBorder: { borderTopWidth: 1, borderTopColor: "#F3F4F6" },
	rank: { width: 26, height: 26, borderRadius: 13, backgroundColor: "#EEF2FF", alignItems: "center", justifyContent: "center", marginTop: 1 },
	rankText: { fontSize: 12, fontWeight: "800", color: PRIMARY },
	body: { flex: 1, marginLeft: 10 },
	name: { fontSize: 15, fontWeight: "700", color: "#1E1B4B" },
	placeRow: { flexDirection: "row", alignItems: "center", gap: 2, marginTop: 2, alignSelf: "flex-start" },
	place: { flexShrink: 1, fontSize: 12, color: PRIMARY },
	chips: { flexDirection: "row", flexWrap: "wrap", gap: 5, marginTop: 6 },
	chip: { flexDirection: "row", alignItems: "center", gap: 3, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 999 },
	chipText: { fontSize: 11, fontWeight: "700" },
	untagged: { marginTop: 4, fontSize: 12, color: "#9CA3AF" },
	note: { marginTop: 4, fontSize: 12, lineHeight: 17, color: "#6B7280" },
	actions: { flexDirection: "row", alignItems: "center" },
	move: { width: 28, height: 30, alignItems: "center", justifyContent: "center" },
	add: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, marginTop: 8, height: 44, borderRadius: 12, borderWidth: 1.5, borderStyle: "dashed", borderColor: "#A5B4FC", backgroundColor: "#F5F7FF" },
	addText: { fontSize: 14, fontWeight: "700", color: PRIMARY },
	hint: { marginTop: 8, marginLeft: 4, fontSize: 12, color: "#6B7280" },
});
