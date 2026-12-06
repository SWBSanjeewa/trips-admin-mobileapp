import { TopNavigation, TopNavigationAction } from "@ui-kitten/components";
import React from "react";
import { Image, StyleSheet } from "react-native";

import { SafeAreaLayout } from "../../components/safe-area-layout.component";
import ContentView from "../../layouts/messaging/chat-2";
import { BackButton } from "../../components/back-button.component";

export const Chat2Screen = ({ navigation }): React.ReactElement => {
	const onProfileActionPress = (): void => {
		navigation.navigate("Profile7");
	};

	const renderBackAction = (): React.ReactElement => (
		<BackButton onPress={navigation.goBack} />
	);

	const renderProfileAction = (): React.ReactElement => (
		<TopNavigationAction icon={renderProfileImage} onPress={onProfileActionPress} />
	);

	const renderProfileImage = (): React.ReactElement => (
		<Image style={styles.profileImage} source={require("../../assets/images/image-app-icon.png")} />
	);

	return (
		<SafeAreaLayout style={styles.container} insets="top">
			<TopNavigation
				title="Helen Kuper"
				subtitle="Last seen just now"
				accessoryLeft={renderBackAction}
				accessoryRight={renderProfileAction}
			/>
			<ContentView />
		</SafeAreaLayout>
	);
};

const styles = StyleSheet.create({
	container: {
		flex: 1,
	},
	profileImage: {
		width: 32,
		height: 32,
		borderRadius: 16,
		tintColor: null,
	},
});
