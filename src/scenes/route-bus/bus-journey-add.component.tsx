import { TopNavigation } from "@ui-kitten/components";
import React from "react";
import { StyleSheet, Text } from "react-native";
import { SafeAreaLayout } from "../../components/safe-area-layout.component";
import ContentView from "../../layouts/route-bus/bus-journey-add";
import { useRoute } from "@react-navigation/native";
import { BackButton } from "../../components/back-button.component";

export const RouteBusJourneyAddScreen = ({ navigation }): React.ReactElement => {

	const route = useRoute<any>();
	const isReturn = route.params?.journeyType === "RouteBusReturnJourney";

	const renderBackAction = (): React.ReactElement => (
		<BackButton onPress={() => navigation.goBack()} />
	);

	return (
		<SafeAreaLayout style={styles.container} insets="top">
			<TopNavigation
				title={() => (
					<Text style={{ fontWeight: "500", fontSize: 18 }}>
						{isReturn ? "Return Journey" : "Journey"}
					</Text>
				)}
				accessoryLeft={renderBackAction} />
			<ContentView navigation={navigation} />
		</SafeAreaLayout>
	);
};

const styles = StyleSheet.create({
	container: {
		flex: 1,
		backgroundColor: "#F5F7FF",
	},
});
