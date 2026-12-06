import { Divider, TopNavigation } from "@ui-kitten/components";
import React from "react";
import { StyleSheet } from "react-native";

import { SafeAreaLayout } from "../../components/safe-area-layout.component";
import ContentView from "../../layouts/dashboards/settings";
import { BackButton } from "../../components/back-button.component";

export const SettingsScreen = ({ navigation }): React.ReactElement => {
	const renderBackAction = (): React.ReactElement => (
		<BackButton onPress={navigation.goBack} />
	);

	return (
		<SafeAreaLayout style={styles.container} insets="top">
			<TopNavigation title="Settings" accessoryLeft={renderBackAction} />
			<Divider />
			<ContentView />
		</SafeAreaLayout>
	);
};

const styles = StyleSheet.create({
	container: {
		flex: 1,
	},
});
