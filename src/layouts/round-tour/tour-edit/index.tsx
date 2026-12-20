import React, { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { observer } from "mobx-react";
import { useStore } from "mobx-store-provider";
import axios from "axios";
import RBSheet from "react-native-raw-bottom-sheet";
import * as ImagePicker from "expo-image-picker";
import * as ImageManipulator from "expo-image-manipulator";
import { Image } from "expo-image";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { GooglePlacesAutocomplete } from "react-native-google-places-autocomplete";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import AppStore from "../../../store/AppStore";
import { tourTags } from "../../../app/routes-common";
import { getSeatLayoutCapacity } from "../../../app/seat-layout-capacity";
import { SeatLayoutSelectDropdown, seatLayoutKey } from "../../../components/seat-layout-select-dropdown.component";
import { BASE_URL } from "../../../config";

const PRIMARY = "#4F46E5";
const GOOGLE_PLACES_KEY = "AIzaSyDmFlx79dIq9lzTupQGttpE8m8eQ5ZS5yA";
const PHOTO_UPLOAD_TIMEOUT = 120000;
const DAY_OPTIONS = Array.from({ length: 10 }, (_, i) => String(i + 1));
const client = axios.create({ baseURL: BASE_URL, timeout: 30000 });

type Field = "title" | "noOfDays" | "tags" | "seatLayout" | "places" | "photos";

const errorMessage = (err: any): string => {
	if (err?.response) return err.response.data?.message || `The server returned an error (${err.response.status}).`;
	if (err?.request) return "Please check your connection and try again.";
	return err?.message || "Please try again.";
};

/** Edits a tour in place: each change is saved on its own, and only shown once the server accepts it. */
const TourEdit = ({ navigation }): React.ReactElement => {

	const appStore = useStore(AppStore);
	const tour = appStore.tour;
	const insets = useSafeAreaInsets();

	const [tourId] = useState<string>(tour.id);
	// The store is reused for other tours, so a slow response must not land on the wrong one.
	const isSameTour = () => tour.id === tourId;

	const [states, setStates] = useState<Partial<Record<Field, "saving" | "saved">>>({});
	const [layouts, setLayouts] = useState<any[] | null>(null);
	const [layoutsFailed, setLayoutsFailed] = useState(false);
	const [selectedPlace, setSelectedPlace] = useState(-1);
	// Photos just uploaded are shown from the phone: the server may still be writing the file.
	const [localPhotos, setLocalPhotos] = useState<Record<string, string>>({});
	const [failedPhotos, setFailedPhotos] = useState<string[]>([]);

	const refTitleSheet = useRef<any>(null);
	const refAutoComplete = useRef<any>(null);
	const [titleValue, setTitleValue] = useState("");
	const [titleError, setTitleError] = useState("");

	const config = () => ({ headers: { Accept: "application/json", token: appStore.user.accessToken } });

	// ---------- saving ----------

	const busy = useRef<Partial<Record<Field, boolean>>>({});
	const save = async (field: Field, request: () => Promise<any>, apply: () => void): Promise<boolean> => {
		if (busy.current[field] || !isSameTour()) return false;
		busy.current[field] = true;
		setStates((prev) => ({ ...prev, [field]: "saving" }));
		try {
			const response = await request();
			if (response.data?.success !== "true") throw new Error(response.data?.message || "The server refused the change");
			if (isSameTour()) apply();
			setStates((prev) => ({ ...prev, [field]: "saved" }));
			setTimeout(() => setStates((prev) => (prev[field] === "saved" ? { ...prev, [field]: undefined } : prev)), 1800);
			return true;
		} catch (err: any) {
			console.log(err);
			setStates((prev) => ({ ...prev, [field]: undefined }));
			Alert.alert("Not saved", errorMessage(err));
			return false;
		} finally {
			busy.current[field] = false;
		}
	};
	const put = (path: string, body: any = {}) => client.put(`/tours/${tourId}/${path}`, body, config());

	// ---------- details ----------

	const onEditTitle = () => {
		setTitleValue(tour.title);
		setTitleError("");
		refTitleSheet.current?.open();
	};

	const onSaveTitle = async () => {
		const title = titleValue.trim();
		if (!title) { setTitleError("Title can't be empty"); return; }
		if (title === tour.title || await save("title", () => put(`title/${encodeURIComponent(title)}`), () => tour.setTitle(title))) {
			refTitleSheet.current?.close();
		}
	};

	const onDaysPress = (days: string) => {
		if (days !== tour.noOfDays) save("noOfDays", () => put(`noOfDays/${days}`), () => tour.setNoOfDays(days));
	};

	const tags: string[] = tour.tags.slice();
	// Keep showing a tag the tour already has even if it is no longer offered.
	const tagOptions = [...tourTags.map((t) => t.value), ...tags.filter((tag) => !tourTags.some((t) => t.value === tag))];

	const onTagPress = (tag: string) => {
		const next = tags.includes(tag) ? tags.filter((t) => t !== tag) : [...tags, tag];
		save("tags", () => put("tags", { tags: next }), () => tour.setTags(next));
	};

	// ---------- vehicle ----------

	const loadLayouts = async () => {
		setLayoutsFailed(false);
		try {
			const { data } = await client.get("/vehicleSeatLayouts/getAll", config());
			if (!Array.isArray(data)) throw new Error(data?.message || "Unexpected seat layouts response");
			// Layouts that belong to one transport service aren't for tours, unless this tour already uses one.
			setLayouts(data.filter((l) => !l.transportServiceId || seatLayoutKey(l) === tour.vehicleSeatLayoutId));
		} catch (err) {
			console.log(err);
			setLayoutsFailed(true);
		}
	};
	useEffect(() => { if (tourId) loadLayouts(); }, []);

	const layout = (layouts || []).find((l) => seatLayoutKey(l) === tour.vehicleSeatLayoutId);

	const onLayoutChange = async (layoutId: string) => {
		// Clearing the field only starts a new search: the server has no way to remove a tour's layout.
		const next = (layouts || []).find((l) => seatLayoutKey(l) === layoutId);
		if (!next) return;
		const title = next.title || "";
		await save("seatLayout", () => put(`vehicleSeatLayoutId/${encodeURIComponent(layoutId)}`, { vehicleSeatLayoutTitle: title }), () => {
			tour.setVehicleSeatLayoutId(layoutId);
			tour.setVehicleSeatLayoutTitle(title);
		});
	};

	// ---------- places ----------

	const places: any[] = tour.stoppingsPlaces.slice();

	// Tapping a place selects it so the next one is inserted after it; tapping again deselects.
	const onPlacePress = (index: number) => setSelectedPlace((prev) => (prev === index ? -1 : index));

	const onPlacePicked = (data: any, details: any) => {
		const name = (data?.description || data?.structured_formatting?.main_text || "").split(",")[0].trim();
		const position = details?.geometry?.location;
		refAutoComplete.current?.setAddressText("");
		if (!name) return;
		if (!position) {
			Alert.alert("Couldn't add this place", "Its map position didn't load. Please search for it again.");
			return;
		}
		const latitude = Number(position.lat);
		const longitude = Number(position.lng);
		const at = selectedPlace >= 0 && selectedPlace < places.length ? selectedPlace + 1 : places.length;
		save("places", () => put("stoppingPlaces/add", {
			place: name, latitude, longitude,
			...(at < places.length ? { index: at } : {}),   // no index adds it to the end
		}), () => {
			tour.addStoppingPlaceAtIndex(name, latitude, longitude, at);
			setSelectedPlace(-1);
		});
	};

	// The server removes places by name, so a place listed twice goes from both positions.
	const onPlaceDelete = (name: string) => {
		const count = places.filter((p) => p.place === name).length;
		Alert.alert(
			`Remove ${name}?`,
			count > 1 ? `${name} is on this route ${count} times, and all ${count} will be removed.` : "It will be removed from this tour's route.",
			[
				{ text: "Cancel", style: "cancel" },
				{
					text: count > 1 ? `Remove all ${count}` : "Remove",
					style: "destructive",
					onPress: () => save("places", () => put(`stoppingPlaces/delete/${encodeURIComponent(name)}`), () => {
						for (let i = 0; i < count; i++) tour.deleteStoppingPlaceByPlace(name);
						setSelectedPlace(-1);
					}),
				},
			]);
	};

	// ---------- photos ----------

	const photos: string[] = tour.photos.slice();

	const uploadPhoto = async (uri: string) => {
		let photo: ImageManipulator.ImageResult;
		try {
			photo = await ImageManipulator.manipulateAsync(uri, [{ resize: { width: 1200 } }],
				{ compress: 0.8, format: ImageManipulator.SaveFormat.JPEG, base64: true });
		} catch (err) {
			console.log(err);
			Alert.alert("Couldn't use this photo", "Please choose a different one.");
			return;
		}
		const name = photo.uri.split("/").pop();
		const url = `${BASE_URL}/tours/${tourId}/${name}`;
		await save("photos",
			() => client.post(`/tours/${tourId}/photos/${photos.length}`, { name, image: photo.base64 }, { ...config(), timeout: PHOTO_UPLOAD_TIMEOUT }),
			() => {
				setLocalPhotos((prev) => ({ ...prev, [url]: photo.uri }));
				tour.addPhoto(url);
			});
	};

	const pickPhoto = async (fromCamera: boolean) => {
		try {
			if (fromCamera && !(await ImagePicker.requestCameraPermissionsAsync()).granted) {
				Alert.alert("Camera access needed", "Allow camera access in Settings to take a photo.");
				return;
			}
			const result = fromCamera
				? await ImagePicker.launchCameraAsync({ allowsEditing: true, aspect: [4, 3], quality: 1 })
				: await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsEditing: true, quality: 1 });
			if (!result.canceled) await uploadPhoto(result.assets[0].uri);
		} catch (err) {
			console.log(err);
			Alert.alert("Couldn't open photos", errorMessage(err));
		}
	};

	const onAddPhotoPress = () =>
		Alert.alert("Add a photo", undefined, [
			{ text: "Take Photo", onPress: () => pickPhoto(true) },
			{ text: "Choose from Library", onPress: () => pickPhoto(false) },
			{ text: "Cancel", style: "cancel" },
		]);

	const onPhotoDelete = (url: string) => {
		if (photos.length === 1) {
			Alert.alert("A tour needs a photo", "Add another photo before deleting this one.");
			return;
		}
		Alert.alert("Delete this photo?", "It will be removed from the tour.", [
			{ text: "Cancel", style: "cancel" },
			{
				text: "Delete",
				style: "destructive",
				onPress: () => save("photos", () => client.delete(`/tours/${tourId}/photos/${url.split("/").pop()}`, config()), () => {
					const index = tour.photos.indexOf(url);
					if (index >= 0) tour.deletePhoto(index);
				}),
			},
		]);
	};

	const onPhotoError = useCallback((url: string) =>
		setFailedPhotos((prev) => (prev.includes(url) ? prev : [...prev, url])), []);

	// ---------- view ----------

	const renderSaveState = (field: Field) => {
		if (states[field] === "saving") return <ActivityIndicator size="small" color={PRIMARY} style={{ marginLeft: 8 }} />;
		if (states[field] !== "saved") return null;
		return (
			<View style={styles.savedBadge}>
				<MaterialIcons name="check" size={12} color="#047857" />
				<Text style={styles.savedText}>Saved</Text>
			</View>
		);
	};

	const renderSection = (title: string, field?: Field, count?: number) => (
		<View style={styles.sectionHeader}>
			<Text style={styles.sectionTitle}>{title}</Text>
			{count ? <Text style={styles.sectionCount}>{count}</Text> : null}
			{field ? renderSaveState(field) : null}
		</View>
	);

	if (!tourId) {
		return (
			<View style={[styles.container, styles.notLoaded]}>
				<MaterialIcons name="landscape" size={40} color="#A5B4FC" />
				<Text style={styles.notLoadedText}>This tour isn't loaded. Go back and open it again from the tour list.</Text>
			</View>
		);
	}

	const days = tour.noOfDays;
	const dayOptions = !days || DAY_OPTIONS.includes(days) ? DAY_OPTIONS : [...DAY_OPTIONS, days];

	return (
		<View style={styles.container}>
			<ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.content, { paddingBottom: 32 + insets.bottom }]}>

				<View style={styles.autosave}>
					<MaterialIcons name="cloud-done" size={14} color="#6B7280" />
					<Text style={styles.autosaveText}>Changes save as you make them</Text>
				</View>

				{/* Photos */}
				{renderSection("PHOTOS", "photos", photos.length)}
				<View style={styles.card}>
					<ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.photos}>
						<TouchableOpacity
							style={[styles.addPhoto, states.photos === "saving" && styles.dimmed]}
							activeOpacity={0.8}
							disabled={states.photos === "saving"}
							onPress={onAddPhotoPress}
							accessibilityRole="button"
							accessibilityLabel="Add a photo">
							{states.photos === "saving"
								? <ActivityIndicator color={PRIMARY} />
								: <MaterialIcons name="add-a-photo" size={24} color={PRIMARY} />}
							<Text style={styles.addPhotoText}>{states.photos === "saving" ? "Saving…" : "Add photo"}</Text>
						</TouchableOpacity>
						{photos.map((url, index) => (
							<View key={url}>
								{failedPhotos.includes(url) ? (
									<View style={[styles.photo, styles.photoFailed]}><MaterialIcons name="broken-image" size={28} color="#A5B4FC" /></View>
								) : (
									<Image source={localPhotos[url] || url} style={styles.photo} contentFit="cover" transition={150} onError={() => onPhotoError(url)} />
								)}
								{index === 0 ? <Text style={styles.coverBadge}>Cover</Text> : null}
								<TouchableOpacity
									style={styles.photoDelete}
									hitSlop={8}
									disabled={states.photos === "saving"}
									onPress={() => onPhotoDelete(url)}
									accessibilityRole="button"
									accessibilityLabel={`Delete photo ${index + 1}`}>
									<MaterialIcons name="close" size={15} color="#fff" />
								</TouchableOpacity>
							</View>
						))}
					</ScrollView>
				</View>

				{/* Details */}
				{renderSection("DETAILS")}
				<View style={styles.card}>
					<TouchableOpacity style={styles.row} activeOpacity={0.7} onPress={onEditTitle} accessibilityRole="button" accessibilityLabel="Edit title">
						<View style={[styles.iconTile, { backgroundColor: "#EEF2FF" }]}>
							<MaterialIcons name="title" size={20} color={PRIMARY} />
						</View>
						<View style={styles.rowBody}>
							<Text style={styles.rowLabel}>Title</Text>
							<Text style={styles.rowTitle} numberOfLines={2}>{tour.title || "Not set"}</Text>
						</View>
						{renderSaveState("title")}
						<MaterialIcons name="edit" size={18} color="#9CA3AF" style={{ marginLeft: 8 }} />
					</TouchableOpacity>

					<View style={styles.fieldHeader}>
						<Text style={styles.fieldLabel}>Number of days</Text>
						{renderSaveState("noOfDays")}
					</View>
					<View style={styles.chips}>
						{dayOptions.map((option) => {
							const active = option === days;
							return (
								<TouchableOpacity
									key={option}
									style={[styles.dayChip, active && styles.dayChipActive]}
									activeOpacity={0.8}
									disabled={states.noOfDays === "saving"}
									onPress={() => onDaysPress(option)}
									accessibilityRole="radio"
									accessibilityLabel={`${option} ${option === "1" ? "day" : "days"}`}
									accessibilityState={{ selected: active }}>
									<Text style={[styles.dayChipText, active && { color: "#fff" }]}>{option}</Text>
								</TouchableOpacity>
							);
						})}
					</View>

					<View style={styles.fieldHeader}>
						<Text style={styles.fieldLabel}>Tags</Text>
						{renderSaveState("tags")}
					</View>
					<View style={styles.chips}>
						{tagOptions.map((tag) => {
							const active = tags.includes(tag);
							return (
								<TouchableOpacity
									key={tag}
									style={[styles.tagChip, active && styles.tagChipActive]}
									activeOpacity={0.8}
									disabled={states.tags === "saving"}
									onPress={() => onTagPress(tag)}
									accessibilityRole="checkbox"
									accessibilityState={{ checked: active }}>
									<MaterialIcons name={active ? "check" : "add"} size={14} color={active ? PRIMARY : "#9CA3AF"} />
									<Text style={[styles.tagChipText, active && { color: PRIMARY }]}>{tag}</Text>
								</TouchableOpacity>
							);
						})}
					</View>
				</View>

				{/* Vehicle */}
				{renderSection("VEHICLE", "seatLayout")}
				<View style={[styles.card, { zIndex: 20 }]}>
					<Text style={[styles.fieldLabel, { marginBottom: 8 }]}>Seat layout</Text>
					{layouts ? (
						<SeatLayoutSelectDropdown layouts={layouts} value={tour.vehicleSeatLayoutId} onChange={onLayoutChange} />
					) : layoutsFailed ? (
						<TouchableOpacity style={styles.row} onPress={loadLayouts} accessibilityRole="button">
							<MaterialIcons name="refresh" size={18} color="#DC2626" />
							<Text style={styles.retryText}>Couldn't load seat layouts. Tap to retry.</Text>
						</TouchableOpacity>
					) : <ActivityIndicator color={PRIMARY} />}
					{tour.vehicleSeatLayoutId ? (
						<View style={styles.facts}>
							<View style={{ flex: 2 }}>
								<Text style={styles.factLabel}>Current layout</Text>
								<Text style={styles.factValue} numberOfLines={1}>{layout?.title || tour.vehicleSeatLayoutTitle || "Untitled layout"}</Text>
							</View>
							<View style={{ flex: 1 }}>
								<Text style={styles.factLabel}>Seats</Text>
								<Text style={styles.factValue}>{getSeatLayoutCapacity(layout) || "–"}</Text>
							</View>
						</View>
					) : null}
				</View>

				{/* Route */}
				{renderSection("ROUTE", "places", places.length)}
				<View style={[styles.card, { zIndex: 5 }]}>
					{places.length === 0 ? (
						<View style={styles.placesEmpty}>
							<MaterialIcons name="add-location-alt" size={22} color="#A5B4FC" />
							<Text style={styles.placesEmptyText}>Search below to add the places this tour visits.</Text>
						</View>
					) : (
						<View style={styles.timeline}>
							{places.map((place, index) => {
								const first = index === 0;
								const last = index === places.length - 1;
								const active = index === selectedPlace;
								return (
									<TouchableOpacity
										key={`${place.place}_${index}`}
										style={[styles.placeRow, active && styles.placeRowActive]}
										activeOpacity={0.7}
										onPress={() => onPlacePress(index)}
										accessibilityRole="button"
										accessibilityState={{ selected: active }}>
										<View style={styles.rail}>
											{!first ? <View style={styles.railTop} /> : null}
											<View style={[
												styles.dot,
												first && { borderColor: "#16A34A", backgroundColor: "#16A34A" },
												last && !first && { borderColor: "#DC2626", backgroundColor: "#DC2626" },
											]} />
											{!last ? <View style={styles.railBottom} /> : null}
										</View>
										<Text style={[styles.placeName, (first || last) && { fontWeight: "700" }]} numberOfLines={1}>{place.place}</Text>
										{active ? (
											<View style={styles.insertPill}>
												<MaterialIcons name="subdirectory-arrow-right" size={12} color={PRIMARY} />
												<Text style={styles.insertPillText}>Insert after</Text>
											</View>
										) : null}
										<TouchableOpacity
											hitSlop={8}
											style={styles.removeBtn}
											disabled={states.places === "saving"}
											onPress={() => onPlaceDelete(place.place)}
											accessibilityRole="button"
											accessibilityLabel={`Remove ${place.place}`}>
											<MaterialIcons name="close" size={16} color="#9CA3AF" />
										</TouchableOpacity>
									</TouchableOpacity>
								);
							})}
						</View>
					)}
					<GooglePlacesAutocomplete
						ref={refAutoComplete}
						placeholder={places[selectedPlace] ? `Add a place after ${places[selectedPlace].place}` : "Search a place to add"}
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
							textInputContainer: { backgroundColor: "#F7F9FC", borderRadius: 10, borderWidth: 1, borderColor: "#E4E9F2", alignItems: "center" },
							textInput: { height: 44, marginBottom: 0, backgroundColor: "transparent", fontSize: 14, color: "#111827", paddingLeft: 0 },
							listView: { backgroundColor: "#fff", borderRadius: 12, marginTop: 6, borderWidth: 1, borderColor: "#EEF0F5" },
							row: { paddingVertical: 10, paddingHorizontal: 12 },
							separator: { height: 1, backgroundColor: "#F3F4F6" },
						}} />
					{places.length > 0 ? <Text style={styles.hint}>Tap a place to add the next one after it.</Text> : null}
				</View>

				{/* Schedules */}
				{renderSection("SCHEDULES")}
				<View style={styles.card}>
					<TouchableOpacity style={styles.row} activeOpacity={0.7} onPress={() => navigation.navigate("TourSchedules", { id: tourId })} accessibilityRole="button">
						<View style={[styles.iconTile, { backgroundColor: "#CFFAFE" }]}>
							<MaterialIcons name="event" size={20} color="#0E7490" />
						</View>
						<View style={styles.rowBody}>
							<Text style={styles.rowTitle}>Schedules</Text>
							<Text style={styles.rowLabel}>Add or change departures</Text>
						</View>
						<MaterialIcons name="chevron-right" size={22} color="#9CA3AF" />
					</TouchableOpacity>
				</View>
			</ScrollView>

			{/* Title editor */}
			<RBSheet ref={refTitleSheet} draggable height={260} customStyles={{ container: styles.sheet, draggableIcon: styles.sheetHandle }}>
				<View style={styles.sheetBody}>
					<Text style={styles.sheetTitle}>Title</Text>
					<View style={[styles.inputBox, !!titleError && { borderColor: "#FCA5A5" }]}>
						<MaterialIcons name="title" size={18} color={titleError ? "#DC2626" : PRIMARY} />
						<TextInput
							style={styles.input}
							placeholder="Hill Country Getaway"
							placeholderTextColor="#9CA3AF"
							value={titleValue}
							onChangeText={(v) => { setTitleValue(v); setTitleError(""); }}
							autoFocus
							returnKeyType="done"
							onSubmitEditing={onSaveTitle}
							selectionColor={PRIMARY}
							cursorColor={PRIMARY} />
					</View>
					{titleError ? <Text style={styles.errorText}>{titleError}</Text> : null}
					<TouchableOpacity
						style={[styles.primaryBtn, states.title === "saving" && styles.dimmed]}
						activeOpacity={0.85}
						disabled={states.title === "saving"}
						onPress={onSaveTitle}
						accessibilityRole="button">
						{states.title === "saving" ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryBtnText}>Save</Text>}
					</TouchableOpacity>
				</View>
			</RBSheet>
		</View>
	);
};

const styles = StyleSheet.create({
	container: { flex: 1, backgroundColor: "#F5F7FF" },
	content: { padding: 16 },
	dimmed: { opacity: 0.7 },
	notLoaded: { alignItems: "center", justifyContent: "center", padding: 32, gap: 12 },
	notLoadedText: { fontSize: 14, color: "#6B7280", textAlign: "center" },

	autosave: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4 },
	autosaveText: { fontSize: 12, color: "#6B7280" },
	savedBadge: { flexDirection: "row", alignItems: "center", gap: 2, backgroundColor: "#D1FAE5", borderRadius: 999, paddingHorizontal: 6, paddingVertical: 1, marginLeft: 8 },
	savedText: { fontSize: 10, fontWeight: "800", color: "#047857" },

	sectionHeader: { flexDirection: "row", alignItems: "center", minHeight: 20, marginTop: 18, marginBottom: 8, marginLeft: 4 },
	sectionTitle: { fontSize: 12, fontWeight: "700", color: "#6B7280", letterSpacing: 0.8 },
	sectionCount: { marginLeft: 8, fontSize: 11, fontWeight: "800", color: PRIMARY, backgroundColor: "#EEF2FF", borderRadius: 999, paddingHorizontal: 8, paddingVertical: 1, overflow: "hidden" },
	card: {
		backgroundColor: "#fff", borderRadius: 18, padding: 16,
		shadowColor: "#312E81", shadowOpacity: 0.08, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 3,
	},

	photos: { gap: 10 },
	addPhoto: { width: 110, height: 90, borderRadius: 14, borderWidth: 1.5, borderStyle: "dashed", borderColor: "#A5B4FC", backgroundColor: "#F5F7FF", alignItems: "center", justifyContent: "center", gap: 4 },
	addPhotoText: { fontSize: 12, fontWeight: "700", color: PRIMARY },
	photo: { width: 124, height: 90, borderRadius: 14, backgroundColor: "#E0E7FF" },
	photoFailed: { alignItems: "center", justifyContent: "center" },
	photoDelete: { position: "absolute", top: 6, right: 6, width: 24, height: 24, borderRadius: 12, backgroundColor: "rgba(17,24,39,0.65)", alignItems: "center", justifyContent: "center" },
	coverBadge: { position: "absolute", left: 6, bottom: 6, fontSize: 10, fontWeight: "800", color: "#1E1B4B", backgroundColor: "#fff", borderRadius: 8, paddingHorizontal: 7, paddingVertical: 2, overflow: "hidden" },

	row: { flexDirection: "row", alignItems: "center" },
	iconTile: { width: 36, height: 36, borderRadius: 10, alignItems: "center", justifyContent: "center" },
	rowBody: { flex: 1, marginLeft: 12 },
	rowLabel: { fontSize: 12, color: "#6B7280", marginTop: 1 },
	rowTitle: { fontSize: 15, fontWeight: "700", color: "#1E1B4B", marginTop: 1 },
	retryText: { flex: 1, marginLeft: 8, fontSize: 13, fontWeight: "600", color: "#DC2626" },

	fieldHeader: { flexDirection: "row", alignItems: "center", minHeight: 20, marginTop: 18, marginBottom: 8 },
	fieldLabel: { fontSize: 13, fontWeight: "600", color: "#374151" },
	chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
	dayChip: { minWidth: 42, height: 42, borderRadius: 12, paddingHorizontal: 8, borderWidth: 1, borderColor: "#E4E9F2", backgroundColor: "#F7F9FC", alignItems: "center", justifyContent: "center" },
	dayChipActive: { borderColor: PRIMARY, backgroundColor: PRIMARY },
	dayChipText: { fontSize: 14, fontWeight: "700", color: "#374151" },
	tagChip: { flexDirection: "row", alignItems: "center", gap: 5, borderRadius: 999, borderWidth: 1, borderColor: "#E4E9F2", backgroundColor: "#F7F9FC", paddingHorizontal: 12, paddingVertical: 9 },
	tagChipActive: { borderColor: PRIMARY, backgroundColor: "#EEF2FF" },
	tagChipText: { fontSize: 13, fontWeight: "600", color: "#374151" },

	facts: { flexDirection: "row", marginTop: 14, backgroundColor: "#F5F7FF", borderRadius: 12, padding: 12, gap: 8 },
	factLabel: { fontSize: 12, color: "#6B7280", marginBottom: 2 },
	factValue: { fontSize: 14, fontWeight: "700", color: "#1E1B4B" },

	placesEmpty: { flexDirection: "row", alignItems: "center", gap: 8, paddingBottom: 12 },
	placesEmptyText: { flex: 1, fontSize: 13, color: "#6B7280" },
	timeline: { marginBottom: 12 },
	placeRow: { flexDirection: "row", alignItems: "center", minHeight: 44, borderRadius: 10, paddingRight: 4 },
	placeRowActive: { backgroundColor: "#EEF2FF" },
	rail: { width: 28, alignSelf: "stretch", alignItems: "center", justifyContent: "center" },
	railTop: { position: "absolute", top: 0, bottom: "50%", width: 2, backgroundColor: "#E0E7FF" },
	railBottom: { position: "absolute", top: "50%", bottom: 0, width: 2, backgroundColor: "#E0E7FF" },
	dot: { width: 12, height: 12, borderRadius: 6, borderWidth: 3, borderColor: PRIMARY, backgroundColor: "#fff" },
	placeName: { flex: 1, marginLeft: 6, fontSize: 14, fontWeight: "500", color: "#1E1B4B" },
	insertPill: { flexDirection: "row", alignItems: "center", gap: 2, backgroundColor: "#fff", borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, marginRight: 6 },
	insertPillText: { fontSize: 11, fontWeight: "700", color: PRIMARY },
	removeBtn: { width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center" },
	placesIcon: { height: 44, width: 36, alignItems: "center", justifyContent: "center" },
	// flex: 1 so the text column gets the row's width; otherwise the titles collapse to zero width.
	resultRow: { flex: 1, flexDirection: "row", alignItems: "center" },
	resultTitle: { fontSize: 14, fontWeight: "600", color: "#1E1B4B" },
	resultSub: { fontSize: 12, color: "#6B7280", marginTop: 1 },
	hint: { marginTop: 8, fontSize: 12, color: "#6B7280" },

	sheet: { borderTopLeftRadius: 22, borderTopRightRadius: 22, backgroundColor: "#fff" },
	sheetHandle: { backgroundColor: "#D1D5DB", width: 40 },
	sheetBody: { paddingHorizontal: 18, paddingTop: 4, paddingBottom: 18 },
	sheetTitle: { fontSize: 18, fontWeight: "800", color: "#1E1B4B", textAlign: "center", marginBottom: 14 },
	inputBox: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: "#fff", borderRadius: 10, borderWidth: 1, borderColor: PRIMARY, paddingHorizontal: 12 },
	input: { flex: 1, height: 44, fontSize: 14, color: "#111827" },
	errorText: { marginTop: 6, fontSize: 12, color: "#DC2626" },
	primaryBtn: { alignItems: "center", justifyContent: "center", backgroundColor: PRIMARY, borderRadius: 14, minHeight: 50, marginTop: 16 },
	primaryBtnText: { color: "#fff", fontSize: 16, fontWeight: "700" },
});

export default observer(TourEdit);
