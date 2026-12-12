import { TopNavigation } from "@ui-kitten/components";
import React from "react";
import { StyleSheet, Text } from "react-native";

import { SafeAreaLayout } from "../../components/safe-area-layout.component";
import { BackButton } from "../../components/back-button.component";
import ContentView from "../../layouts/service-bus/bus-edit";

export const BusEditScreen = ({ navigation }): React.ReactElement => {

	// The form saves as it goes, and asks before leaving only if something couldn't be saved.
	const renderBackAction = (): React.ReactElement => (
		<BackButton onPress={() => navigation.goBack()} />
	);

	return (
		<SafeAreaLayout style={styles.container} insets="top">
			<TopNavigation style={{ backgroundColor: "#F5F7FF" }} title={props => (
				<Text {...props} style={{fontWeight: "600", fontSize: 18, color: "#1E1B4B"}}>
					Edit Bus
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
