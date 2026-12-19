import { TopNavigation } from "@ui-kitten/components";
import React from "react";
import { StyleSheet, Text } from "react-native";
import { format, isValid, parseISO } from "date-fns";
import { observer } from "mobx-react";
import { useStore } from "mobx-store-provider";
import AppStore from "../../store/AppStore";
import { SafeAreaLayout } from "../../components/safe-area-layout.component";
import { BackButton } from "../../components/back-button.component";
import ContentView from "../../layouts/round-tour/tour-schedule-view";

// Observes the schedule so the title follows its date after an edit.
export const TourScheduleViewScreen = observer(({ navigation, route }: any): React.ReactElement => {
	const appStore = useStore(AppStore);
	const schedule: any = appStore.tourSchedules.tourSchedules.find((s: any) => s.id === route.params?.id);
	const date = parseISO(schedule?.startDate || "");
	const title = isValid(date) ? format(date, "EEE, d MMMM yyyy") : "Schedule Details";

	return (
		<SafeAreaLayout style={styles.container} insets="top">
			<TopNavigation
				title={props => <Text {...props} style={styles.title} numberOfLines={1}>{title}</Text>}
				accessoryLeft={() => <BackButton onPress={navigation.goBack} />}
			/>
			<ContentView />
		</SafeAreaLayout>
	);
});

const styles = StyleSheet.create({
	container: {
		flex: 1,
	},
	title: {
		fontWeight: "600",
		fontSize: 18,
		color: "#1E1B4B",
	},
});
