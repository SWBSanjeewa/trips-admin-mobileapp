import { TopNavigation, TopNavigationAction } from "@ui-kitten/components";
import React,{useRef} from "react";
import { ScrollView, StyleSheet ,Text} from "react-native";

import { BusSearchIcon } from "../../components/icons";
import { PlusOutlineIcon } from "../../components/icons";
import { SafeAreaLayout } from "../../components/safe-area-layout.component";
import ContentView from "../../layouts/route-bus/bus-list";
import AppStore from "../../store/AppStore";
import { useStore } from "mobx-store-provider";
import { GooglePlacesAutocomplete } from 'react-native-google-places-autocomplete';
import { BackButton } from "../../components/back-button.component";

export const RouteTurnBusListScreen = ({ navigation }): React.ReactElement => {
	
	const refFrom = useRef<typeof GooglePlacesAutocomplete>();

	const refTo = useRef<typeof GooglePlacesAutocomplete>();

	const refScrollView = useRef<typeof ScrollView>();

	const appStore = useStore(AppStore);
	
	const [search, setSearch] = React.useState<boolean>(false);

	const renderAddAction = (): React.ReactElement => (
		<>
		<TopNavigationAction icon={BusSearchIcon} onPress={onBusSearchPress} />
		<TopNavigationAction icon={PlusOutlineIcon} onPress={onBusAddPress} />
		</>		
	);

	const setSearchCallback = (localSearch): void => {
		setSearch(localSearch);
	}

	const onBusAddPress = (): void => {
		console.log("$$$$"+appStore.bus.routeType);
		//appStore.bus.setRouteType("staff-service");
		appStore.bus.setCountryCode(appStore.user.countryCode);
		if(appStore.bus.routeType == "route"){
			console.log("$$$$ RouteBusAdd "+appStore.bus.routeType);
			navigation && navigation.navigate("RouteTurnBusAdd");
		}else{
			navigation && navigation.navigate("BusAdd");
		}
	};

	const onBackPress = () => {
		navigation.navigate("BusHome");
	};
	
	const renderBackAction = (): React.ReactElement => (
		<BackButton onPress={onBackPress} />
	);

	const onBusSearchPress = (): void => {
		console.log("Bus Search");
		setSearch(!search);
		console.log("appStore.searchContext.from:"+appStore.searchContext.from);
		refFrom.current?.setAddressText(appStore.searchContext.from);
		refTo.current?.setAddressText(appStore.searchContext.to);
		refScrollView.current?.scrollToOffset?.({ offset: 0, animated: true });
		//appStore.searchContext.setClose(false);
	};

	return (
		<SafeAreaLayout style={styles.container} insets="top">
			<SafeAreaLayout style={styles.container} insets="bottom">
			<TopNavigation style={{ backgroundColor: "#F5F7FF" }} title={props => (
				<Text style={{ fontWeight: "600", fontSize: 18, color: "#1E1B4B" }}>
					Buses
				</Text>)}  accessoryLeft={renderBackAction} accessoryRight={renderAddAction}/>
			<ContentView navigation={navigation} searchCallback={setSearchCallback} search={search} ref={{refFrom: refFrom,refTo: refTo, refScrollView: refScrollView}}/>
		</SafeAreaLayout>
		</SafeAreaLayout>
	);
};

const styles = StyleSheet.create({
	container: {
		flex: 1,
	},
});