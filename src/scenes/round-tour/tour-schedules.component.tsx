import { TopNavigation } from "@ui-kitten/components";
import React from "react";
import { StyleSheet,Text,SafeAreaView} from "react-native";
import { SafeAreaLayout } from "../../components/safe-area-layout.component";
import ContentView from "../../layouts/round-tour/tour-schedules";
import { BackButton } from "../../components/back-button.component";

export const TourSchedulesScreen = ({ navigation }): React.ReactElement => {

	const renderBackAction = (): React.ReactElement => (
		<BackButton onPress={navigation.goBack} />
	);

	return (		
		
		<ContentView navigation={navigation} />
	);
};

const styles = StyleSheet.create({
	container: {
		flex: 1,
	},
});