import React, { useState } from "react";
import { Alert, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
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

const BusStoppingEdit = ({ navigation }): React.ReactElement => {

	// The place and its position live in the params: the location picker returns its choice through them.
	const params: any = useRoute().params;
	const { place, latitude, longitude, index, journeyType } = params;
	const bus = useStore(AppStore).bus;
	const insets = useSafeAreaInsets();

	const isReturn = journeyType === "ReturnJourney";
	const stopCount = (isReturn ? bus.returnJourney : bus.journey).stoppings.length;
	const color = isReturn ? "#0E7490" : "#047857";
	const tint = isReturn ? "#CFFAFE" : "#D1FAE5";

	const [savedTime, setSavedTime] = useState(stopTime(params));
	const [time, setTime] = useState(savedTime);
	const [savedPlace, setSavedPlace] = useState({ place, latitude, longitude });
	const [showErrors, setShowErrors] = useState(false);

	const changed = time !== savedTime || place !== savedPlace.place
		|| latitude !== savedPlace.latitude || longitude !== savedPlace.longitude;

	const save = (): boolean => {
		if (!place || !time) {
			setShowErrors(true);
			return false;
		}
		bus.updateStoppingAt(isReturn, index, place, latitude, longitude, time);
		setSavedTime(time);
		setSavedPlace({ place, latitude, longitude });
		return true;
	};

	const backToJourney = () => navigation.popTo(isReturn ? "BusReturnJourneyList" : "BusJourneyList");

	const onSavePress = () => {
		if (save()) backToJourney();
	};

	const onLocationPress = () =>
		navigation.navigate("LocationAdd", {
			id: "stopping-edit", journeyType, latitude, longitude, placeName: place, time,
			oldLatitude: params.oldLatitude, oldLongitude: params.oldLongitude,
			returnroute: "BusStoppingEditScreen", parentReturnRoute: params.returnRoute,
		});

	// Adding finishes on the journey page, so keep any changes made here first.
	const onAddNextPress = () => {
		if (changed && !save()) return;
		navigation.navigate("BusStoppingAddScreen", { index: index + 1, journeyType });
	};

	const onDeletePress = () =>
		Alert.alert("Delete this stop?", `${place || "This stop"} will be removed from the ${isReturn ? "return journey" : "journey"}.`, [
			{ text: "Cancel", style: "cancel" },
			{
				text: "Delete", style: "destructive", onPress: () => {
					bus.deleteStoppingAt(isReturn, index);
					backToJourney();
				},
			},
		]);

	return (
		<View style={styles.screen}>
			<TopNavigation
				style={styles.header}
				title={() => <Text style={styles.headerTitle}>Edit Stopping</Text>}
				accessoryLeft={() => <BackButton onPress={navigation.goBack} />} />

			<ScrollView style={styles.screen} contentContainerStyle={styles.content}>

				{/* Which stop this is */}
				<View style={[styles.card, styles.summary]}>
					<View style={[styles.badge, { backgroundColor: tint }]}>
						<Text style={[styles.badgeText, { color }]}>{index + 1}</Text>
					</View>
					<View style={{ flex: 1 }}>
						<Text style={styles.summaryTitle} numberOfLines={2}>{place || "Unnamed stop"}</Text>
						<Text style={styles.summaryText}>
							{isReturn ? "Return journey" : "Journey"} · Stop {index + 1} of {stopCount}
						</Text>
					</View>
				</View>

				<Text style={styles.sectionTitle}>STOP DETAILS</Text>
				<StopFields
					place={place}
					latitude={latitude}
					longitude={longitude}
					time={time}
					showErrors={showErrors}
					onLocationPress={onLocationPress}
					onTimeChange={setTime} />

				<Text style={styles.sectionTitle}>MORE</Text>
				<View style={[styles.card, styles.rows]}>
					<TouchableOpacity style={styles.row} activeOpacity={0.7} onPress={onAddNextPress} accessibilityRole="button">
						<View style={[styles.tile, { backgroundColor: tint }]}>
							<MaterialIcons name="add-location-alt" size={20} color={color} />
						</View>
						<Text style={[styles.value, styles.rowBody]}>Add a stop after this one</Text>
						<MaterialIcons name="chevron-right" size={22} color="#9CA3AF" />
					</TouchableOpacity>
					<View style={styles.divider} />
					<TouchableOpacity style={styles.row} activeOpacity={0.7} onPress={onDeletePress} accessibilityRole="button">
						<View style={[styles.tile, { backgroundColor: "#FEE2E2" }]}>
							<MaterialIcons name="delete-outline" size={20} color="#DC2626" />
						</View>
						<Text style={[styles.value, styles.rowBody, { color: "#DC2626" }]}>Delete stop</Text>
					</TouchableOpacity>
				</View>
			</ScrollView>

			<View style={[styles.footer, { paddingBottom: 12 + insets.bottom }]}>
				<TouchableOpacity
					style={[styles.primaryBtn, !changed && styles.primaryBtnDisabled]}
					activeOpacity={0.85}
					disabled={!changed}
					onPress={onSavePress}
					accessibilityRole="button"
					accessibilityState={{ disabled: !changed }}>
					<MaterialIcons name="check" size={20} color="#fff" />
					<Text style={styles.primaryBtnText}>Update Stop</Text>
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
	card: {
		backgroundColor: "#fff", borderRadius: 18,
		shadowColor: "#312E81", shadowOpacity: 0.08, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 3,
	},

	summary: { flexDirection: "row", alignItems: "center", padding: 14 },
	badge: { width: 44, height: 44, borderRadius: 14, alignItems: "center", justifyContent: "center", marginRight: 12 },
	badgeText: { fontSize: 18, fontWeight: "800" },
	summaryTitle: { fontSize: 16, fontWeight: "800", color: "#1E1B4B" },
	summaryText: { fontSize: 13, color: "#6B7280", marginTop: 2 },

	rows: { paddingHorizontal: 14, paddingVertical: 4 },
	row: { flexDirection: "row", alignItems: "center", minHeight: 60, paddingVertical: 10 },
	tile: { width: 36, height: 36, borderRadius: 10, alignItems: "center", justifyContent: "center" },
	rowBody: { flex: 1, marginHorizontal: 12 },
	value: { fontSize: 15, fontWeight: "700", color: "#1E1B4B" },
	divider: { height: StyleSheet.hairlineWidth, backgroundColor: "#E5E7EB", marginLeft: 48 },

	footer: { paddingHorizontal: 16, paddingTop: 12, backgroundColor: "#F5F7FF", borderTopWidth: 1, borderTopColor: "#E5E7EB" },
	primaryBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, backgroundColor: PRIMARY, borderRadius: 16, paddingVertical: 15 },
	primaryBtnDisabled: { opacity: 0.45 },
	primaryBtnText: { color: "#fff", fontSize: 16, fontWeight: "700" },
});

export default observer(BusStoppingEdit);
