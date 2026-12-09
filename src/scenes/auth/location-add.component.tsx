import React from "react";
import { StyleSheet, View } from "react-native";
import ContentView from "../../layouts/service-bus/location-add";

// Full-screen map; the layout handles safe-area insets for its floating controls.
export const LocationAddScreen = ({ navigation }): React.ReactElement => (
	<View style={styles.container}>
		<ContentView navigation={navigation} />
	</View>
);

const styles = StyleSheet.create({
	container: { flex: 1 },
});
