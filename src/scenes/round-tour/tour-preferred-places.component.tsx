import { TopNavigation } from "@ui-kitten/components";
import React from "react";
import { StyleSheet, Text } from "react-native";

import { SafeAreaLayout } from "../../components/safe-area-layout.component";
import { BackButton } from "../../components/back-button.component";
import ContentView from "../../layouts/round-tour/tour-preferred-places";
import { placeKindOf } from "../../app/preferred-places";

export const TourPreferredPlacesScreen = ({ navigation, route }: any): React.ReactElement => (
	<SafeAreaLayout style={styles.container} insets="top">
		<TopNavigation
			title={props => <Text {...props} style={styles.title} numberOfLines={1}>{`${route.params?.comfortClass || ""} ${placeKindOf(route.params?.kind).title}`.trim()}</Text>}
			accessoryLeft={() => <BackButton onPress={navigation.goBack} />}
		/>
		<ContentView />
	</SafeAreaLayout>
);

const styles = StyleSheet.create({
	container: { flex: 1 },
	title: { fontWeight: "600", fontSize: 18, color: "#1E1B4B" },
});
