import { TopNavigation } from "@ui-kitten/components";
import React from "react";
import { StyleSheet ,Text} from "react-native";

import { PlusOutlineIcon } from "../../components/icons";
import { SafeAreaLayout } from "../../components/safe-area-layout.component";
import ContentView from "../../layouts/service-bus/bus-returnjourney-list";
import { BackButton } from "../../components/back-button.component";

export const BusReturnJourneyListScreen = ({ navigation }): React.ReactElement => {
	const renderBackAction = (): React.ReactElement => (
		<BackButton onPress={navigation.goBack} />
	);

	
	

	return (
		<SafeAreaLayout style={styles.container} insets="top">
			<TopNavigation style={{ backgroundColor: "#F5F7FF" }} title={props => (
				<Text {...props} style={{fontWeight: "600", fontSize: 18, color: "#1E1B4B"}}>
				Return Journey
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