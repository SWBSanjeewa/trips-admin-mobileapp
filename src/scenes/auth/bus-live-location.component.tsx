import { TopNavigation } from "@ui-kitten/components";
import React from "react";
import { format } from "date-fns";
import { StyleSheet, Text } from "react-native";
import { SafeAreaLayout } from "../../components/safe-area-layout.component";
import ContentView from "../../layouts/service-bus/bus-live-location";
import { BackButton } from "../../components/back-button.component";

export const BusLiveLocationScreen = ({ navigation, route }): React.ReactElement => {
	const journey = route?.params?.journeyType === "ReturnJourney" ? "Return Journey" : "Journey";
	const renderBackAction = (): React.ReactElement => (
		<BackButton onPress={navigation.goBack} />
	);

	return (
		<SafeAreaLayout style={styles.container} insets="top">
			<TopNavigation
				style={styles.header}
				title={(props) => <Text {...props} style={styles.title}>Live Location</Text>}
				subtitle={(props) => <Text {...props} style={styles.subtitle}>{journey} · {format(new Date(), "EEE, d MMMM")}</Text>}
				accessoryLeft={renderBackAction}
			/>
			<ContentView navigation={navigation} />
		</SafeAreaLayout>
	);
};

const styles = StyleSheet.create({
	container: {
		flex: 1,
		backgroundColor: "#F5F7FF",
	},
	header: {
		backgroundColor: "#F5F7FF",
	},
	title: {
		fontWeight: "600",
		fontSize: 18,
		color: "#1E1B4B",
	},
	subtitle: {
		fontSize: 13,
		fontWeight: "500",
		color: "#6B7280",
		marginTop: 2,
	},
});
