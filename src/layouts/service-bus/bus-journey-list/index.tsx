import React from "react";
import JourneyStops from "../journey-stops";

const BusJourneyList = ({ navigation }): React.ReactElement => (
	<JourneyStops navigation={navigation} journeyType="Journey" />
);

export default BusJourneyList;
