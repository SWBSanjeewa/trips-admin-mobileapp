import { TopNavigation } from "@ui-kitten/components";
import React from "react";
import { StyleSheet, Text } from "react-native";

import { SafeAreaLayout } from "../../components/safe-area-layout.component";
import { BackButton } from "../../components/back-button.component";
import ContentView from "../../layouts/service-bus/parking-location-map";

// A transport service's parking locations on the map; the service's name is the title.
export const ParkingLocationMapScreen = ({ navigation, route }: any): React.ReactElement => (
	<SafeAreaLayout style={styles.container} insets="top">
		<TopNavigation
			title={props => <Text {...props} style={styles.title} numberOfLines={1}>{route.params?.serviceName || "Parking Locations"}</Text>}
			accessoryLeft={() => <BackButton onPress={navigation.goBack} />}
		/>
		<ContentView />
	</SafeAreaLayout>
);

const styles = StyleSheet.create({
	container: { flex: 1 },
	title: { fontWeight: "600", fontSize: 18, color: "#1E1B4B" },
});
