import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, Linking, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { useRoute } from "@react-navigation/native";
import { TopNavigation } from "@ui-kitten/components";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { observer } from "mobx-react";
import { useStore } from "mobx-store-provider";
import { applySnapshot, getSnapshot } from "mobx-state-tree";
import RBSheet from "react-native-raw-bottom-sheet";
//Dont update  "* as Contacts" to "Contacts"
import * as Contacts from "expo-contacts";

import AppStore from "../../../store/AppStore";
import { BackButton } from "../../../components/back-button.component";
import { PersonAvatar } from "../../../components/person-avatar.component";
import { getPassengersSaver, PassengersChange } from "../../../services/bus-passengers-saver";
import { fullNumber } from "../../../services/phone-number";

const PRIMARY = "#4F46E5";
const MAX_WATCHERS = 3;

type Watcher = { name: string; mobileNumber: string };
type Step = "choose" | "manual" | "edit";
const SHEET_HEIGHTS: Record<Step, number> = { choose: 250, manual: 380, edit: 330 };

/**
 * The people who follow one passenger's journeys. Every change saves as it is made, like Edit Passenger.
 */
const BusPassengersWatchersList = ({ navigation }): React.ReactElement => {
	const route = useRoute<any>();
	const readOnly = !!route.params?.readOnly;
	const passengerNumber: string = route.params?.passengerMobileNumber;

	const appStore = useStore(AppStore);
	const [busId] = useState<string>(() => appStore.bus.objectId);
	const [savesToServer] = useState(() => !!getPassengersSaver(busId));

	const passenger = appStore.bus.passengers.find(p => p.mobileNumber === passengerNumber);
	const watchers: Watcher[] = (passenger?.watchers || []).slice();
	const isFull = watchers.length >= MAX_WATCHERS;

	// One sheet with steps. Two sheets closing together, or one closing under the contact picker,
	// can leave an invisible layer on iOS that blocks every touch.
	const refSheet = useRef<any>(null);
	const [step, setStep] = useState<Step>("choose");
	const pickContactNext = useRef(false);

	const [name, setName] = useState("");
	const [mobileNumber, setMobileNumber] = useState("");
	const [nameError, setNameError] = useState("");
	const [numberError, setNumberError] = useState("");
	const [saving, setSaving] = useState(false);

	// ---------- saving ----------

	const isSamePerson = (a: string, b: string) =>
		fullNumber(a, appStore.bus.countryCode) === fullNumber(b, appStore.bus.countryCode);

	const saveWatchers = async (change: (list: any[]) => any[]): Promise<boolean> => {
		const changePassengers: PassengersChange = (passengers) =>
			passengers.map((p) => (p.mobileNumber === passengerNumber ? { ...p, watchers: change(p.watchers || []) } : p));
		const saver = getPassengersSaver(busId);
		if (!saver) {
			// A new bus: kept in the store and saved when the bus is.
			if (!savesToServer && appStore.bus.objectId === busId) {
				applySnapshot(appStore.bus.passengers, changePassengers(getSnapshot(appStore.bus.passengers) as any[]));
				return true;
			}
			Alert.alert("Not saved", "This bus is no longer open. Open it again and repeat your last change.");
			return false;
		}
		setSaving(true);
		try {
			await saver(changePassengers);
			return true;
		} catch (err: any) {
			Alert.alert("Not saved", err?.message || "Please try again.");
			return false;
		} finally {
			setSaving(false);
		}
	};

	const addWatcher = (watcherName: string, number: string) =>
		saveWatchers((list) => [...list, { name: watcherName, mobileNumber: number }]);

	// Why this number can't be added, or "".
	const numberProblem = (number: string): string => {
		if (!/^\+\d{9,15}$/.test(number)) return "Enter a full mobile number, like +94771234567";
		if (watchers.some((w) => isSamePerson(w.mobileNumber, number))) return "This person is already a watcher";
		return "";
	};

	// ---------- sheet ----------

	const resetForm = () => {
		setName("");
		setMobileNumber("");
		setNameError("");
		setNumberError("");
	};

	// Opening an open sheet again grows it to its new height.
	useEffect(() => {
		if (step !== "choose") refSheet.current?.open();
	}, [step]);

	const onAddPress = () => refSheet.current?.open();

	const onManualPress = () => {
		resetForm();
		setStep("manual");
	};

	const onWatcherPress = (watcher: Watcher) => {
		resetForm();
		setName(watcher.name);
		setMobileNumber(watcher.mobileNumber);
		setStep("edit");
	};

	// The contact picker opens once the sheet is gone; see onSheetGone.
	const onPhoneBookPress = () => {
		pickContactNext.current = true;
		refSheet.current?.close();
	};

	const onSheetGone = () => {
		if (!pickContactNext.current) return;
		pickContactNext.current = false;
		pickContact();
	};

	const onSheetClosed = () => {
		setStep("choose");
		// iOS is still removing the sheet here and reports the end through the modal's onDismiss.
		if (Platform.OS !== "ios") onSheetGone();
	};

	const pickContact = async () => {
		try {
			const { status } = await Contacts.requestPermissionsAsync();
			if (status !== "granted") {
				Alert.alert("Contacts are turned off", "Allow access to contacts in Settings, or enter the watcher manually.");
				return;
			}
			const contact = await Contacts.presentContactPickerAsync();
			if (!contact) return;
			const contactName = contact.name
				|| [contact.firstName, contact.middleName, contact.lastName].filter(Boolean).join(" ").trim();
			const number = fullNumber(contact.phoneNumbers?.[0]?.number, appStore.bus.countryCode);
			const problem = number ? numberProblem(number) : "This contact has no phone number";
			if (problem) {
				Alert.alert("Not added", problem);
				return;
			}
			await addWatcher(contactName || number, number);
		} catch (err) {
			console.log(err);
			Alert.alert("Couldn't open your contacts", "Please try again, or enter the watcher manually.");
		}
	};

	const onSavePress = async () => {
		const newName = name.trim();
		const noName = newName ? "" : "Enter the watcher's name";
		setNameError(noName);
		if (step === "edit") {
			if (noName) return;
			const saved = await saveWatchers((list) => list.map((w) => (w.mobileNumber === mobileNumber ? { ...w, name: newName } : w)));
			if (saved) refSheet.current?.close();
			return;
		}
		const number = fullNumber(mobileNumber, appStore.bus.countryCode);
		const problem = mobileNumber.trim() ? numberProblem(number) : "Enter a mobile number";
		setNumberError(problem);
		if (noName || problem) return;
		if (await addWatcher(newName, number)) refSheet.current?.close();
	};

	const onRemovePress = () => {
		Alert.alert("Remove watcher?", `${name.trim() || mobileNumber} will no longer follow ${passenger?.name || "this passenger"}.`, [
			{ text: "Cancel", style: "cancel" },
			{
				text: "Remove",
				style: "destructive",
				onPress: async () => {
					if (await saveWatchers((list) => list.filter((w) => w.mobileNumber !== mobileNumber))) refSheet.current?.close();
				},
			},
		]);
	};

	const onCallPress = (number: string) => {
		Linking.openURL("tel:" + number).catch(() => {});
	};

	// ---------- page ----------

	const renderWatcher = (watcher: Watcher) => (
		<TouchableOpacity
			key={watcher.mobileNumber}
			style={[styles.card, styles.row]}
			activeOpacity={0.7}
			disabled={readOnly || saving}
			onPress={() => onWatcherPress(watcher)}
			accessibilityRole={readOnly ? undefined : "button"}
			accessibilityLabel={`${watcher.name}, ${watcher.mobileNumber}`}
			accessibilityHint={readOnly ? undefined : "Edit or remove this watcher"}>
			<PersonAvatar name={watcher.name} mobileNumber={watcher.mobileNumber} />
			<View style={styles.info}>
				<Text style={styles.name} numberOfLines={1}>{watcher.name || "Unnamed watcher"}</Text>
				<Text style={styles.number}>{watcher.mobileNumber}</Text>
			</View>
			{watcher.mobileNumber ? (
				<TouchableOpacity
					style={styles.callButton}
					onPress={() => onCallPress(watcher.mobileNumber)}
					hitSlop={6}
					accessibilityRole="button"
					accessibilityLabel={`Call ${watcher.name || "watcher"}`}>
					<MaterialIcons name="call" size={18} color="#047857" />
				</TouchableOpacity>
			) : null}
			{!readOnly ? <MaterialIcons name="edit" size={18} color="#9CA3AF" /> : null}
		</TouchableOpacity>
	);

	const renderChoice = (icon: keyof typeof MaterialIcons.glyphMap, color: string, tint: string, title: string, hint: string, onPress: () => void) => (
		<TouchableOpacity onPress={onPress} style={styles.choice} activeOpacity={0.8} accessibilityRole="button">
			<View style={[styles.choiceIcon, { backgroundColor: tint }]}>
				<MaterialIcons name={icon} size={18} color={color} />
			</View>
			<View style={styles.info}>
				<Text style={styles.choiceTitle}>{title}</Text>
				<Text style={styles.choiceHint}>{hint}</Text>
			</View>
			<MaterialIcons name="chevron-right" size={22} color="#9CA3AF" />
		</TouchableOpacity>
	);

	return (
		<View style={styles.screen}>
			<TopNavigation
				style={styles.header}
				alignment="center"
				title={props => <Text {...props} style={styles.headerTitle}>Watchers</Text>}
				accessoryLeft={() => <BackButton onPress={navigation.goBack} />} />

			<ScrollView contentContainerStyle={styles.content}>
				<View style={[styles.card, styles.row]}>
					<View style={styles.summaryIcon}>
						<MaterialIcons name="visibility" size={22} color={PRIMARY} />
					</View>
					<View style={styles.info}>
						<Text style={styles.name}>{readOnly ? `${watchers.length} ${watchers.length === 1 ? "watcher" : "watchers"}` : `${watchers.length} of ${MAX_WATCHERS} watchers`}</Text>
						{passenger?.name ? <Text style={styles.number} numberOfLines={1}>Following {passenger.name}</Text> : null}
					</View>
					{saving ? <ActivityIndicator size="small" color={PRIMARY} /> : !readOnly && passenger && !isFull ? (
						<TouchableOpacity style={styles.addButton} onPress={onAddPress} activeOpacity={0.85} accessibilityRole="button" accessibilityLabel="Add watcher">
							<MaterialIcons name="person-add-alt-1" size={18} color="#FFFFFF" />
							<Text style={styles.addButtonText}>Add</Text>
						</TouchableOpacity>
					) : null}
				</View>

				{watchers.map(renderWatcher)}

				{watchers.length === 0 ? (
					<View style={styles.empty}>
						<View style={styles.emptyIcon}>
							<MaterialIcons name="visibility" size={36} color={PRIMARY} />
						</View>
						<Text style={styles.emptyTitle}>No watchers yet</Text>
						<Text style={styles.emptyText}>
							{readOnly
								? "People who follow this passenger's journeys will show here."
								: "Add a parent, partner or friend so they can see this bus and follow its journeys."}
						</Text>
					</View>
				) : !readOnly && isFull ? (
					<Text style={styles.note}>That's the most watchers a passenger can have. Remove one to add another.</Text>
				) : null}
			</ScrollView>

			{/* Add (choose how, then the form) or edit a watcher */}
			<RBSheet ref={refSheet} draggable height={SHEET_HEIGHTS[step]} customStyles={{ container: styles.sheet, draggableIcon: styles.sheetHandle }}
				onClose={onSheetClosed} customModalProps={{ onDismiss: onSheetGone }}>
				{step === "choose" ? (
					<View style={styles.sheetBody}>
						<Text style={styles.sheetTitle}>Add Watcher</Text>
						{renderChoice("contacts", PRIMARY, "#EEF2FF", "From phone book", "Pick a contact", onPhoneBookPress)}
						{renderChoice("edit", "#047857", "#D1FAE5", "Enter manually", "Type a name and number", onManualPress)}
					</View>
				) : (
					<View style={styles.sheetBody}>
						<Text style={styles.sheetTitle}>{step === "edit" ? "Edit Watcher" : "Enter Watcher"}</Text>

						<Text style={styles.label}>Name</Text>
						<TextInput
							style={[styles.input, !!nameError && styles.inputError]}
							placeholder="Watcher's name"
							placeholderTextColor="#6B7280"
							selectionColor={PRIMARY}
							autoCapitalize="words"
							autoCorrect={false}
							value={name}
							onChangeText={(value) => { setName(value); setNameError(""); }}
							accessibilityLabel="Watcher's name" />
						{nameError ? <Text style={styles.errorText}>{nameError}</Text> : null}

						{step === "edit" ? <Text style={styles.sheetNumber}>{mobileNumber}</Text> : (
							<>
								<Text style={styles.label}>Mobile number</Text>
								<TextInput
									style={[styles.input, !!numberError && styles.inputError]}
									placeholder="+94771234567"
									placeholderTextColor="#6B7280"
									selectionColor={PRIMARY}
									keyboardType="phone-pad"
									value={mobileNumber}
									onChangeText={(value) => { setMobileNumber(value); setNumberError(""); }}
									accessibilityLabel="Mobile number" />
								{numberError ? <Text style={styles.errorText}>{numberError}</Text> : null}
							</>
						)}

						<TouchableOpacity style={[styles.saveButton, saving && { opacity: 0.7 }]} onPress={onSavePress} disabled={saving} activeOpacity={0.85} accessibilityRole="button">
							{saving ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.saveText}>{step === "edit" ? "Save" : "Add Watcher"}</Text>}
						</TouchableOpacity>

						{step === "edit" ? (
							<TouchableOpacity style={styles.removeButton} onPress={onRemovePress} disabled={saving} activeOpacity={0.7} accessibilityRole="button">
								<MaterialIcons name="person-remove" size={18} color="#DC2626" />
								<Text style={styles.removeText}>Remove watcher</Text>
							</TouchableOpacity>
						) : null}
					</View>
				)}
			</RBSheet>
		</View>
	);
};

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: "#F5F7FF" },
	header: { backgroundColor: "#F5F7FF" },
	headerTitle: { fontSize: 18, fontWeight: "600", color: "#1E1B4B" },
	content: { padding: 16, paddingBottom: 40, gap: 12 },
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
	row: { flexDirection: "row", alignItems: "center", gap: 12 },
	info: { flex: 1 },
	name: { fontSize: 16, fontWeight: "700", color: "#1E1B4B" },
	number: { fontSize: 13, color: "#6B7280", marginTop: 2 },
	summaryIcon: { width: 44, height: 44, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: "#EEF2FF" },
	addButton: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 40, paddingHorizontal: 14, borderRadius: 12, backgroundColor: PRIMARY },
	addButtonText: { fontSize: 14, fontWeight: "700", color: "#FFFFFF" },
	callButton: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: "#D1FAE5" },
	empty: { alignItems: "center", paddingVertical: 40, paddingHorizontal: 24 },
	emptyIcon: { width: 72, height: 72, borderRadius: 36, alignItems: "center", justifyContent: "center", backgroundColor: "#EEF2FF", marginBottom: 14 },
	emptyTitle: { fontSize: 17, fontWeight: "700", color: "#1E1B4B" },
	emptyText: { fontSize: 14, lineHeight: 20, color: "#6B7280", textAlign: "center", marginTop: 6 },
	note: { fontSize: 13, color: "#6B7280", textAlign: "center", paddingHorizontal: 16 },

	sheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24 },
	sheetHandle: { backgroundColor: "#D1D5DB" },
	sheetBody: { paddingHorizontal: 20, paddingTop: 4 },
	sheetTitle: { fontSize: 18, fontWeight: "700", color: "#1E1B4B", marginBottom: 10 },
	choice: { flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: 14, borderWidth: 1, borderColor: "#EEF0F6", marginBottom: 10 },
	choiceIcon: { width: 36, height: 36, borderRadius: 10, alignItems: "center", justifyContent: "center" },
	choiceTitle: { fontSize: 15, fontWeight: "600", color: "#1E1B4B" },
	choiceHint: { fontSize: 12, color: "#6B7280", marginTop: 1 },
	label: { fontSize: 12, fontWeight: "600", color: "#6B7280", marginTop: 8, marginBottom: 6 },
	input: { height: 48, borderRadius: 12, borderWidth: 1, borderColor: "#E5E7EB", backgroundColor: "#F9FAFB", paddingHorizontal: 14, fontSize: 16, color: "#1E1B4B" },
	inputError: { borderColor: "#DC2626" },
	errorText: { fontSize: 13, color: "#DC2626", marginTop: 4 },
	sheetNumber: { fontSize: 14, color: "#6B7280", marginTop: 10 },
	saveButton: { height: 48, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: PRIMARY, marginTop: 16 },
	saveText: { fontSize: 16, fontWeight: "700", color: "#FFFFFF" },
	removeButton: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, minHeight: 48, marginTop: 4 },
	removeText: { fontSize: 15, fontWeight: "600", color: "#DC2626" },
});

export default observer(BusPassengersWatchersList);
