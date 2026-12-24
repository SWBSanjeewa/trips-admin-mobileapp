import { TopNavigation } from "@ui-kitten/components";
import React from "react";
import { StyleSheet, Text } from "react-native";

import { SafeAreaLayout } from "../../components/safe-area-layout.component";
import { BackButton } from "../../components/back-button.component";
import ContentView from "../../layouts/service-bus/admin-dashboard";

/** Numbers about the whole app, for admins; opened from the profile page. */
export const AdminDashboardScreen = ({ navigation }: any): React.ReactElement => (
	<SafeAreaLayout style={styles.container} insets="top">
		<TopNavigation
			style={{ backgroundColor: "#F5F7FF" }}
			title={props => <Text {...props} style={styles.title} numberOfLines={1}>Dashboard</Text>}
			accessoryLeft={() => <BackButton onPress={navigation.goBack} />}
		/>
		<ContentView />
	</SafeAreaLayout>
);

const styles = StyleSheet.create({
	container: { flex: 1, backgroundColor: "#F5F7FF" },
	title: { fontWeight: "600", fontSize: 18, color: "#1E1B4B" },
});
