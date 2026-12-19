import React from "react";
import { StyleSheet } from "react-native";

import { SafeAreaLayout } from "../../../components/safe-area-layout.component";
import BusSchedule from "./extra/bus-schedule.component";

// Ends above the home indicator, like Bus Details.
export default ({ navigation }: any): React.ReactElement => {
	return (
		<SafeAreaLayout style={styles.screen} insets="bottom">
			<BusSchedule navigation={navigation}/>
		</SafeAreaLayout>
	);
};

const styles = StyleSheet.create({
	screen: {
		flex: 1,
		backgroundColor: "#F5F7FF",
	},
});
