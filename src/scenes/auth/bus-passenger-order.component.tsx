import { TopNavigation } from "@ui-kitten/components";
import React from "react";
import { StyleSheet, Text } from "react-native";
import { useRoute } from "@react-navigation/native";

import { SafeAreaLayout } from "../../components/safe-area-layout.component";
import { BackButton } from "../../components/back-button.component";
import ContentView from "../../layouts/service-bus/passenger-order";

/** A journey's passengers in the order the bus picks them up and drops them off. */
export const BusPassengerOrderScreen = ({ navigation }: any): React.ReactElement => {
	const params: any = useRoute().params || {};
	const journey = params.journeyType === "ReturnJourney" ? "Return Journey" : "Journey";
	return (
		<SafeAreaLayout style={styles.container} insets="top">
			<TopNavigation
				style={{ backgroundColor: "#F5F7FF" }}
				title={props => <Text {...props} style={styles.title} numberOfLines={1}>{journey} · Passengers</Text>}
				accessoryLeft={() => <BackButton onPress={navigation.goBack} />}
			/>
			<ContentView />
		</SafeAreaLayout>
	);
};

const styles = StyleSheet.create({
	container: { flex: 1, backgroundColor: "#F5F7FF" },
	title: { fontWeight: "600", fontSize: 18, color: "#1E1B4B" },
});
