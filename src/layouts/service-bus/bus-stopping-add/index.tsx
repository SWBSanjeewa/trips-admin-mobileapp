import React, { useState } from "react";
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { TopNavigation } from "@ui-kitten/components";
import { useRoute } from "@react-navigation/native";
import { observer } from "mobx-react";
import { useStore } from "mobx-store-provider";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import AppStore from "../../../store/AppStore";
import { BackButton } from "../../../components/back-button.component";
import { StopFields } from "../journey-stops/stop-fields.component";
import { stopTime } from "../journey-stops/stop-time";

const PRIMARY = "#4F46E5";

const BusStoppingAdd = ({ navigation }): React.ReactElement => {

	// The place and its position live in the params: the location picker returns its choice through them.
	const params: any = useRoute().params;
	const { place, latitude, longitude, journeyType } = params;
	// Where to insert the stop; 0 or missing adds it to the end.
	const insertAt: number = params.index || 0;

	const bus = useStore(AppStore).bus;
	const insets = useSafeAreaInsets();
	const [time, setTime] = useState("");
	const [showErrors, setShowErrors] = useState(false);
	const [addedCount, setAddedCount] = useState(0);

	const isReturn = journeyType === "ReturnJourney";
	const stops: any[] = (isReturn ? bus.returnJourney : bus.journey).stoppings.slice();
	const position = insertAt || stops.length;
	const previous = stops[position - 1];
	const color = isReturn ? "#0E7490" : "#047857";
	const tint = isReturn ? "#CFFAFE" : "#D1FAE5";

	// After adding some stops the empty form has nothing to save, so the main button just finishes.
	const isDone = addedCount > 0 && !place && !time;

	const save = (): boolean => {
		if (!place || !time) {
			setShowErrors(true);
			return false;
		}
		if (isReturn) {
			if (insertAt) bus.addReturnJourneyStoppingAtIndex(place, latitude, longitude, insertAt, time);
			else bus.addReturnJourneyStopping(place, latitude, longitude, time);
		} else {
			if (insertAt) bus.addJourneyStoppingAtIndex(place, latitude, longitude, insertAt, time);
			else bus.addJourneyStopping(place, latitude, longitude, time);
		}
		return true;
	};

	const onSavePress = () => {
		if (isDone || save()) navigation.popTo(isReturn ? "BusReturnJourneyList" : "BusJourneyList");
	};

	const onAddAnotherPress = () => {
		if (!save()) return;
		navigation.setParams({
			place: undefined, latitude: undefined, longitude: undefined,
			index: insertAt ? insertAt + 1 : 0,
		});
		setTime("");
		setShowErrors(false);
		setAddedCount(addedCount + 1);
	};

	const onLocationPress = () =>
		navigation.navigate("LocationAdd", {
			id: "stopping", journeyType, latitude, longitude, placeName: place || "",
			index: insertAt, returnroute: "BusStoppingAddScreen",
		});

	return (
		<View style={styles.screen}>
			<TopNavigation
				style={styles.header}
				title={() => <Text style={styles.headerTitle}>Add Stopping</Text>}
				accessoryLeft={() => <BackButton onPress={navigation.goBack} />} />

			<ScrollView style={styles.screen} contentContainerStyle={styles.content}>

				{/* Where the new stop goes */}
				<View style={styles.summary}>
					<View style={[styles.badge, { backgroundColor: tint }]}>
						<Text style={[styles.badgeText, { color }]}>{position + 1}</Text>
					</View>
					<View style={{ flex: 1 }}>
						<Text style={styles.summaryTitle}>{isReturn ? "Return journey" : "Journey"} · Stop {position + 1}</Text>
						<Text style={styles.summaryText} numberOfLines={2}>
							{previous
								? `After ${[previous.place || "unnamed stop", stopTime(previous)].filter(Boolean).join(" · ")}`
								: "This is where the journey starts"}
						</Text>
					</View>
				</View>

				{addedCount > 0 ? (
					<View style={styles.added} accessibilityLiveRegion="polite">
						<MaterialIcons name="check-circle" size={18} color="#047857" />
						<Text style={styles.addedText}>{addedCount} {addedCount === 1 ? "stop" : "stops"} added</Text>
					</View>
				) : null}

				<Text style={styles.sectionTitle}>STOP DETAILS</Text>
				<StopFields
					place={place}
					latitude={latitude}
					longitude={longitude}
					time={time}
					suggestedTime={stopTime(previous)}
					showErrors={showErrors}
					onLocationPress={onLocationPress}
					onTimeChange={setTime} />
			</ScrollView>

			<View style={[styles.footer, { paddingBottom: 12 + insets.bottom }]}>
				{!isDone ? (
					<TouchableOpacity style={[styles.btn, styles.secondaryBtn]} activeOpacity={0.85} onPress={onAddAnotherPress} accessibilityRole="button">
						<Text style={[styles.btnText, { color: PRIMARY }]}>Save & Add Next</Text>
					</TouchableOpacity>
				) : null}
				<TouchableOpacity style={[styles.btn, styles.primaryBtn]} activeOpacity={0.85} onPress={onSavePress} accessibilityRole="button">
					<Text style={styles.btnText}>{isDone ? "Done" : "Save Stop"}</Text>
				</TouchableOpacity>
			</View>
		</View>
	);
};

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: "#F5F7FF" },
	header: { backgroundColor: "#F5F7FF" },
	headerTitle: { fontWeight: "600", fontSize: 18, color: "#1E1B4B" },
	content: { padding: 16, paddingBottom: 24 },
	sectionTitle: { marginTop: 18, marginBottom: 8, marginLeft: 4, fontSize: 12, fontWeight: "700", color: "#6B7280", letterSpacing: 0.8 },

	summary: {
		flexDirection: "row", alignItems: "center", backgroundColor: "#fff", borderRadius: 18, padding: 14,
		shadowColor: "#312E81", shadowOpacity: 0.08, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 3,
	},
	badge: { width: 44, height: 44, borderRadius: 14, alignItems: "center", justifyContent: "center", marginRight: 12 },
	badgeText: { fontSize: 18, fontWeight: "800" },
	summaryTitle: { fontSize: 16, fontWeight: "800", color: "#1E1B4B" },
	summaryText: { fontSize: 13, color: "#6B7280", marginTop: 2 },

	added: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 12, backgroundColor: "#D1FAE5", borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10 },
	addedText: { fontSize: 13, fontWeight: "700", color: "#047857" },

	footer: { flexDirection: "row", gap: 10, paddingHorizontal: 16, paddingTop: 12, backgroundColor: "#F5F7FF", borderTopWidth: 1, borderTopColor: "#E5E7EB" },
	btn: { flex: 1, alignItems: "center", justifyContent: "center", borderRadius: 16, paddingVertical: 15, paddingHorizontal: 8 },
	primaryBtn: { backgroundColor: PRIMARY },
	secondaryBtn: { backgroundColor: "#EEF2FF" },
	btnText: { color: "#fff", fontSize: 15, fontWeight: "700" },
});

export default observer(BusStoppingAdd);
