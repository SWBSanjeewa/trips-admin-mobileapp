import { TopNavigation, TopNavigationAction } from "@ui-kitten/components";
import React from "react";
import { StyleSheet, Text as RNText } from "react-native";
import { useRoute } from "@react-navigation/native";
import { SafeAreaLayout } from "../../components/safe-area-layout.component";
import ContentView from "../../layouts/route-bus/bus-journey-timetables-edit";
import { PlusOutlineIcon } from "../../components/icons";
import { BackButton } from "../../components/back-button.component";

export const RouteBusJourneyTimetablesEditScreen = ({ navigation }): React.ReactElement => {

	const route = useRoute<any>();
	const isReturn = route.params?.journeyType === "RouteBusReturnJourney";

	const renderBackAction = (): React.ReactElement => (
		<BackButton onPress={() => navigation.goBack()} />
	);

	const renderAddAction = (): React.ReactElement => (
		<TopNavigationAction icon={PlusOutlineIcon} onPress={() => navigation.setParams({ addRequest: Date.now() })} />
	);

	return (
		<SafeAreaLayout style={styles.container} insets="top">
			<TopNavigation
				title={() => (
					<RNText style={{ fontWeight: "500", fontSize: 18 }}>
						{isReturn ? "Return Journey Timetables" : "Journey Timetables"}
					</RNText>
				)}
				accessoryLeft={renderBackAction}
				accessoryRight={renderAddAction} />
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
