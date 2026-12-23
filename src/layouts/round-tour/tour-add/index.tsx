import React, { useRef, useState } from "react";
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { GooglePlacesAutocomplete } from "react-native-google-places-autocomplete";
import axios from "axios";
import { observer } from "mobx-react";
import { useStore } from "mobx-store-provider";

import AppStore from "../../../store/AppStore";
import { tourTags } from "../../../app/routes-common";
import { BASE_URL } from "../../../config";

const PRIMARY = "#4F46E5";
const GOOGLE_PLACES_KEY = "AIzaSyDmFlx79dIq9lzTupQGttpE8m8eQ5ZS5yA";
const DAY_OPTIONS = Array.from({ length: 10 }, (_, i) => String(i + 1));
const MAX_TITLE = 120;
const client = axios.create({ baseURL: BASE_URL, timeout: 30000 });

type Place = { place: string; latitude: number; longitude: number };

/** For admins: a new round tour with its title, route, length and tags. Photos, vehicles and the rest are added on Edit Tour. */
const TourAdd = ({ navigation }: any): React.ReactElement => {
	const appStore = useStore(AppStore);
	const insets = useSafeAreaInsets();
	const refAutoComplete = useRef<any>(null);

	const [title, setTitle] = useState("");
	const [places, setPlaces] = useState<Place[]>([]);
	// The place the next one is added after; -1 adds at the end.
	const [selectedPlace, setSelectedPlace] = useState(-1);
	const [noOfDays, setNoOfDays] = useState("1");
	const [tags, setTags] = useState<string[]>([]);
	const [remarks, setRemarks] = useState("");
	const [errors, setErrors] = useState<{ title?: string; places?: string }>({});
	const [creating, setCreating] = useState(false);

	const onPlacePicked = (data: any, details: any) => {
		const name = (data?.description || data?.structured_formatting?.main_text || "").split(",")[0].trim();
		const position = details?.geometry?.location;
		refAutoComplete.current?.setAddressText("");
		if (!name) return;
		if (!position) {
			Alert.alert("Couldn't add this place", "Its map position didn't load. Please search for it again.");
			return;
		}
		const place = { place: name, latitude: Number(position.lat), longitude: Number(position.lng) };
		const at = selectedPlace >= 0 && selectedPlace < places.length ? selectedPlace + 1 : places.length;
		setPlaces([...places.slice(0, at), place, ...places.slice(at)]);
		setSelectedPlace(-1);
		setErrors((e) => ({ ...e, places: undefined }));
	};

	const removePlace = (index: number) => {
		setPlaces(places.filter((_, i) => i !== index));
		setSelectedPlace(-1);
	};

	const movePlace = (index: number, by: number) => {
		const to = index + by;
		if (to < 0 || to >= places.length) return;
		const next = places.slice();
		[next[index], next[to]] = [next[to], next[index]];
		setPlaces(next);
		setSelectedPlace(selectedPlace === index ? to : selectedPlace);
	};

	const toggleTag = (tag: string) => setTags(tags.includes(tag) ? tags.filter((t) => t !== tag) : [...tags, tag]);

	const onCreatePress = async () => {
		const found: typeof errors = {};
		if (!title.trim()) found.title = "Give the tour a title";
		if (places.length < 2) found.places = "Add at least two places: where it starts and where it goes";
		setErrors(found);
		if (found.title || found.places) return;
		setCreating(true);
		try {
			const { data } = await client.post("/tours/create", {
				title: title.trim(),
				stoppingsPlaces: places.map((p) => ({ place: p.place, latitude: String(p.latitude), longitude: String(p.longitude) })),
				noOfDays,
				tags,
				remarks: remarks.trim(),
			}, { headers: { Accept: "application/json", token: appStore.user.accessToken } });
			if (data?.success !== "true" || !data.id) throw new Error(data?.message || "The tour wasn't added");
			// The list reloads with the new tour, which then opens so photos and the rest can be added.
			navigation.navigate("TourList", { reload: true });
			navigation.navigate("TourDetails", { id: data.id });
		} catch (err: any) {
			console.log("Could not add the tour", err);
			Alert.alert("Not added", err?.response?.data?.message || err?.message || "Please check your connection and try again.");
		} finally {
			setCreating(false);
		}
	};

	return (
		<KeyboardAvoidingView style={styles.container} behavior={Platform.OS === "ios" ? "padding" : undefined}>
			<ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>

				<View style={styles.intro}>
					<MaterialIcons name="info-outline" size={16} color="#6B7280" />
					<Text style={styles.introText}>Photos, preferred vehicles and locations, and schedules are added once the tour is created.</Text>
				</View>

				{/* Title */}
				<Text style={styles.sectionTitle}>TITLE</Text>
				<View style={styles.card}>
					<View style={[styles.inputBox, !!errors.title && styles.inputBoxError]}>
						<MaterialIcons name="title" size={18} color={PRIMARY} />
						<TextInput
							style={styles.input}
							value={title}
							onChangeText={(text) => { setTitle(text); if (text.trim()) setErrors((e) => ({ ...e, title: undefined })); }}
							placeholder="Colombo to Nallathanniya – Sri Pada"
							placeholderTextColor="#9CA3AF"
							maxLength={MAX_TITLE}
							selectionColor={PRIMARY}
							cursorColor={PRIMARY}
							accessibilityLabel="Title"
						/>
					</View>
					{errors.title ? <Text style={styles.errorText}>{errors.title}</Text> : null}
				</View>

				{/* Route */}
				<View style={styles.sectionRow}>
					<Text style={styles.sectionTitle}>ROUTE</Text>
					{places.length ? <Text style={styles.sectionCount}>{places.length}</Text> : null}
				</View>
				<View style={styles.card}>
					{places.length ? (
						<View style={styles.timeline}>
							{places.map((place, index) => {
								const first = index === 0, last = index === places.length - 1;
								const active = index === selectedPlace;
								return (
									<TouchableOpacity
										key={`${place.place}_${index}`}
										style={[styles.placeRow, active && styles.placeRowActive]}
										activeOpacity={0.7}
										onPress={() => setSelectedPlace(active ? -1 : index)}
										accessibilityRole="button"
										accessibilityState={{ selected: active }}
										accessibilityHint="Adds the next place after this one">
										<View style={styles.rail}>
											{!first ? <View style={styles.railTop} /> : null}
											<View style={[styles.dot, first && styles.dotStart, last && !first && styles.dotEnd]} />
											{!last ? <View style={styles.railBottom} /> : null}
										</View>
										<View style={{ flex: 1, marginLeft: 6 }}>
											<Text style={[styles.placeName, (first || last) && { fontWeight: "700" }]} numberOfLines={1}>{place.place}</Text>
											{first || last ? <Text style={styles.placeMeta}>{first ? "Start" : "End"}</Text> : null}
										</View>
										{active ? (
											<View style={styles.insertPill}>
												<MaterialIcons name="subdirectory-arrow-right" size={12} color={PRIMARY} />
												<Text style={styles.insertPillText}>Insert after</Text>
											</View>
										) : null}
										<TouchableOpacity hitSlop={6} style={styles.iconBtn} disabled={first} onPress={() => movePlace(index, -1)}
											accessibilityRole="button" accessibilityLabel={`Move ${place.place} up`}>
											<MaterialIcons name="keyboard-arrow-up" size={20} color={first ? "#E5E7EB" : "#6B7280"} />
										</TouchableOpacity>
										<TouchableOpacity hitSlop={6} style={styles.iconBtn} disabled={last} onPress={() => movePlace(index, 1)}
											accessibilityRole="button" accessibilityLabel={`Move ${place.place} down`}>
											<MaterialIcons name="keyboard-arrow-down" size={20} color={last ? "#E5E7EB" : "#6B7280"} />
										</TouchableOpacity>
										<TouchableOpacity hitSlop={6} style={styles.iconBtn} onPress={() => removePlace(index)}
											accessibilityRole="button" accessibilityLabel={`Remove ${place.place}`}>
											<MaterialIcons name="close" size={18} color="#9CA3AF" />
										</TouchableOpacity>
									</TouchableOpacity>
								);
							})}
						</View>
					) : (
						<View style={styles.placesEmpty}>
							<MaterialIcons name="route" size={20} color="#A5B4FC" />
							<Text style={styles.placesEmptyText}>Search the places the tour goes to, in order, starting where it leaves from.</Text>
						</View>
					)}
					<GooglePlacesAutocomplete
						ref={refAutoComplete}
						placeholder={places[selectedPlace] ? `Add a place after ${places[selectedPlace].place}` : places.length ? "Add the next place" : "Where does it start?"}
						minLength={2}
						debounce={200}
						timeout={20000}
						fetchDetails
						predefinedPlaces={[]}
						keyboardShouldPersistTaps="handled"
						enablePoweredByContainer={false}
						onPress={onPlacePicked}
						onFail={(error) => console.log(error)}
						query={{ key: GOOGLE_PLACES_KEY, language: "en", components: "country:lk" }}
						textInputProps={{ selectionColor: PRIMARY, cursorColor: PRIMARY, placeholderTextColor: "#9CA3AF" }}
						renderLeftButton={() => (
							<View style={styles.placesIcon}><MaterialIcons name="add-location-alt" size={18} color={PRIMARY} /></View>
						)}
						renderRow={(rowData) => {
							const sub = rowData.structured_formatting?.secondary_text || "";
							const i = sub.lastIndexOf(",");
							return (
								<View style={styles.resultRow}>
									<MaterialIcons name="place" size={16} color={PRIMARY} />
									<View style={{ flex: 1, marginLeft: 8 }}>
										<Text style={styles.resultTitle} numberOfLines={1}>{rowData.structured_formatting?.main_text}</Text>
										{sub ? <Text style={styles.resultSub} numberOfLines={1}>{i > 0 ? sub.slice(0, i) : sub}</Text> : null}
									</View>
								</View>
							);
						}}
						styles={{
							container: { flex: 0 },
							textInputContainer: { backgroundColor: "#F7F9FC", borderRadius: 10, borderWidth: 1, borderColor: errors.places ? "#FCA5A5" : "#E4E9F2", alignItems: "center" },
							textInput: { height: 44, marginBottom: 0, backgroundColor: "transparent", fontSize: 14, color: "#111827", paddingLeft: 0 },
							listView: { backgroundColor: "#fff", borderRadius: 12, marginTop: 6, borderWidth: 1, borderColor: "#EEF0F5" },
							row: { paddingVertical: 10, paddingHorizontal: 12 },
							separator: { height: 1, backgroundColor: "#F3F4F6" },
						}} />
					{errors.places ? <Text style={styles.errorText}>{errors.places}</Text>
						: places.length > 1 ? <Text style={styles.hint}>Tap a place to add the next one after it. Use the arrows to change the order.</Text> : null}
				</View>

				{/* Days and tags */}
				<Text style={styles.sectionTitle}>DETAILS</Text>
				<View style={styles.card}>
					<Text style={styles.fieldLabel}>Number of days</Text>
					<View style={styles.chips}>
						{DAY_OPTIONS.map((d) => (
							<TouchableOpacity key={d} style={[styles.dayChip, d === noOfDays && styles.dayChipActive]} onPress={() => setNoOfDays(d)}
								accessibilityRole="radio" accessibilityState={{ selected: d === noOfDays }} accessibilityLabel={`${d} ${d === "1" ? "day" : "days"}`}>
								<Text style={[styles.dayChipText, d === noOfDays && { color: "#FFFFFF" }]}>{d}</Text>
							</TouchableOpacity>
						))}
					</View>
					<Text style={styles.hint}>{noOfDays === "1" ? "A day trip" : `${noOfDays} days, ${Number(noOfDays) - 1} ${noOfDays === "2" ? "night" : "nights"}`}</Text>

					<Text style={[styles.fieldLabel, { marginTop: 18 }]}>Tags</Text>
					<View style={styles.chips}>
						{tourTags.map(({ key, value }) => {
							const on = tags.includes(key);
							return (
								<TouchableOpacity key={key} style={[styles.tagChip, on && styles.tagChipActive]} onPress={() => toggleTag(key)}
									accessibilityRole="checkbox" accessibilityState={{ checked: on }}>
									{on ? <MaterialIcons name="check" size={14} color={PRIMARY} /> : null}
									<Text style={[styles.tagChipText, on && { color: PRIMARY }]}>{value}</Text>
								</TouchableOpacity>
							);
						})}
					</View>

					<Text style={[styles.fieldLabel, { marginTop: 18 }]}>Remarks <Text style={styles.optional}>(optional)</Text></Text>
					<TextInput
						style={styles.remarks}
						value={remarks}
						onChangeText={setRemarks}
						placeholder="Anything travellers should know"
						placeholderTextColor="#9CA3AF"
						multiline
						maxLength={1000}
						selectionColor={PRIMARY}
						cursorColor={PRIMARY}
						accessibilityLabel="Remarks"
					/>
				</View>
			</ScrollView>

			<View style={[styles.footer, { paddingBottom: 12 + insets.bottom }]}>
				<TouchableOpacity style={[styles.primaryBtn, creating && { opacity: 0.7 }]} onPress={onCreatePress} disabled={creating} activeOpacity={0.85}
					accessibilityRole="button" accessibilityLabel="Create tour">
					{creating ? <ActivityIndicator color="#FFFFFF" /> : (
						<>
							<MaterialIcons name="add-circle-outline" size={20} color="#FFFFFF" />
							<Text style={styles.primaryBtnText}>Create Tour</Text>
						</>
					)}
				</TouchableOpacity>
			</View>
		</KeyboardAvoidingView>
	);
};

const styles = StyleSheet.create({
	container: { flex: 1, backgroundColor: "#F5F7FF" },
	content: { padding: 16, paddingBottom: 24 },
	intro: { flexDirection: "row", alignItems: "flex-start", gap: 6, paddingHorizontal: 4 },
	introText: { flex: 1, fontSize: 12, lineHeight: 17, color: "#6B7280" },

	sectionRow: { flexDirection: "row", alignItems: "center" },
	sectionTitle: { marginTop: 18, marginBottom: 8, marginLeft: 4, fontSize: 12, fontWeight: "700", color: "#6B7280", letterSpacing: 0.8 },
	sectionCount: { marginTop: 10, marginLeft: 8, fontSize: 11, fontWeight: "800", color: PRIMARY, backgroundColor: "#EEF2FF", borderRadius: 999, paddingHorizontal: 8, paddingVertical: 1, overflow: "hidden" },
	card: {
		backgroundColor: "#fff", borderRadius: 18, padding: 16,
		shadowColor: "#312E81", shadowOpacity: 0.08, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 3,
	},

	inputBox: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: "#F7F9FC", borderRadius: 10, borderWidth: 1, borderColor: "#E4E9F2", paddingHorizontal: 12 },
	inputBoxError: { borderColor: "#FCA5A5" },
	input: { flex: 1, height: 46, fontSize: 15, color: "#111827" },
	errorText: { marginTop: 6, fontSize: 12, color: "#DC2626" },
	hint: { marginTop: 8, fontSize: 12, color: "#6B7280" },

	placesEmpty: { flexDirection: "row", alignItems: "center", gap: 8, paddingBottom: 12 },
	placesEmptyText: { flex: 1, fontSize: 13, lineHeight: 18, color: "#6B7280" },
	timeline: { marginBottom: 12 },
	placeRow: { flexDirection: "row", alignItems: "center", minHeight: 48, borderRadius: 10, paddingRight: 2 },
	placeRowActive: { backgroundColor: "#EEF2FF" },
	rail: { width: 28, alignSelf: "stretch", alignItems: "center", justifyContent: "center" },
	railTop: { position: "absolute", top: 0, bottom: "50%", width: 2, backgroundColor: "#E0E7FF" },
	railBottom: { position: "absolute", top: "50%", bottom: 0, width: 2, backgroundColor: "#E0E7FF" },
	dot: { width: 12, height: 12, borderRadius: 6, borderWidth: 3, borderColor: PRIMARY, backgroundColor: "#fff" },
	dotStart: { borderColor: "#16A34A", backgroundColor: "#16A34A" },
	dotEnd: { borderColor: "#DC2626", backgroundColor: "#DC2626" },
	placeName: { fontSize: 14, fontWeight: "500", color: "#1E1B4B" },
	placeMeta: { fontSize: 11, color: "#6B7280", marginTop: 1 },
	insertPill: { flexDirection: "row", alignItems: "center", gap: 2, backgroundColor: "#fff", borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, marginRight: 4 },
	insertPillText: { fontSize: 11, fontWeight: "700", color: PRIMARY },
	iconBtn: { width: 28, height: 32, alignItems: "center", justifyContent: "center" },
	placesIcon: { height: 44, width: 36, alignItems: "center", justifyContent: "center" },
	// flex: 1 so the text column gets the row's width; otherwise the titles collapse to zero width.
	resultRow: { flex: 1, flexDirection: "row", alignItems: "center" },
	resultTitle: { fontSize: 14, fontWeight: "600", color: "#1E1B4B" },
	resultSub: { fontSize: 12, color: "#6B7280", marginTop: 1 },

	fieldLabel: { marginBottom: 10, fontSize: 13, fontWeight: "600", color: "#374151" },
	optional: { fontWeight: "400", color: "#9CA3AF" },
	chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
	dayChip: { minWidth: 42, height: 42, borderRadius: 12, paddingHorizontal: 8, borderWidth: 1, borderColor: "#E4E9F2", backgroundColor: "#F7F9FC", alignItems: "center", justifyContent: "center" },
	dayChipActive: { borderColor: PRIMARY, backgroundColor: PRIMARY },
	dayChipText: { fontSize: 14, fontWeight: "700", color: "#374151" },
	tagChip: { flexDirection: "row", alignItems: "center", gap: 5, borderRadius: 999, borderWidth: 1, borderColor: "#E4E9F2", backgroundColor: "#F7F9FC", paddingHorizontal: 12, paddingVertical: 9 },
	tagChipActive: { borderColor: PRIMARY, backgroundColor: "#EEF2FF" },
	tagChipText: { fontSize: 13, fontWeight: "600", color: "#374151" },
	remarks: { minHeight: 90, maxHeight: 180, borderWidth: 1, borderColor: "#E4E9F2", borderRadius: 10, padding: 12, fontSize: 14, color: "#111827", backgroundColor: "#F7F9FC", textAlignVertical: "top" },

	footer: { paddingHorizontal: 16, paddingTop: 12, backgroundColor: "#F5F7FF", borderTopWidth: 1, borderTopColor: "#E5E7EB" },
	primaryBtn: { flexDirection: "row", gap: 8, alignItems: "center", justifyContent: "center", backgroundColor: PRIMARY, borderRadius: 14, minHeight: 52 },
	primaryBtnText: { color: "#fff", fontSize: 16, fontWeight: "700" },
});

export default observer(TourAdd);
