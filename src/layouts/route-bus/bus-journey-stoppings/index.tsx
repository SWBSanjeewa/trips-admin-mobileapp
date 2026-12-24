import React from "react";
import { useRoute } from "@react-navigation/native";

import JourneyStopsMap from "../../service-bus/journey-stops-map";

/** A route bus's journey or return journey stops on the map, as on service buses. */
export default (): React.ReactElement => {
	const route: any = useRoute();
	const journeyType = route.params?.journeyType === "RouteBusReturnJourney" ? "ReturnJourney" : "Journey";
	return <JourneyStopsMap journeyType={journeyType} source="routeBus" />;
};
