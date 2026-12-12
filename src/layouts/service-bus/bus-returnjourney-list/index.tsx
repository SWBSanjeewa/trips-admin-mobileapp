import React from "react";
import JourneyStops from "../journey-stops";

const BusReturnJourneyList = ({ navigation }): React.ReactElement => (
	<JourneyStops navigation={navigation} journeyType="ReturnJourney" />
);

export default BusReturnJourneyList;
