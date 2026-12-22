import { TopNavigation } from "@ui-kitten/components";
import React from "react";
import { StyleSheet, Text } from "react-native";

import { SafeAreaLayout } from "../../components/safe-area-layout.component";
import { BackButton } from "../../components/back-button.component";
import ContentView from "../../layouts/service-bus/bank-transfers";

export const BankTransfersScreen = ({ navigation }: any): React.ReactElement => (
	<SafeAreaLayout style={styles.container} insets="top">
		<TopNavigation
			style={styles.header}
			title={() => <Text style={styles.title}>Bank Transfers</Text>}
			accessoryLeft={() => <BackButton onPress={navigation.goBack} />}
		/>
		<ContentView />
	</SafeAreaLayout>
);

const styles = StyleSheet.create({
	container: { flex: 1, backgroundColor: "#F5F7FF" },
	header: { backgroundColor: "#F5F7FF" },
	title: { fontSize: 18, fontWeight: "600", color: "#1E1B4B" },
});
