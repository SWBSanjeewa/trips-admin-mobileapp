import { TopNavigation } from "@ui-kitten/components";
import React from "react";
import { StyleSheet ,Text} from "react-native";

import { PlusOutlineIcon } from "../../components/icons";
import { SafeAreaLayout } from "../../components/safe-area-layout.component";
import ContentView from "../../layouts/route-bus/bus-journey-add";
import { useRoute } from "@react-navigation/native";
import { BackButton } from "../../components/back-button.component";

export const RouteBusJourneyAddScreen = ({ navigation }): React.ReactElement => {

	const route = useRoute();

	const renderBackAction = (): React.ReactElement => (
		<BackButton onPress={onBackPress} />
	);

	const onBackPress = (): void => {
		navigation && navigation.navigate("RouteBusAdd");
	};


	return (
		<SafeAreaLayout style={styles.container} insets="top">
		<TopNavigation title={props => (
			<Text {...props} style={{fontWeight: "500", fontSize: 18}}>
				{route.params?.journeyType == "RouteBusReturnJourney" && (
					<>Route Bus Return Journey Add</>
				)}
				{route.params?.journeyType == "RouteBusJourney" && (
					<>Route Bus Journey Add</>
				)}
			
			</Text>)} accessoryLeft={renderBackAction} />
		<ContentView navigation={navigation} />
	</SafeAreaLayout>
	);
};

const styles = StyleSheet.create({
	container: {
		flex: 1,
	},
});