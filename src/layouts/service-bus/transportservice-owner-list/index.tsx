import React from "react";
import TransportServicePeopleList from "../transportservice-people/people-list";

const TransportserviceOwnerList = ({ navigation }): React.ReactElement => (
	<TransportServicePeopleList navigation={navigation} kind="owner" />
);

export default TransportserviceOwnerList;
