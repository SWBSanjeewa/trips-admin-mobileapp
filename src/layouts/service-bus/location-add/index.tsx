import React, { useEffect, useRef, useState } from "react";
import { View, StyleSheet, Text, TextInput, TouchableOpacity, ActivityIndicator, Alert } from "react-native";
import { useRoute } from "@react-navigation/native";
import MapView, { PROVIDER_GOOGLE, Region } from "react-native-maps";
import { GooglePlacesAutocomplete } from "react-native-google-places-autocomplete";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { KeyboardStickyView } from "react-native-keyboard-controller";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import * as Location from "expo-location";
import axios from "axios";
import { observer } from "mobx-react";
import { useStore } from "mobx-store-provider";
import AppStore from "../../../store/AppStore";

const PRIMARY = "#4F46E5";
const GOOGLE_GEO_API_KEY = "AIzaSyDmFlx79dIq9lzTupQGttpE8m8eQ5ZS5yA";
const DEFAULT = { latitude: 7.183527, longitude: 80.132246 };
const DELTA = { latitudeDelta: 0.005, longitudeDelta: 0.005 };

const geoClient = axios.create({ baseURL: "https://maps.googleapis.com" });
const round6 = (n: number) => parseFloat(Number(n).toFixed(6));
const firstPart = (text?: string) => (text || "").split(",")[0].trim();

const LocationAdd = ({ navigation }): React.ReactElement => {

	const route = useRoute<any>();
	const params = route.params || {};
	const readOnly = !!params.readOnly;
	const appStore = useStore(AppStore);
	const insets = useSafeAreaInsets();

	const mapRef = useRef<MapView>(null);
	const refAutoComplete = useRef<any>(null);

	const startLat = Number(params.latitude);
	const startLng = Number(params.longitude);
	const hasStart = !!startLat && !!startLng;
	const initialRegion: Region = {
		latitude: hasStart ? startLat : DEFAULT.latitude,
		longitude: hasStart ? startLng : DEFAULT.longitude,
		...DELTA,
	};

	const [region, setRegion] = useState({ latitude: initialRegion.latitude, longitude: initialRegion.longitude });
	const [placeName, setPlaceName] = useState<string>(params.placeName || "");
	const [place, setPlace] = useState<{ placeId?: string; description?: string }>({});
	const [address, setAddress] = useState("");
	const [suggestedName, setSuggestedName] = useState("");
	const [moving, setMoving] = useState(false);
	const [geocoding, setGeocoding] = useState(false);
	const [locating, setLocating] = useState(false);
	const [nameError, setNameError] = useState("");

	// Looks up the address under the pin; offers its first part as the name.
	const geocodeSeq = useRef(0);
	const getPlaceForLocation = async (lat: number, lng: number) => {
		const seq = ++geocodeSeq.current;
		setGeocoding(true);
		try {
			const response = await geoClient.get(`/maps/api/geocode/json?latlng=${lat},${lng}&key=${GOOGLE_GEO_API_KEY}`);
			if (seq !== geocodeSeq.current) return;
			const results: any[] = response.data?.results || [];
			const best = results.find((r) => !firstPart(r.formatted_address).includes("+")) || results[0];
			setAddress(best?.formatted_address || "");
			setSuggestedName(firstPart(best?.formatted_address));
		} catch (err) {
			if (seq === geocodeSeq.current) { setAddress(""); setSuggestedName(""); }
		} finally {
			if (seq === geocodeSeq.current) setGeocoding(false);
		}
	};

	useEffect(() => {
		if (hasStart) getPlaceForLocation(initialRegion.latitude, initialRegion.longitude);
	}, []);

	const moveTo = (lat: number, lng: number) => {
		mapRef.current?.animateToRegion({ latitude: lat, longitude: lng, ...DELTA }, 400);
	};

	const onRegionChangeComplete = (r: Region, details?: { isGesture?: boolean }) => {
		const lat = round6(r.latitude);
		const lng = round6(r.longitude);
		setMoving(false);
		if (lat === region.latitude && lng === region.longitude) return;
		setRegion({ latitude: lat, longitude: lng });
		if (details?.isGesture !== false) getPlaceForLocation(lat, lng);
	};

	const onMyLocation = async () => {
		setLocating(true);
		try {
			const { status } = await Location.requestForegroundPermissionsAsync();
			if (status !== "granted") {
				Alert.alert("Location permission needed", "Allow location access to jump to where you are.");
				return;
			}
			const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
			moveTo(pos.coords.latitude, pos.coords.longitude);
			getPlaceForLocation(round6(pos.coords.latitude), round6(pos.coords.longitude));
		} catch (err) {
			Alert.alert("Couldn't get your location", "Please try again or search for the place.");
		} finally {
			setLocating(false);
		}
	};

	const onSearchPick = (data: any, details: any = null) => {
		const name = firstPart(data?.description);
		refAutoComplete.current?.setAddressText(name);
		refAutoComplete.current?.blur?.();
		setPlaceName(name);
		setNameError("");
		setPlace({ placeId: data?.place_id, description: name });
		const loc = details?.geometry?.location;
		if (loc) {
			setRegion({ latitude: round6(loc.lat), longitude: round6(loc.lng) });
			setAddress(details?.formatted_address || data?.description || "");
			setSuggestedName("");
			moveTo(loc.lat, loc.lng);
		}
	};

	// Sends the picked place back to the screen that opened the picker; each caller reads its own params.
	const onGetLocationPress = (): void => {
		// "start" and "end" only use the coordinates, so they don't need a name.
		const needsName = !["start", "end"].includes(params.id);
		if (needsName && !placeName?.trim()) {
			setNameError(suggestedName ? "Add a name, or use the suggested one" : "Give this place a name");
			return;
		}
		const name = (placeName || "").trim();
		const wipPassenger = appStore.wipPassenger;
		const p = params;
		// The service bus stop pages re-read their params, so go back to the open page and keep its other params.
		// The round tour ones only read them when they open, so they still need a new page.
		const returnToStop = (stop: any) =>
			["BusStoppingAddScreen", "BusStoppingEditScreen"].includes(p.returnroute)
				? navigation.popTo(p.returnroute, stop, { merge: true })
				: navigation.navigate(p.returnroute, stop);
		// Edit Passenger keeps its unsaved changes, so go back to the open page instead of opening another one.
		const returnToPassenger = (picked: any) =>
			p.returnroute === "BusPassengerEditScreen"
				? navigation.popTo(p.returnroute, picked, { merge: true })
				: navigation.navigate(p.returnroute, picked);
		if (p.id == "intermediate") {
			navigation.navigate(p.returnroute, { id: p.id, index: p.index, latttude: region.latitude, latitude: region.latitude, longitude: region.longitude, description: place.description || name });
		} else if (p.id == "start") {
			appStore.bus.setStartLocation(region.latitude, region.longitude);
			navigation.navigate(p.returnroute);
		} else if (p.id == "end") {
			appStore.bus.setEndLocation(region.latitude, region.longitude);
			navigation.navigate(p.returnroute);
		} else if (p.id == "passenger-journeystarts") {
			wipPassenger.updateJourneyStart(name, region.latitude, region.longitude);
			returnToPassenger({ id: p.id, name: p.name, mobileNumber: p.mobileNumber, latitude: region.latitude, longitude: region.longitude, placeName: name });
		} else if (p.id == "passenger-journeyends") {
			wipPassenger.updateJourneyEnd(name, region.latitude, region.longitude);
			returnToPassenger({ id: p.id, name: p.name, mobileNumber: p.mobileNumber, latitude: region.latitude, longitude: region.longitude, placeName: name });
		} else if (p.id == "passenger-returnjourneystarts") {
			wipPassenger.updateReturnJourneyStart(name, region.latitude, region.longitude);
			returnToPassenger({ id: p.id, name: p.name, mobileNumber: p.mobileNumber, latitude: region.latitude, longitude: region.longitude, placeName: name });
		} else if (p.id == "passenger-returnjourneyends") {
			wipPassenger.updateReturnJourneyEnd(name, region.latitude, region.longitude);
			returnToPassenger({ id: p.id, name: p.name, mobileNumber: p.mobileNumber, latitude: region.latitude, longitude: region.longitude, placeName: name });
		} else if (p.id == "booking-pickup") {
			// Back to the open booking page, which keeps the chosen seats.
			navigation.popTo(p.returnroute, { pickup: { place: name, latitude: region.latitude, longitude: region.longitude } }, { merge: true });
		} else if (p.id == "booking-pickup-change") {
			// Back to the open schedule page, which saves it.
			navigation.popTo(p.returnroute, { pickupChange: { place: name, latitude: region.latitude, longitude: region.longitude, at: Date.now() } }, { merge: true });
		} else if (p.id == "preferred-place") {
			// Back to the open preferred place, which keeps what was typed.
			navigation.popTo(p.returnroute, { preferredPlace: { place: name, latitude: region.latitude, longitude: region.longitude, at: Date.now() } }, { merge: true });
		} else if (p.id == "service-area") {
			// Back to the open transport service, which keeps its unsaved changes.
			navigation.popTo(p.returnroute, { serviceArea: { place: name, latitude: region.latitude, longitude: region.longitude, at: Date.now() } }, { merge: true });
		} else if (p.id == "vehicle-service-area") {
			// Back to the open vehicle form, which keeps what was typed.
			navigation.popTo(p.returnroute, { vehicleServiceArea: { place: name, latitude: region.latitude, longitude: region.longitude, at: Date.now() } }, { merge: true });
		} else if (p.id == "parking-location") {
			// Back to the open transport service, which keeps its unsaved changes.
			navigation.popTo(p.returnroute, { parkingLocation: { location_name: name, latitude: region.latitude, longitude: region.longitude, at: Date.now() } }, { merge: true });
		} else if (p.id == "home-town") {
			// Back to the open profile page, which saves it.
			navigation.popTo(p.returnroute, { homeTown: { place: name, latitude: region.latitude, longitude: region.longitude, at: Date.now() } }, { merge: true });
		} else if (p.id == "tour-plan-place") {
			// Back to the open plan item, which keeps what was typed.
			navigation.popTo(p.returnroute, { planPlace: { place: name, latitude: region.latitude, longitude: region.longitude, at: Date.now() } }, { merge: true });
		} else if (p.id == "stopping") {
			returnToStop({ id: p.id, latitude: region.latitude, longitude: region.longitude, index: p.index, place: name, returnRoute: p.parentReturnRoute, journeyType: p.journeyType });
		} else if (p.id == "stopping-edit") {
			returnToStop({ id: p.id, latitude: region.latitude, longitude: region.longitude, place: name, oldLatitude: p.oldLatitude, oldLongitude: p.oldLongitude, time: p.time, parentReturnRoute: p.parentReturnRoute, journeyType: p.journeyType });
		} else if (p.id == "routebus-stopping") {
			navigation.navigate(p.returnroute, { id: p.id, latitude: region.latitude, longitude: region.longitude, index: p.index, place: name, returnRoute: p.parentReturnRoute, journeyType: p.journeyType, duration: p.duration });
		} else if (p.id == "routebus-stopping-edit") {
			navigation.navigate(p.returnroute, { id: p.id, latitude: region.latitude, longitude: region.longitude, place: name, oldLatitude: p.oldLatitude, oldLongitude: p.oldLongitude, time: p.time, parentReturnRoute: p.parentReturnRoute, journeyType: p.journeyType, duration: p.duration });
		} else if (p.id == "routebus-stopping-add-edit") {
			navigation.navigate(p.returnroute, { id: p.id, latitude: region.latitude, longitude: region.longitude, index: p.index, place: name, returnRoute: p.parentReturnRoute, journeyType: p.journeyType, duration: p.duration });
		} else if (p.id == "routebus-stopping-edit-edit") {
			navigation.navigate(p.returnroute, { id: p.id, latitude: region.latitude, longitude: region.longitude, place: name, oldLatitude: p.oldLatitude, oldLongitude: p.oldLongitude, time: p.time, parentReturnRoute: p.parentReturnRoute, journeyType: p.journeyType, duration: p.duration, index: p.index });
		} else {
			navigation.goBack();
		}
	};

	return (
		<View style={styles.container}>
			<MapView
				ref={mapRef}
				provider={PROVIDER_GOOGLE}
				style={StyleSheet.absoluteFill}
				initialRegion={initialRegion}
				showsUserLocation
				showsMyLocationButton={false}
				toolbarEnabled={false}
				scrollEnabled={!readOnly}
				zoomEnabled
				rotateEnabled={false}
				pitchEnabled={false}
				mapPadding={{ top: insets.top + 70, right: 0, bottom: 200, left: 0 }}
				onRegionChange={() => !moving && setMoving(true)}
				onRegionChangeComplete={onRegionChangeComplete}
			/>

			{/* Pin fixed at the map's centre; drag the map to place it. */}
			<View pointerEvents="none" style={[styles.pinWrap, { paddingTop: insets.top + 70, paddingBottom: 200 }]}>
				<View style={[styles.pin, moving && { transform: [{ translateY: -8 }] }]}>
					<View style={styles.pinHead}>
						<MaterialIcons name={readOnly ? "place" : "directions-bus"} size={18} color="#fff" />
					</View>
					<View style={styles.pinStem} />
				</View>
				<View style={[styles.pinShadow, moving && { opacity: 0.4, transform: [{ scale: 0.7 }] }]} />
			</View>

			{/* Top bar */}
			<View style={[styles.topBar, { top: insets.top + 8 }]}>
				<TouchableOpacity style={styles.roundBtn} onPress={() => navigation.goBack()} hitSlop={8}>
					<MaterialIcons name="arrow-back" size={22} color="#1E1B4B" />
				</TouchableOpacity>
				{readOnly ? (
					<View style={[styles.searchBox, { justifyContent: "center", paddingHorizontal: 14 }]}>
						<Text style={styles.readOnlyTitle} numberOfLines={1}>{placeName || "Location"}</Text>
					</View>
				) : (
					<View style={styles.searchBox}>
						<GooglePlacesAutocomplete
							ref={refAutoComplete}
							placeholder="Search a place"
							minLength={3}
							debounce={250}
							timeout={20000}
							fetchDetails
							predefinedPlaces={[]}
							keyboardShouldPersistTaps="handled"
							enablePoweredByContainer={false}
							onPress={onSearchPick}
							onFail={(error) => console.log(error)}
							query={{ key: GOOGLE_GEO_API_KEY, language: "en", components: "country:lk" }}
							textInputProps={{ selectionColor: PRIMARY, cursorColor: PRIMARY, placeholderTextColor: "#9CA3AF", clearButtonMode: "while-editing" }}
							renderLeftButton={() => (
								<View style={styles.searchIcon}>
									<MaterialIcons name="search" size={20} color="#6B7280" />
								</View>
							)}
							renderRow={(rowData) => {
								const title = rowData.structured_formatting?.main_text;
								const sub = rowData.structured_formatting?.secondary_text || "";
								const i = sub.lastIndexOf(",");
								return (
									<View style={styles.resultRow}>
										<View style={styles.resultIcon}>
											<MaterialIcons name="place" size={16} color={PRIMARY} />
										</View>
										<View style={{ flex: 1 }}>
											<Text style={styles.resultTitle} numberOfLines={1}>{title}</Text>
											{sub ? <Text style={styles.resultSub} numberOfLines={1}>{i > 0 ? sub.slice(0, i) : sub}</Text> : null}
										</View>
									</View>
								);
							}}
							styles={{
								container: { flex: 1 },
								textInputContainer: { alignItems: "center" },
								textInput: { height: 44, marginBottom: 0, paddingLeft: 0, fontSize: 15, color: "#1E1B4B", backgroundColor: "transparent" },
								listView: { position: "absolute", top: 50, left: -52, right: 0, backgroundColor: "#fff", borderRadius: 16, overflow: "hidden", ...shadow },
								row: { paddingVertical: 10, paddingHorizontal: 12 },
								separator: { height: 1, backgroundColor: "#F1F5F9" },
							}}
						/>
					</View>
				)}
			</View>

			{/* My location */}
			{!readOnly ? (
				<TouchableOpacity style={[styles.locateBtn, { bottom: 220 + insets.bottom }]} onPress={onMyLocation} disabled={locating}>
					{locating ? <ActivityIndicator size="small" color={PRIMARY} /> : <MaterialIcons name="my-location" size={22} color={PRIMARY} />}
				</TouchableOpacity>
			) : null}

			{/* Bottom panel */}
			<KeyboardStickyView style={styles.sheetWrap} offset={{ closed: 0, opened: insets.bottom }}>
				<View style={[styles.sheet, { paddingBottom: 16 + insets.bottom }]}>
					<Text style={styles.sheetLabel}>{readOnly ? "LOCATION" : "SELECTED LOCATION"}</Text>

					{readOnly ? (
						<Text style={styles.readOnlyName} numberOfLines={2}>{placeName || "Unnamed place"}</Text>
					) : (
						<View style={[styles.nameField, nameError ? { borderColor: "#FCA5A5" } : null]}>
							<MaterialIcons name="edit-location-alt" size={20} color={PRIMARY} />
							<TextInput
								style={styles.nameInput}
								value={placeName}
								onChangeText={(t) => { setPlaceName(t); if (t.trim()) setNameError(""); }}
								placeholder="Name this place (e.g. Kadawatha)"
								placeholderTextColor="#9CA3AF"
								selectionColor={PRIMARY}
								cursorColor={PRIMARY}
								returnKeyType="done"
							/>
							{placeName ? (
								<TouchableOpacity hitSlop={8} onPress={() => setPlaceName("")}>
									<MaterialIcons name="cancel" size={18} color="#D1D5DB" />
								</TouchableOpacity>
							) : null}
						</View>
					)}
					{nameError ? <Text style={styles.errorText}>{nameError}</Text> : null}

					{!readOnly && suggestedName && suggestedName !== placeName ? (
						<TouchableOpacity style={styles.suggestChip} onPress={() => { setPlaceName(suggestedName); setNameError(""); }}>
							<MaterialIcons name="auto-awesome" size={14} color={PRIMARY} />
							<Text style={styles.suggestText} numberOfLines={1}>Use “{suggestedName}”</Text>
						</TouchableOpacity>
					) : null}

					<View style={styles.addrRow}>
						<MaterialIcons name="location-on" size={16} color="#9CA3AF" />
						<View style={{ flex: 1 }}>
							{geocoding || moving ? (
								<Text style={styles.addrText}>Finding address…</Text>
							) : address ? (
								<Text style={styles.addrText} numberOfLines={2}>{address}</Text>
							) : null}
							<Text style={styles.coordText}>{region.latitude.toFixed(6)}, {region.longitude.toFixed(6)}</Text>
						</View>
					</View>

					{!readOnly ? (
						<TouchableOpacity
							style={[styles.primaryBtn, moving && { opacity: 0.6 }]}
							activeOpacity={0.85}
							disabled={moving}
							onPress={onGetLocationPress}>
							<MaterialIcons name="check" size={20} color="#fff" />
							<Text style={styles.primaryBtnText}>Confirm Location</Text>
						</TouchableOpacity>
					) : null}
					{!readOnly ? <Text style={styles.hint}>Drag the map to move the pin</Text> : null}
				</View>
			</KeyboardStickyView>
		</View>
	);
};

const shadow = {
	shadowColor: "#312E81",
	shadowOpacity: 0.12,
	shadowRadius: 12,
	shadowOffset: { width: 0, height: 4 },
	elevation: 5,
};

const styles = StyleSheet.create({
	container: { flex: 1, backgroundColor: "#E5E7EB" },

	pinWrap: { ...StyleSheet.absoluteFillObject, alignItems: "center", justifyContent: "center" },
	pin: { alignItems: "center", marginBottom: 44 },
	pinHead: { width: 40, height: 40, borderRadius: 20, backgroundColor: PRIMARY, alignItems: "center", justifyContent: "center", borderWidth: 3, borderColor: "#fff", ...shadow },
	pinStem: { width: 3, height: 14, backgroundColor: PRIMARY, borderBottomLeftRadius: 2, borderBottomRightRadius: 2 },
	pinShadow: { position: "absolute", width: 14, height: 6, borderRadius: 7, backgroundColor: "rgba(30,27,75,0.35)" },

	topBar: { position: "absolute", left: 12, right: 12, flexDirection: "row", alignItems: "flex-start", gap: 8, zIndex: 10 },
	roundBtn: { width: 46, height: 46, borderRadius: 23, backgroundColor: "#fff", alignItems: "center", justifyContent: "center", ...shadow },
	searchBox: { flex: 1, minHeight: 46, backgroundColor: "#fff", borderRadius: 23, paddingRight: 6, ...shadow },
	searchIcon: { height: 44, width: 40, alignItems: "center", justifyContent: "center", paddingLeft: 6 },
	readOnlyTitle: { fontSize: 16, fontWeight: "700", color: "#1E1B4B" },

	resultRow: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10 },
	resultIcon: { width: 30, height: 30, borderRadius: 8, backgroundColor: "#EEF2FF", alignItems: "center", justifyContent: "center" },
	resultTitle: { fontSize: 14, fontWeight: "600", color: "#1E1B4B" },
	resultSub: { fontSize: 12, color: "#6B7280", marginTop: 1 },

	locateBtn: { position: "absolute", right: 16, width: 48, height: 48, borderRadius: 24, backgroundColor: "#fff", alignItems: "center", justifyContent: "center", ...shadow },

	sheetWrap: { position: "absolute", left: 0, right: 0, bottom: 0 },
	sheet: { backgroundColor: "#fff", borderTopLeftRadius: 22, borderTopRightRadius: 22, paddingHorizontal: 18, paddingTop: 16, ...shadow },
	sheetLabel: { fontSize: 12, fontWeight: "700", color: "#6B7280", letterSpacing: 0.8, marginBottom: 10 },
	nameField: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: "#F5F7FF", borderRadius: 14, borderWidth: 1, borderColor: "#E0E7FF", paddingHorizontal: 12 },
	nameInput: { flex: 1, height: 48, fontSize: 16, fontWeight: "600", color: "#1E1B4B" },
	readOnlyName: { fontSize: 18, fontWeight: "800", color: "#1E1B4B" },
	errorText: { marginTop: 6, fontSize: 12, color: "#DC2626" },
	suggestChip: { flexDirection: "row", alignItems: "center", alignSelf: "flex-start", gap: 6, marginTop: 10, backgroundColor: "#EEF2FF", borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6, maxWidth: "100%" },
	suggestText: { fontSize: 13, fontWeight: "600", color: PRIMARY, flexShrink: 1 },
	addrRow: { flexDirection: "row", gap: 6, marginTop: 12 },
	addrText: { fontSize: 13, color: "#374151" },
	coordText: { fontSize: 11, color: "#9CA3AF", marginTop: 2 },

	primaryBtn: { marginTop: 16, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, backgroundColor: PRIMARY, borderRadius: 16, paddingVertical: 15 },
	primaryBtnText: { color: "#fff", fontSize: 16, fontWeight: "700" },
	hint: { marginTop: 8, textAlign: "center", fontSize: 12, color: "#9CA3AF" },
});

export default observer(LocationAdd);
