import { TopNavigation } from "@ui-kitten/components";
import React from "react";
import { StyleSheet ,Text} from "react-native";

import { PlusOutlineIcon } from "../../components/icons";
import { SafeAreaLayout } from "../../components/safe-area-layout.component";
import ContentView from "../../layouts/route-bus/bus-journey-stoppings-list-edit";
import { useRoute } from "@react-navigation/native";
import { BackButton } from "../../components/back-button.component";

export const RouteBusJourneyStoppingsListEditScreen = ({ navigation }): React.ReactElement => {
	
	const route = useRoute();

	const onBackPress = (): void => {
		navigation && navigation.navigate("RouteBusEdit",{"journeyType":route.params?.journeyType, "reload": false});
	};

	const renderBackAction = (): React.ReactElement => (
		<BackButton onPress={onBackPress} />
	);


	return (
		<SafeAreaLayout style={styles.container} insets="top">
		<TopNavigation title={props => (
			<Text {...props} style={{fontWeight: "500", fontSize: 18}}>
				{route.params?.journeyType == "RouteBusReturnJourney" && (
					<>Edit Return Journey Stops</>
				)}
				{route.params?.journeyType == "RouteBusJourney" && (
					<>Edit Journey Stops</>
				)}
			</Text>)} accessoryLeft={renderBackAction} />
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