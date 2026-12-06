import { TopNavigation } from "@ui-kitten/components";
import React from "react";
import { StyleSheet,  Text as RNText } from "react-native";

import { SafeAreaLayout } from "../../components/safe-area-layout.component";
import ContentView from "../../layouts/service-bus/user-profile";
import { BackButton } from "../../components/back-button.component";

export const UserProfileScreen = ({ navigation }): React.ReactElement => {
	const renderBackAction = (): React.ReactElement => (
		<BackButton onPress={onBackPress} />
	);
	
	const onBackPress = () => {
		navigation && navigation.navigate("BusHome", {reload: false});
	};

	return (
		<SafeAreaLayout style={styles.container} insets="top">
			<TopNavigation
				style={styles.header}
				title={() => (
					<RNText style={styles.headerTitle}>Profile</RNText>
				)}
				accessoryLeft={renderBackAction}
			/>
			<ContentView navigation={navigation} />
		</SafeAreaLayout>
	);
};

const styles = StyleSheet.create({
	container: {
		flex: 1,
		backgroundColor: "#F5F7FF",
	},
	header: {
		backgroundColor: "#F5F7FF",
	},
	headerTitle: {
		fontSize: 20,
		fontWeight: "800",
		color: "#1E1B4B",
	},
});