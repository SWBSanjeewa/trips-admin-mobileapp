import React, { useEffect } from "react";
import { useStore } from "mobx-store-provider";

import AppStore from "../../store/AppStore";
import ContentView from "../../layouts/round-tour/tour-details";

export const TourDetailsScreen = ({ navigation }): React.ReactElement => {

	const appStore = useStore(AppStore);

	// Add Tour fills in the same store object, so leave it empty for the next tour.
	useEffect(() => () => appStore.tour.reset(), []);

	return <ContentView navigation={navigation} />;
};
