import React from "react";
import TransportServicePeopleList from "../transportservice-people/people-list";

const TransportserviceDriversList = ({ navigation }): React.ReactElement => (
	<TransportServicePeopleList navigation={navigation} kind="driver" />
);

export default TransportserviceDriversList;
