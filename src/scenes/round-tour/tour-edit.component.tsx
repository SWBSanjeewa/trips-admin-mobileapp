import { TopNavigation } from "@ui-kitten/components";
import React from "react";
import { StyleSheet ,Text} from "react-native";

import { PlusOutlineIcon } from "../../components/icons";
import { SafeAreaLayout } from "../../components/safe-area-layout.component";
import ContentView from "../../layouts/round-tour/tour-edit";
import AppStore from "../../store/AppStore";
import { observer, inject} from "mobx-react";
import { useStore } from "mobx-store-provider";
import { BackButton } from "../../components/back-button.component";

export const TourEditScreen = ({ navigation }): React.ReactElement => {

	const appStore = useStore(AppStore);

	const onBackPress = () => {
		navigation.popTo("TourDetails", {id: appStore.tour.id});
	};

	const renderBackAction = (): React.ReactElement => (
		<BackButton onPress={onBackPress} />
	);


	return (
		<SafeAreaLayout style={styles.container} insets="top">
			<TopNavigation style={{ backgroundColor: "#F5F7FF" }} title={props => (
				<Text {...props} style={{fontWeight: "600", fontSize: 18, color: "#1E1B4B"}}>
				Edit Tour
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