import { TopNavigation } from "@ui-kitten/components";
import React from "react";
import { StyleSheet } from "react-native";

import { SafeAreaLayout } from "../../components/safe-area-layout.component";
import ContentView from "../../layouts/social/profile-settings-1";
import { BackButton } from "../../components/back-button.component";

export const ProfileSettings1Screen = ({ navigation }): React.ReactElement => {
	const renderBackAction = (): React.ReactElement => (
		<BackButton onPress={navigation.goBack} />
	);

	return (
		<SafeAreaLayout style={styles.container} insets="top">
			<TopNavigation title="Profile" accessoryLeft={renderBackAction} />
			<ContentView navigation={navigation} />
		</SafeAreaLayout>
	);
};

const styles = StyleSheet.create({
	container: {
		flex: 1,
	},
});
