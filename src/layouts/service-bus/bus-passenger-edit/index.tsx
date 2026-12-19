import React, { useRef, useState } from "react";
import { Alert, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { usePreventRemove } from "@react-navigation/native";
import { TopNavigation } from "@ui-kitten/components";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { observer } from "mobx-react";
import { useStore } from "mobx-store-provider";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import AppStore from "../../../store/AppStore";
import { BackButton } from "../../../components/back-button.component";
import { JourneyCard, parseDays, Place } from "../../../components/passenger-journey-card.component";
import { PassengerStatusBadge } from "../../../components/passenger-status-badge.component";
import { PersonAvatar } from "../../../components/person-avatar.component";

const PRIMARY = "#4F46E5";

// The map page writes the chosen place into these fields of the passenger being edited.
const PLACE_FIELDS = [
	"journeyStart", "journeyStartLatitude", "journeyStartLongitude",
	"journeyEnd", "journeyEndLatitude", "journeyEndLongitude",
	"returnJourneyStart", "returnJourneyStartLatitude", "returnJourneyStartLongitude",
	"returnJourneyEnd", "returnJourneyEndLatitude", "returnJourneyEndLongitude",
] as const;

const sameDays = (days: number[], saved?: string): boolean =>
	days.join(",") === parseDays(saved).sort().join(",");

const BusPassengersEdit = ({ navigation }): React.ReactElement => {
	const appStore = useStore(AppStore);
	const insets = useSafeAreaInsets();
	const passenger = appStore.wipPassenger;
	const saved = appStore.bus.passengers.find(p => p.mobileNumber === passenger.mobileNumber);
	const watcherCount = saved?.watchers?.length || 0;

	const [journeyDays, setJourneyDays] = useState(() => parseDays(passenger.journeyWeekdays).sort());
	const [returnJourneyDays, setReturnJourneyDays] = useState(() => parseDays(passenger.returnJourneyWeekdays).sort());
	const [nameError, setNameError] = useState("");

	const changed = !!saved && (
		passenger.name.trim() !== saved.name.trim()
		|| PLACE_FIELDS.some(field => passenger[field] !== saved[field])
		|| !sameDays(journeyDays, saved.journeyWeekdays)
		|| !sameDays(returnJourneyDays, saved.returnJourneyWeekdays)
	);

	// Going back with unsaved changes asks first; saving and removing leave straight away.
	const leaving = useRef(false);
	usePreventRemove(changed, ({ data }) => {
		if (leaving.current) {
			navigation.dispatch(data.action);
			return;
		}
		Alert.alert("Discard changes?", "Your changes to this passenger haven't been saved.", [
			{ text: "Keep editing", style: "cancel" },
			{ text: "Discard", style: "destructive", onPress: () => navigation.dispatch(data.action) },
		]);
	});

	const leave = (): void => {
		leaving.current = true;
		navigation.goBack();
	};

	const onNameChange = (value: string): void => {
		passenger.updateName(value);
		if (nameError) setNameError("");
	};

	const onSavePress = (): void => {
		const name = passenger.name.trim();
		if (!name) {
			setNameError("Enter the passenger's name");
			return;
		}
		// Edit Bus sends the list to the server shortly after it changes.
		appStore.bus.updatePassenger(
			name, passenger.mobileNumber,
			passenger.journeyStart, passenger.journeyStartLatitude, passenger.journeyStartLongitude,
			passenger.journeyEnd, passenger.journeyEndLatitude, passenger.journeyEndLongitude,
			passenger.returnJourneyStart, passenger.returnJourneyStartLatitude, passenger.returnJourneyStartLongitude,
			passenger.returnJourneyEnd, passenger.returnJourneyEndLatitude, passenger.returnJourneyEndLongitude,
			journeyDays.join(","), returnJourneyDays.join(","),
		);
		leave();
	};

	const onRemovePress = (): void => {
		Alert.alert("Remove passenger?", `${passenger.name.trim() || "This passenger"} will be removed from this bus.`, [
			{ text: "Cancel", style: "cancel" },
			{
				text: "Remove",
				style: "destructive",
				onPress: () => {
					appStore.bus.deletePassenger(passenger.mobileNumber);
					leave();
				},
			},
		]);
	};

	const onPlacePress = (place: Place): void => {
		navigation.navigate("LocationAdd", {
			id: place.id,
			latitude: place.latitude,
			longitude: place.longitude,
			placeName: place.name,
			returnroute: "BusPassengerEditScreen",
			mobileNumber: passenger.mobileNumber,
			name: passenger.name,
		});
	};

	const onWatchersPress = (): void => {
		navigation.navigate("BusPassengersWatchers", { readOnly: false, passengerMobileNumber: passenger.mobileNumber });
	};

	return (
		<View style={styles.screen}>
			<TopNavigation
				style={styles.header}
				alignment="center"
				title={props => <Text {...props} style={styles.headerTitle}>Edit Passenger</Text>}
				accessoryLeft={() => <BackButton onPress={navigation.goBack} />} />

			<ScrollView style={styles.scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
				<View style={styles.card}>
					<View style={styles.row}>
						<PersonAvatar key={passenger.mobileNumber} name={passenger.name} mobileNumber={passenger.mobileNumber} size={56} />
						<View style={styles.info}>
							<Text style={styles.number}>{passenger.mobileNumber}</Text>
							<PassengerStatusBadge status={saved?.status || passenger.status} />
						</View>
					</View>
					<Text style={styles.label}>Name</Text>
					<View style={[styles.field, !!nameError && styles.fieldError]}>
						<MaterialIcons name="person-outline" size={20} color={PRIMARY} />
						<TextInput
							style={styles.input}
							value={passenger.name}
							onChangeText={onNameChange}
							placeholder="Passenger's name"
							placeholderTextColor="#6B7280"
							selectionColor={PRIMARY}
							autoCapitalize="words"
							autoCorrect={false}
							returnKeyType="done"
							accessibilityLabel="Passenger's name" />
					</View>
					{nameError ? <Text style={styles.errorText}>{nameError}</Text> : null}
				</View>

				<JourneyCard
					title="Journey"
					icon="east"
					color="#047857"
					background="#D1FAE5"
					pickup={{ id: "passenger-journeystarts", name: passenger.journeyStart, latitude: passenger.journeyStartLatitude, longitude: passenger.journeyStartLongitude }}
					dropOff={{ id: "passenger-journeyends", name: passenger.journeyEnd, latitude: passenger.journeyEndLatitude, longitude: passenger.journeyEndLongitude }}
					days={journeyDays}
					onDaysChange={setJourneyDays}
					onPlacePress={onPlacePress} />

				<JourneyCard
					title="Return Journey"
					icon="west"
					color="#0E7490"
					background="#CFFAFE"
					pickup={{ id: "passenger-returnjourneystarts", name: passenger.returnJourneyStart, latitude: passenger.returnJourneyStartLatitude, longitude: passenger.returnJourneyStartLongitude }}
					dropOff={{ id: "passenger-returnjourneyends", name: passenger.returnJourneyEnd, latitude: passenger.returnJourneyEndLatitude, longitude: passenger.returnJourneyEndLongitude }}
					days={returnJourneyDays}
					onDaysChange={setReturnJourneyDays}
					onPlacePress={onPlacePress} />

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

				<TouchableOpacity style={styles.removeButton} activeOpacity={0.7} onPress={onRemovePress} accessibilityRole="button">
					<MaterialIcons name="person-remove" size={18} color="#DC2626" />
					<Text style={styles.removeText}>Remove passenger</Text>
				</TouchableOpacity>
			</ScrollView>

			<View style={[styles.footer, { paddingBottom: 12 + insets.bottom }]}>
				<TouchableOpacity
					style={[styles.saveButton, !changed && styles.saveButtonDisabled]}
					activeOpacity={0.85}
					disabled={!changed}
					onPress={onSavePress}
					accessibilityRole="button"
					accessibilityState={{ disabled: !changed }}>
					<Text style={[styles.saveText, !changed && styles.saveTextDisabled]}>Save changes</Text>
				</TouchableOpacity>
			</View>
		</View>
	);
};

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: "#F5F7FF" },
	header: { backgroundColor: "#F5F7FF" },
	headerTitle: { fontSize: 18, fontWeight: "600", color: "#1E1B4B" },
	scroll: { flex: 1 },
	content: { padding: 16, paddingBottom: 24, gap: 14 },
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
	number: { fontSize: 16, fontWeight: "600", color: "#1E1B4B" },
	label: { fontSize: 12, fontWeight: "600", color: "#6B7280", marginTop: 16, marginBottom: 6 },
	field: {
		flexDirection: "row",
		alignItems: "center",
		gap: 10,
		height: 48,
		borderRadius: 12,
		borderWidth: 1,
		borderColor: "#E5E7EB",
		backgroundColor: "#F9FAFB",
		paddingHorizontal: 12,
	},
	fieldError: { borderColor: "#DC2626" },
	input: { flex: 1, height: "100%", padding: 0, fontSize: 16, color: "#1E1B4B" },
	errorText: { fontSize: 13, color: "#DC2626", marginTop: 6 },
	watchersIcon: { width: 36, height: 36, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: "#EEF2FF" },
	cardTitle: { fontSize: 16, fontWeight: "700", color: "#1E1B4B" },
	watchersText: { fontSize: 13, color: "#6B7280", marginTop: 2 },
	removeButton: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, minHeight: 48 },
	removeText: { fontSize: 15, fontWeight: "600", color: "#DC2626" },
	footer: { paddingHorizontal: 16, paddingTop: 12, backgroundColor: "#FFFFFF", borderTopWidth: 1, borderTopColor: "#EEF0F6" },
	saveButton: { height: 50, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: PRIMARY },
	saveButtonDisabled: { backgroundColor: "#E5E7EB" },
	saveText: { fontSize: 16, fontWeight: "700", color: "#FFFFFF" },
	saveTextDisabled: { color: "#6B7280" },
});

export default observer(BusPassengersEdit);
