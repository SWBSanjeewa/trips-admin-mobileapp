import { TopNavigation } from "@ui-kitten/components";
import React from "react";
import { StyleSheet ,Text} from "react-native";

import { PlusOutlineIcon } from "../../components/icons";
import { SafeAreaLayout } from "../../components/safe-area-layout.component";
import ContentView from "../../layouts/round-tour/tour-schedule-add";
import AppStore from "../../store/AppStore";
import { observer, inject} from "mobx-react";
import { useStore } from "mobx-store-provider";
import { BackButton } from "../../components/back-button.component";
import { useRoute } from "@react-navigation/native";

export const TourScheduleAddScreen = ({ navigation }): React.ReactElement => {

	const appStore = useStore(AppStore);
	const route = useRoute<any>();
	const isEdit = !!route.params?.id;

	const onBackPress = () => {
		// Edit Schedule still has to save its last change from it; opening the form fills or clears it anyway.
		if (!isEdit) appStore.tourSchedule.reset();
		appStore.bus.setRouteType("tour");
		// Return to the schedules screen this was opened from, keeping its tour id.
		if (navigation.canGoBack()) {
			navigation.goBack();
		} else {
			navigation.navigate("TourSchedules", {id: appStore.tour.id});
		}
		
	};

	const renderBackAction = (): React.ReactElement => (
		<BackButton onPress={onBackPress} />
	);


	return (
		<SafeAreaLayout style={styles.container} insets="top">
			<TopNavigation title={props => (
				<Text {...props} style={{fontWeight: "500", fontSize: 18}}>
				{isEdit ? "Edit Schedule" : "Add Schedule"}
				</Text>)} accessoryLeft={renderBackAction} />
			<ContentView navigation={navigation} />
		</SafeAreaLayout>
	);
};

const styles = StyleSheet.create({
	container: {
		flex: 1,
	},
});