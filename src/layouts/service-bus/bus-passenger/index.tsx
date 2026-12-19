import React from "react";
import { Linking, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { TopNavigation } from "@ui-kitten/components";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { observer } from "mobx-react";
import { useStore } from "mobx-store-provider";

import AppStore from "../../../store/AppStore";
import { BackButton } from "../../../components/back-button.component";
import { JourneyCard, parseDays, Place } from "../../../components/passenger-journey-card.component";
import { PassengerStatusBadge } from "../../../components/passenger-status-badge.component";
import { PersonAvatar } from "../../../components/person-avatar.component";

const PRIMARY = "#4F46E5";

const BusPassenger = ({ navigation }): React.ReactElement => {
	const appStore = useStore(AppStore);
	const passenger = appStore.wipPassenger;
	// The bus keeps the newest status and the watchers; the opened copy has no watchers.
	const saved = appStore.bus.passengers.find(p => p.mobileNumber === passenger.mobileNumber);
	const watcherCount = saved?.watchers?.length || 0;

	const onPlacePress = (place: Place): void => {
		navigation.navigate("LocationAdd", {
			readOnly: true,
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
		navigation.navigate("BusPassengersWatchers", { readOnly: true, passengerMobileNumber: passenger.mobileNumber });
	};

	const onCallPress = (): void => {
		Linking.openURL("tel:" + passenger.mobileNumber).catch(() => {});
	};

	return (
		<View style={styles.screen}>
			<TopNavigation
				style={styles.header}
				alignment="center"
				title={props => <Text {...props} style={styles.headerTitle}>Passenger</Text>}
				accessoryLeft={() => <BackButton onPress={navigation.goBack} />} />

			<ScrollView contentContainerStyle={styles.content}>
				<View style={[styles.card, styles.profile]}>
					<PersonAvatar key={passenger.mobileNumber} name={passenger.name} mobileNumber={passenger.mobileNumber} size={60} />
					<View style={styles.profileInfo}>
						<Text style={styles.name} numberOfLines={2}>{passenger.name || "Unnamed passenger"}</Text>
						{passenger.mobileNumber ? <Text style={styles.number}>{passenger.mobileNumber}</Text> : null}
						<PassengerStatusBadge status={saved?.status || passenger.status} />
					</View>
					{passenger.mobileNumber ? (
						<TouchableOpacity
							style={styles.callButton}
							onPress={onCallPress}
							accessibilityRole="button"
							accessibilityLabel={`Call ${passenger.name || "passenger"}`}>
							<MaterialIcons name="call" size={20} color="#047857" />
						</TouchableOpacity>
					) : null}
				</View>

				<JourneyCard
					title="Journey"
					icon="east"
					color="#047857"
					background="#D1FAE5"
					pickup={{ id: "passenger-journeystarts", name: passenger.journeyStart, latitude: passenger.journeyStartLatitude, longitude: passenger.journeyStartLongitude }}
					dropOff={{ id: "passenger-journeyends", name: passenger.journeyEnd, latitude: passenger.journeyEndLatitude, longitude: passenger.journeyEndLongitude }}
					days={parseDays(passenger.journeyWeekdays)}
					onPlacePress={onPlacePress} />

				<JourneyCard
					title="Return Journey"
					icon="west"
					color="#0E7490"
					background="#CFFAFE"
					pickup={{ id: "passenger-returnjourneystarts", name: passenger.returnJourneyStart, latitude: passenger.returnJourneyStartLatitude, longitude: passenger.returnJourneyStartLongitude }}
					dropOff={{ id: "passenger-returnjourneyends", name: passenger.returnJourneyEnd, latitude: passenger.returnJourneyEndLatitude, longitude: passenger.returnJourneyEndLongitude }}
					days={parseDays(passenger.returnJourneyWeekdays)}
					onPlacePress={onPlacePress} />

				<TouchableOpacity
					style={[styles.card, styles.watchers]}
					activeOpacity={0.7}
					onPress={onWatchersPress}
					accessibilityRole="button"
					accessibilityLabel={`Watchers, ${watcherCount}`}>
					<View style={[styles.cardIcon, { backgroundColor: "#EEF2FF" }]}>
						<MaterialIcons name="visibility" size={20} color={PRIMARY} />
					</View>
					<View style={styles.profileInfo}>
						<Text style={styles.cardTitle}>Watchers</Text>
						<Text style={styles.watchersText}>
							{watcherCount === 0 ? "No watchers yet" : watcherCount === 1 ? "1 person" : `${watcherCount} people`}
						</Text>
					</View>
					<MaterialIcons name="chevron-right" size={24} color="#9CA3AF" />
				</TouchableOpacity>
			</ScrollView>
		</View>
	);
};

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: "#F5F7FF" },
	header: { backgroundColor: "#F5F7FF" },
	headerTitle: { fontSize: 18, fontWeight: "600", color: "#1E1B4B" },
	content: { padding: 16, paddingBottom: 40, gap: 14 },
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
	profile: { flexDirection: "row", alignItems: "center", gap: 14 },
	profileInfo: { flex: 1 },
	name: { fontSize: 18, fontWeight: "700", color: "#1E1B4B" },
	number: { fontSize: 14, color: "#6B7280", marginTop: 2 },
	callButton: {
		width: 44,
		height: 44,
		borderRadius: 22,
		alignItems: "center",
		justifyContent: "center",
		backgroundColor: "#D1FAE5",
	},
	cardIcon: { width: 36, height: 36, borderRadius: 12, alignItems: "center", justifyContent: "center" },
	cardTitle: { fontSize: 16, fontWeight: "700", color: "#1E1B4B" },
	watchers: { flexDirection: "row", alignItems: "center", gap: 12 },
	watchersText: { fontSize: 13, color: "#6B7280", marginTop: 2 },
});

export default observer(BusPassenger);
