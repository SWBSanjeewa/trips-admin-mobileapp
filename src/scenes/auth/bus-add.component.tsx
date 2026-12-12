import { TopNavigation } from "@ui-kitten/components";
import React from "react";
import { StyleSheet ,Text} from "react-native";

import { PlusOutlineIcon } from "../../components/icons";
import { SafeAreaLayout } from "../../components/safe-area-layout.component";
import ContentView from "../../layouts/service-bus/bus-add";
import AppStore from "../../store/AppStore";
import { observer, inject} from "mobx-react";
import { useStore } from "mobx-store-provider";
import { BackButton } from "../../components/back-button.component";
import { useRoute } from "@react-navigation/native";
import { routeTypes, routeTypeLabel } from "../../app/routes-common";

export const BusAddScreen = ({ navigation }): React.ReactElement => {

	const appStore = useStore(AppStore);
	const route = useRoute<any>();
	// Same source as the Add Bus form: the route type passed from the bus home / bus list.
	const routeType: string = route.params?.routeType || appStore.bus.routeType || routeTypes[0].name;

	const onAddDriverPress = () => {
		appStore.bus.reset();	
		navigation.popTo('BusList', {reload: false, routeType});
	};

	const renderBackAction = (): React.ReactElement => (
		<BackButton onPress={onAddDriverPress} />
	);


	return (
		<SafeAreaLayout style={styles.container} insets="top">
			<TopNavigation style={{ backgroundColor: "#F5F7FF" }} title={props => (
				<Text {...props} style={{fontWeight: "600", fontSize: 18, color: "#1E1B4B"}}>
					Add {routeTypeLabel(routeType)} Bus
				</Text>)} accessoryLeft={renderBackAction} />
			<ContentView navigation={navigation} />
		</SafeAreaLayout>
	);
};

const styles = StyleSheet.create({
	container: {
		flex: 1,
		backgroundColor: "#F5F7FF",
	},
});