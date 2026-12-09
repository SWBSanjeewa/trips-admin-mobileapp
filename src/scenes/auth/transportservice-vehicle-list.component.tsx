import { TopNavigation, TopNavigationAction } from "@ui-kitten/components";
import React from "react";
import { StyleSheet, Text } from "react-native";
import { useRoute } from "@react-navigation/native";
import { PlusOutlineIcon } from "../../components/icons";
import { SafeAreaLayout } from "../../components/safe-area-layout.component";
import ContentView from "../../layouts/service-bus/vehicle-list";
import AppStore from "../../store/AppStore";
import { useStore } from "mobx-store-provider";
import { BackButton } from "../../components/back-button.component";

export const TransportServiceVehicleListScreen = ({ navigation }): React.ReactElement => {

	const appStore = useStore(AppStore);
	const route = useRoute<any>();
	const pickMode = route.params?.viewFrom === "tour-schedule";

	const onBackPress = () => {
		appStore.vehicle.reset();
		appStore.vehicles.reset();
		navigation.goBack();
	};

	const renderBackAction = (): React.ReactElement => (
		<BackButton onPress={onBackPress} />
	);

	const renderAddAction = (): React.ReactElement => (
		<TopNavigationAction icon={PlusOutlineIcon} onPress={() => navigation.setParams({ addRequest: Date.now() })} />
	);

	return (
		<SafeAreaLayout style={styles.container} insets="top">
			<SafeAreaLayout style={styles.container} insets="bottom">
				<TopNavigation
					title={() => (
						<Text style={{ fontWeight: "500", fontSize: 18 }}>
							{pickMode ? "Choose Vehicle" : "Vehicles"}
						</Text>
					)}
					accessoryLeft={renderBackAction}
					accessoryRight={pickMode ? undefined : renderAddAction} />
				<ContentView navigation={navigation} />
			</SafeAreaLayout>
		</SafeAreaLayout>
	);
};

const styles = StyleSheet.create({
	container: {
		flex: 1,
		backgroundColor: "#F5F7FF",
	},
});
