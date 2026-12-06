import { TopNavigation } from "@ui-kitten/components";
import React from "react";
import { StyleSheet } from "react-native";

import { SafeAreaLayout } from "../../components/safe-area-layout.component";
import ContentView from "../../layouts/social/profile-5";
import { BackButton } from "../../components/back-button.component";

export const Profile5Screen = ({ navigation }): React.ReactElement => {
	const renderBackAction = (): React.ReactElement => (
		<BackButton onPress={navigation.goBack} />
	);

	return (
		<SafeAreaLayout style={styles.container} insets="top">
			<TopNavigation title="Profile" accessoryLeft={renderBackAction} />
			<ContentView />
		</SafeAreaLayout>
	);
};

const styles = StyleSheet.create({
	container: {
		flex: 1,
	},
});
