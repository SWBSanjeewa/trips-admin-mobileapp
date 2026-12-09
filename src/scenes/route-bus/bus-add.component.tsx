import { TopNavigation } from "@ui-kitten/components";
import React from "react";
import { StyleSheet ,Text} from "react-native";

import { PlusOutlineIcon } from "../../components/icons";
import { SafeAreaLayout } from "../../components/safe-area-layout.component";
import ContentView from "../../layouts/route-bus/bus-add";
import AppStore from "../../store/AppStore";
import { observer, inject} from "mobx-react";
import { useStore } from "mobx-store-provider";
import { BackButton } from "../../components/back-button.component";

export const RouteBusAddScreen = ({ navigation }): React.ReactElement => {

	const appStore = useStore(AppStore);

	const onBackPress = () => {
		appStore.routeBus.reset();	
		navigation.popTo('RouteBusList', {reload: false, routeType: "route"});
		
	};

	const renderBackAction = (): React.ReactElement => (
		<BackButton onPress={onBackPress} />
	);


	return (
		<SafeAreaLayout style={styles.container} insets="top">
			<TopNavigation title={props => (
				<Text {...props} style={{fontWeight: "500", fontSize: 18}}>
				Add Route Bus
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