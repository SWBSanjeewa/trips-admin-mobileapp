import { TopNavigation } from "@ui-kitten/components";
import React,{useRef} from "react";
import { ScrollView, StyleSheet ,Text, View, TouchableOpacity} from "react-native";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { SafeAreaLayout } from "../../components/safe-area-layout.component";
import ContentView from "../../layouts/round-tour/tour-list";
import AppStore from "../../store/AppStore";
import { useStore } from "mobx-store-provider";
import { GooglePlacesAutocomplete } from 'react-native-google-places-autocomplete';
import { BackButton } from "../../components/back-button.component";

export const TourListScreen = ({ navigation }): React.ReactElement => {
	
	const refFrom = useRef<typeof GooglePlacesAutocomplete>();

	const refTo = useRef<typeof GooglePlacesAutocomplete>();

	const refScrollView = useRef<typeof ScrollView>();

	const appStore = useStore(AppStore);
	
	const [search, setSearch] = React.useState<boolean>(false);

	const renderAddAction = (): React.ReactElement => (
		<View style={styles.headerActions}>
			<TouchableOpacity
				style={[styles.headerButton, search && styles.headerButtonActive]}
				onPress={onBusSearchPress}
				activeOpacity={0.7}
				accessibilityRole="button"
				accessibilityLabel="Search tours"
			>
				<MaterialIcons name={search ? "search-off" : "search"} size={20} color={search ? "#FFFFFF" : "#4F46E5"} />
			</TouchableOpacity>
			{appStore.user.isAdmin && (
			<TouchableOpacity
				style={[styles.headerButton, styles.headerButtonPrimary]}
				onPress={onBusAddPress}
				activeOpacity={0.8}
				accessibilityRole="button"
				accessibilityLabel="Add tour"
			>
				<MaterialIcons name="add" size={22} color="#FFFFFF" />
			</TouchableOpacity>
			)}
		</View>
	);

	const setSearchCallback = (localSearch): void => {
		setSearch(localSearch);
	}

	const onBusAddPress = (): void => {
		console.log("$$$$"+appStore.bus.routeType);
		//appStore.bus.setRouteType("staff-service");
		appStore.bus.setCountryCode(appStore.user.countryCode);
		console.log("appStore.bus.routeType>>"+appStore.bus.routeType);
		
		console.log("$$$$ RouteBusAdd "+appStore.bus.routeType);
		navigation && navigation.navigate("TourAdd");
		
	};

	const onBackPress = () => {
		appStore.tours.reset();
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
		refScrollView.current?.scrollTo({}); 
		//appStore.searchContext.setClose(false);
	};

	return (
		<SafeAreaLayout style={styles.container} insets="top">
			<SafeAreaLayout style={styles.container} insets="bottom">
			<TopNavigation
				style={styles.header}
				title={() => (
					<View>
						<Text style={styles.headerTitle}>Tours</Text>
						<Text style={styles.headerSubtitle}>{appStore.user.isAdmin ? "Explore & manage your trips" : "Explore & book your trips"}</Text>
					</View>
				)}
				accessoryLeft={renderBackAction}
				accessoryRight={renderAddAction}
			/>
			<ContentView navigation={navigation} searchCallback={setSearchCallback} search={search} ref={{refFrom: refFrom,refTo: refTo, refScrollView: refScrollView}}/>
		</SafeAreaLayout>
		</SafeAreaLayout>
	);
};

const styles = StyleSheet.create({
	container: {
		flex: 1,
		backgroundColor: "#F5F7FF",
	},
	header: {
		backgroundColor: "#F5F7FF",
		paddingVertical: 6,
	},
	headerTitle: {
		fontSize: 22,
		fontWeight: "800",
		color: "#1E1B4B",
		letterSpacing: 0.2,
	},
	headerSubtitle: {
		fontSize: 12,
		fontWeight: "500",
		color: "#6B7280",
		marginTop: 1,
	},
	headerActions: {
		flexDirection: "row",
		alignItems: "center",
	},
	headerButton: {
		width: 38,
		height: 38,
		borderRadius: 12,
		backgroundColor: "#EEF2FF",
		borderWidth: 1,
		borderColor: "#C7D2FE",
		alignItems: "center",
		justifyContent: "center",
		marginLeft: 8,
	},
	headerButtonActive: {
		backgroundColor: "#6366F1",
		borderColor: "#6366F1",
	},
	headerButtonPrimary: {
		backgroundColor: "#4F46E5",
		borderColor: "#4F46E5",
		marginRight: 4,
		shadowColor: "#4F46E5",
		shadowOffset: { width: 0, height: 3 },
		shadowOpacity: 0.3,
		shadowRadius: 5,
		elevation: 4,
	},
});