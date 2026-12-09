import { TopNavigation } from "@ui-kitten/components";
import React from "react";
import { StyleSheet, Text } from "react-native";
import { useRoute } from "@react-navigation/native";

import { SafeAreaLayout } from "../../components/safe-area-layout.component";
import { BackButton } from "../../components/back-button.component";
import ContentView from "../../layouts/route-bus/bus-stopping-edit-edit";

export const RouteBusStoppingEditEditScreen = ({ navigation }): React.ReactElement => {

	const route = useRoute<any>();
	const isReturn = route.params?.journeyType === "RouteBusReturnJourney";

	const renderBackAction = (): React.ReactElement => (
		<BackButton onPress={() => navigation.goBack()} />
	);

	return (
		<SafeAreaLayout style={styles.container} insets="top">
			<TopNavigation
				style={styles.nav}
				title={() => (
					<Text style={styles.title}>{isReturn ? "Edit Return Stop" : "Edit Stop"}</Text>
				)}
				accessoryLeft={renderBackAction}
			/>
			<ContentView navigation={navigation} />
		</SafeAreaLayout>
	);
};

const styles = StyleSheet.create({
	container: { flex: 1, backgroundColor: "#F5F7FF" },
	nav: { backgroundColor: "#F5F7FF" },
	title: { fontWeight: "600", fontSize: 18, color: "#1E1B4B" },
});
