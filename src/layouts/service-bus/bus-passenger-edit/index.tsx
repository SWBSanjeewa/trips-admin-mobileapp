import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { useRoute } from "@react-navigation/native";
import { TopNavigation } from "@ui-kitten/components";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { observer } from "mobx-react";
import { useStore } from "mobx-store-provider";
import { applySnapshot, getSnapshot } from "mobx-state-tree";
import RBSheet from "react-native-raw-bottom-sheet";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import AppStore from "../../../store/AppStore";
import { BackButton } from "../../../components/back-button.component";
import { JourneyCard, parseDays, Place } from "../../../components/passenger-journey-card.component";
import { PassengerStatusBadge } from "../../../components/passenger-status-badge.component";
import { PersonAvatar } from "../../../components/person-avatar.component";
import { getPassengersSaver, PassengersChange } from "../../../services/bus-passengers-saver";

const PRIMARY = "#4F46E5";
// Days are often changed a few at a time, so they save once the taps stop.
const DAYS_SAVE_DELAY = 700;

type SaveState = "saving" | "saved";
type SaveKey = "name" | "journey" | "returnJourney" | "remove";
type DaysField = "journeyWeekdays" | "returnJourneyWeekdays";
const DAYS_KEY: Record<DaysField, SaveKey> = { journeyWeekdays: "journey", returnJourneyWeekdays: "returnJourney" };

// The ids the map page sends back, with the passenger's field each place belongs to.
const PLACES: Record<string, { field: string; key: SaveKey }> = {
	"passenger-journeystarts": { field: "journeyStart", key: "journey" },
	"passenger-journeyends": { field: "journeyEnd", key: "journey" },
	"passenger-returnjourneystarts": { field: "returnJourneyStart", key: "returnJourney" },
	"passenger-returnjourneyends": { field: "returnJourneyEnd", key: "returnJourney" },
};

/**
 * Edit Passenger. Every change saves as it is made, like Edit Bus, which sends it to the server.
 */
const BusPassengersEdit = ({ navigation }): React.ReactElement => {
	const route = useRoute<any>();
	const params = route.params || {};
	const appStore = useStore(AppStore);
	const insets = useSafeAreaInsets();
	const refNameSheet = useRef<any>(null);

	const [busId] = useState<string>(() => appStore.bus.objectId);
	const [mobileNumber] = useState<string>(() => params.mobileNumber);
	const [savesToServer] = useState(() => !!getPassengersSaver(busId));

	const inStore = appStore.bus.passengers.find(p => p.mobileNumber === mobileNumber);
	// Keeps the page filled while it closes after the passenger is removed.
	const lastSeen = useRef<any>(null);
	if (inStore) lastSeen.current = getSnapshot(inStore);
	const passenger = lastSeen.current;

	const [states, setStates] = useState<Partial<Record<SaveKey, SaveState>>>({});
	const [nameValue, setNameValue] = useState("");
	const [nameError, setNameError] = useState("");

	// ---------- saving ----------

	const setSaveState = (key: SaveKey, state?: SaveState) => {
		setStates((prev) => ({ ...prev, [key]: state }));
		if (state === "saved") {
			setTimeout(() => setStates((prev) => (prev[key] === "saved" ? { ...prev, [key]: undefined } : prev)), 1800);
		}
	};

	const save = async (key: SaveKey, change: PassengersChange): Promise<boolean> => {
		const saver = getPassengersSaver(busId);
		if (!saver) {
			// A new bus: kept in the store and saved when the bus is.
			if (!savesToServer && appStore.bus.objectId === busId) {
				applySnapshot(appStore.bus.passengers, change(getSnapshot(appStore.bus.passengers) as any[]));
				return true;
			}
			Alert.alert("Not saved", "This bus is no longer open. Open it again and repeat your last change.");
			return false;
		}
		setSaveState(key, "saving");
		try {
			await saver(change);
			setSaveState(key, "saved");
			return true;
		} catch (err: any) {
			setSaveState(key, undefined);
			Alert.alert("Not saved", err?.message || "Please try again.");
			return false;
		}
	};

	const saveFields = (key: SaveKey, fields: any) =>
		save(key, (passengers) => passengers.map((p) => (p.mobileNumber === mobileNumber ? { ...p, ...fields } : p)));

	// ---------- name ----------

	const onEditName = () => {
		setNameValue(passenger.name);
		setNameError("");
		refNameSheet.current?.open();
	};

	const onSaveName = async () => {
		const name = nameValue.trim();
		if (!name) { setNameError("Enter the passenger's name"); return; }
		if (name === passenger.name || await saveFields("name", { name })) refNameSheet.current?.close();
	};

	// ---------- places ----------

	const onPlacePress = (place: Place): void => {
		navigation.navigate("LocationAdd", {
			id: place.id,
			latitude: place.latitude,
			longitude: place.longitude,
			placeName: place.name,
			returnroute: "BusPassengerEditScreen",
			mobileNumber,
			name: passenger.name,
		});
	};

	// The map page comes back here with the chosen place in the params.
	useEffect(() => {
		const place = PLACES[params.id];
		if (!place || !params.placeName || !passenger) return;
		const { field, key } = place;
		const fields = { [field]: params.placeName, [field + "Latitude"]: params.latitude, [field + "Longitude"]: params.longitude };
		if (Object.keys(fields).every((name) => passenger[name] === fields[name])) return;
		saveFields(key, fields);
	}, [route.params]);

	// ---------- travel days ----------

	// Shown straight away; dropped once saved, or when saving fails so the saved days show again.
	const [tappedDays, setTappedDays] = useState<Partial<Record<DaysField, string>>>({});
	const unsavedDays = useRef<Partial<Record<DaysField, { value: string; timer: ReturnType<typeof setTimeout> }>>>({});
	const lastTap = useRef<Partial<Record<DaysField, number>>>({});

	const saveDays = async (field: DaysField) => {
		const unsaved = unsavedDays.current[field];
		if (!unsaved) return;
		clearTimeout(unsaved.timer);
		unsavedDays.current[field] = undefined;
		const tap = lastTap.current[field];
		await saveFields(DAYS_KEY[field], { [field]: unsaved.value });
		if (lastTap.current[field] === tap) setTappedDays((prev) => ({ ...prev, [field]: undefined }));
	};

	const onDaysChange = (field: DaysField, days: number[]) => {
		const value = days.join(",");
		lastTap.current[field] = (lastTap.current[field] || 0) + 1;
		setTappedDays((prev) => ({ ...prev, [field]: value }));
		clearTimeout(unsavedDays.current[field]?.timer);
		unsavedDays.current[field] = { value, timer: setTimeout(() => saveDays(field), DAYS_SAVE_DELAY) };
	};

	// Leaving before the delay is over: save now.
	useEffect(() => () => {
		saveDays("journeyWeekdays");
		saveDays("returnJourneyWeekdays");
	}, []);

	const daysOf = (field: DaysField): number[] => parseDays(tappedDays[field] ?? passenger[field]).sort();

	// ---------- other ----------

	const onWatchersPress = (): void => {
		navigation.navigate("BusPassengersWatchers", { readOnly: false, passengerMobileNumber: mobileNumber });
	};

	const onRemovePress = (): void => {
		Alert.alert("Remove passenger?", `${passenger.name || "This passenger"} will be removed from this bus.`, [
			{ text: "Cancel", style: "cancel" },
			{
				text: "Remove",
				style: "destructive",
				onPress: async () => {
					if (await save("remove", (passengers) => passengers.filter((p) => p.mobileNumber !== mobileNumber))) navigation.goBack();
				},
			},
		]);
	};

	const renderSaveState = (key: SaveKey) => {
		if (states[key] === "saving") return <ActivityIndicator size="small" color={PRIMARY} />;
		if (states[key] !== "saved") return null;
		return (
			<View style={styles.savedBadge}>
				<MaterialIcons name="check" size={12} color="#047857" />
				<Text style={styles.savedText}>Saved</Text>
			</View>
		);
	};

	const renderHeader = () => (
		<TopNavigation
			style={styles.header}
			alignment="center"
			title={props => <Text {...props} style={styles.headerTitle}>Edit Passenger</Text>}
			accessoryLeft={() => <BackButton onPress={navigation.goBack} />} />
	);

	if (!passenger) {
		return (
			<View style={styles.screen}>
				{renderHeader()}
				<View style={styles.notFound}>
					<MaterialIcons name="person-off" size={40} color="#A5B4FC" />
					<Text style={styles.notFoundText}>This passenger isn't on the bus. Go back to the passenger list.</Text>
				</View>
			</View>
		);
	}

	const watcherCount = passenger.watchers?.length || 0;
	const removing = states.remove === "saving";

	return (
		<View style={styles.screen}>
			{renderHeader()}

			<ScrollView contentContainerStyle={[styles.content, { paddingBottom: 24 + insets.bottom }]}>
				<View style={styles.autosave}>
					<MaterialIcons name={savesToServer ? "cloud-done" : "info-outline"} size={14} color="#6B7280" />
					<Text style={styles.autosaveText}>{savesToServer ? "Changes save as you make them" : "Changes are saved when you create the bus"}</Text>
				</View>

				<TouchableOpacity
					style={[styles.card, styles.row]}
					activeOpacity={0.7}
					onPress={onEditName}
					accessibilityRole="button"
					accessibilityLabel={`Edit name, ${passenger.name || "not set"}`}>
					<PersonAvatar key={mobileNumber} name={passenger.name} mobileNumber={mobileNumber} size={56} />
					<View style={styles.info}>
						<Text style={styles.name} numberOfLines={2}>{passenger.name || "Unnamed passenger"}</Text>
						<Text style={styles.number}>{mobileNumber}</Text>
						<PassengerStatusBadge status={passenger.status} />
					</View>
					{renderSaveState("name")}
					<MaterialIcons name="edit" size={18} color="#9CA3AF" />
				</TouchableOpacity>

				<JourneyCard
					title="Journey"
					icon="east"
					color="#047857"
					background="#D1FAE5"
					pickup={{ id: "passenger-journeystarts", name: passenger.journeyStart, latitude: passenger.journeyStartLatitude, longitude: passenger.journeyStartLongitude }}
					dropOff={{ id: "passenger-journeyends", name: passenger.journeyEnd, latitude: passenger.journeyEndLatitude, longitude: passenger.journeyEndLongitude }}
					days={daysOf("journeyWeekdays")}
					onDaysChange={(days) => onDaysChange("journeyWeekdays", days)}
					onPlacePress={onPlacePress}
					accessory={renderSaveState("journey")} />

				<JourneyCard
					title="Return Journey"
					icon="west"
					color="#0E7490"
					background="#CFFAFE"
					pickup={{ id: "passenger-returnjourneystarts", name: passenger.returnJourneyStart, latitude: passenger.returnJourneyStartLatitude, longitude: passenger.returnJourneyStartLongitude }}
					dropOff={{ id: "passenger-returnjourneyends", name: passenger.returnJourneyEnd, latitude: passenger.returnJourneyEndLatitude, longitude: passenger.returnJourneyEndLongitude }}
					days={daysOf("returnJourneyWeekdays")}
					onDaysChange={(days) => onDaysChange("returnJourneyWeekdays", days)}
					onPlacePress={onPlacePress}
					accessory={renderSaveState("returnJourney")} />

				<TouchableOpacity
					style={[styles.card, styles.row]}
					activeOpacity={0.7}
					onPress={onWatchersPress}
					accessibilityRole="button"
					accessibilityLabel={`Watchers, ${watcherCount}`}>
					<View style={styles.watchersIcon}>
						<MaterialIcons name="visibility" size={20} color={PRIMARY} />
					</View>
					<View style={styles.info}>
						<Text style={styles.cardTitle}>Watchers</Text>
						<Text style={styles.watchersText}>
							{watcherCount === 0 ? "No watchers yet" : watcherCount === 1 ? "1 person" : `${watcherCount} people`}
						</Text>
					</View>
					<MaterialIcons name="chevron-right" size={24} color="#9CA3AF" />
				</TouchableOpacity>

				<TouchableOpacity style={styles.removeButton} activeOpacity={0.7} disabled={removing} onPress={onRemovePress} accessibilityRole="button">
					{removing ? <ActivityIndicator size="small" color="#DC2626" /> : <MaterialIcons name="person-remove" size={18} color="#DC2626" />}
					<Text style={styles.removeText}>{removing ? "Removing…" : "Remove passenger"}</Text>
				</TouchableOpacity>
			</ScrollView>

			{/* Name editor */}
			<RBSheet ref={refNameSheet} draggable height={260} customStyles={{ container: styles.sheet, draggableIcon: styles.sheetHandle }}>
				<View style={styles.sheetBody}>
					<Text style={styles.sheetTitle}>Name</Text>
					<View style={[styles.inputBox, !!nameError && styles.inputBoxError]}>
						<MaterialIcons name="person-outline" size={18} color={nameError ? "#DC2626" : PRIMARY} />
						<TextInput
							style={styles.input}
							placeholder="Passenger's name"
							placeholderTextColor="#6B7280"
							value={nameValue}
							onChangeText={(v) => { setNameValue(v); setNameError(""); }}
							autoFocus
							autoCapitalize="words"
							autoCorrect={false}
							returnKeyType="done"
							onSubmitEditing={onSaveName}
							selectionColor={PRIMARY}
							cursorColor={PRIMARY}
							accessibilityLabel="Passenger's name" />
					</View>
					{nameError ? <Text style={styles.errorText}>{nameError}</Text> : null}
					<TouchableOpacity
						style={[styles.saveButton, states.name === "saving" && { opacity: 0.7 }]}
						activeOpacity={0.85}
						disabled={states.name === "saving"}
						onPress={onSaveName}
						accessibilityRole="button">
						{states.name === "saving" ? <ActivityIndicator color="#fff" /> : <Text style={styles.saveText}>Save</Text>}
					</TouchableOpacity>
				</View>
			</RBSheet>
		</View>
	);
};

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: "#F5F7FF" },
	header: { backgroundColor: "#F5F7FF" },
	headerTitle: { fontSize: 18, fontWeight: "600", color: "#1E1B4B" },
	content: { padding: 16, gap: 14 },
	autosave: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 },
	autosaveText: { fontSize: 12, color: "#6B7280" },
	card: {
		backgroundColor: "#FFFFFF",
		borderRadius: 18,
		padding: 16,
		shadowColor: "#312E81",
		shadowOpacity: 0.08,
		shadowRadius: 10,
		shadowOffset: { width: 0, height: 4 },
		elevation: 3,
	},
	row: { flexDirection: "row", alignItems: "center", gap: 14 },
	info: { flex: 1 },
	name: { fontSize: 18, fontWeight: "700", color: "#1E1B4B" },
	number: { fontSize: 14, color: "#6B7280", marginTop: 2 },
	savedBadge: { flexDirection: "row", alignItems: "center", gap: 3, backgroundColor: "#D1FAE5", borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
	savedText: { fontSize: 11, fontWeight: "700", color: "#047857" },
	watchersIcon: { width: 36, height: 36, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: "#EEF2FF" },
	cardTitle: { fontSize: 16, fontWeight: "700", color: "#1E1B4B" },
	watchersText: { fontSize: 13, color: "#6B7280", marginTop: 2 },
	removeButton: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, minHeight: 48 },
	removeText: { fontSize: 15, fontWeight: "600", color: "#DC2626" },
	notFound: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12, padding: 32 },
	notFoundText: { fontSize: 14, color: "#6B7280", textAlign: "center" },
	sheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24 },
	sheetHandle: { backgroundColor: "#D1D5DB" },
	sheetBody: { paddingHorizontal: 20, paddingTop: 4 },
	sheetTitle: { fontSize: 18, fontWeight: "700", color: "#1E1B4B", marginBottom: 14 },
	inputBox: {
		flexDirection: "row",
		alignItems: "center",
		gap: 10,
		height: 48,
		borderRadius: 12,
		borderWidth: 1,
		borderColor: PRIMARY,
		backgroundColor: "#FFFFFF",
		paddingHorizontal: 12,
	},
	inputBoxError: { borderColor: "#DC2626" },
	input: { flex: 1, height: "100%", padding: 0, fontSize: 16, color: "#1E1B4B" },
	errorText: { fontSize: 13, color: "#DC2626", marginTop: 6 },
	saveButton: { height: 48, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: PRIMARY, marginTop: 16 },
	saveText: { fontSize: 16, fontWeight: "700", color: "#FFFFFF" },
});

export default observer(BusPassengersEdit);
