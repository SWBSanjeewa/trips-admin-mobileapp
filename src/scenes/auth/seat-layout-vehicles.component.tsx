import { TopNavigation } from "@ui-kitten/components";
import React from "react";
import { StyleSheet, Text } from "react-native";

import { SafeAreaLayout } from "../../components/safe-area-layout.component";
import { BackButton } from "../../components/back-button.component";
import ContentView from "../../layouts/service-bus/seat-layout-vehicles";

// The vehicles that use one seat layout; the layout's name is the title.
export const SeatLayoutVehiclesScreen = ({ navigation, route }: any): React.ReactElement => (
	<SafeAreaLayout style={styles.container} insets="top">
		<TopNavigation
			title={props => <Text {...props} style={styles.title} numberOfLines={1}>{route.params?.title || "Vehicles"}</Text>}
			accessoryLeft={() => <BackButton onPress={navigation.goBack} />}
		/>
		<ContentView navigation={navigation} />
	</SafeAreaLayout>
);

const styles = StyleSheet.create({
	container: { flex: 1 },
	title: { fontWeight: "600", fontSize: 18, color: "#1E1B4B" },
});
