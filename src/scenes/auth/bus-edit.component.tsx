import { TopNavigation } from "@ui-kitten/components";
import React from "react";
import { StyleSheet, Text } from "react-native";
import { observer } from "mobx-react";
import { useStore } from "mobx-store-provider";

import { SafeAreaLayout } from "../../components/safe-area-layout.component";
import { BackButton } from "../../components/back-button.component";
import AppStore from "../../store/AppStore";
import { routeTypeLabel } from "../../app/routes-common";
import ContentView from "../../layouts/service-bus/bus-edit";

// Observes the bus so the title follows its service type when that is changed on this page.
export const BusEditScreen = observer(({ navigation }: any): React.ReactElement => {

	const appStore = useStore(AppStore);
	// Read here, not in the title callback, which renders outside this observer.
	const title = `Edit ${routeTypeLabel(appStore.bus.routeType) || "Bus"}`;

	// The form saves as it goes, and asks before leaving only if something couldn't be saved.
	const renderBackAction = (): React.ReactElement => (
		<BackButton onPress={() => navigation.goBack()} />
	);

	return (
		<SafeAreaLayout style={styles.container} insets="top">
			<TopNavigation style={{ backgroundColor: "#F5F7FF" }} title={props => (
				<Text {...props} style={{fontWeight: "600", fontSize: 18, color: "#1E1B4B"}}>
					{title}
				</Text>)} accessoryLeft={renderBackAction} />
			<ContentView navigation={navigation} />
		</SafeAreaLayout>
	);
});

const styles = StyleSheet.create({
	container: {
		flex: 1,
		backgroundColor: "#F5F7FF",
	},
});
