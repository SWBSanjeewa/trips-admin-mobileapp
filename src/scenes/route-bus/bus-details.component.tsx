import { TopNavigation, TopNavigationAction ,IconElement} from "@ui-kitten/components";
import React,{useRef} from "react";
import { RefreshIcon } from "../../components/icons";
import { SafeAreaLayout } from "../../components/safe-area-layout.component";
import { StyleSheet, Text as RNText } from "react-native";
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import AppStore from "../../store/AppStore";
import { useStore } from "mobx-store-provider";
import RBSheet from 'react-native-raw-bottom-sheet';
import { useRoute } from "@react-navigation/native";
import ContentView from "../../layouts/route-bus/bus-details";
import { BackButton } from "../../components/back-button.component";
import { MarqueeText } from "../../components/marquee-text.component";
import { observer } from "mobx-react";

// The route's title, sliding when wider than the header. A component of its own (not an inline
// function) so the header keeps it between renders and the slide isn't restarted.
const HeaderTitleText = observer((): React.ReactElement => {
	const appStore = useStore(AppStore);
	return <MarqueeText style={styles.title} containerStyle={styles.titleBox}>{appStore.routeBus.title || "Route Bus"}</MarqueeText>;
});
// TopNavigation only renders a plain function as the title, and observer() returns an object.
const HeaderTitle = (): React.ReactElement => <HeaderTitleText />;


export const RouteBusDetailsScreen = ({ navigation }): React.ReactElement => {

	const route = useRoute();

	const appStore = useStore(AppStore);

	const ref = useRef<typeof RBSheet>();

	const renderBackAction = (): React.ReactElement => (
		<BackButton onPress={onBackPress} />
	);

	const renderMoreAction = (): React.ReactElement => (
		<>
			<TopNavigationAction icon={MenuIcon} onPress={onMorePress} />
		</>
	);

	const MenuIcon = (props): IconElement => (
		<MaterialIcons name="more-vert" size={24} color="black" />
	);


	const onBackPress = () => {
		appStore.routeBus.reset();		
		navigation.navigate("RouteBusList", {reload: false});
	};

	const onBackPressBck = () => {
		appStore.routeBus.reset();		
		var localreload = false;
		var localreload = route.params?.reload;
		console.log("localreload::"+localreload);
		navigation.navigate("RouteBusList", {reload: localreload});
	};

	const onMorePress = () => {
		ref.current?.open();
	};

	return (
		<SafeAreaLayout style={styles.container} insets="top">
			<SafeAreaLayout style={styles.container} insets="bottom">
			<TopNavigation title={HeaderTitle} accessoryLeft={renderBackAction} accessoryRight={renderMoreAction}/>
				<ContentView navigation={navigation} ref={ref}/>	
		</SafeAreaLayout>	
		</SafeAreaLayout>

		
	);
};

const styles = StyleSheet.create({
	container: {
		flex: 1,
	},
	titleBox: {
		alignSelf: "stretch",
		marginHorizontal: 64,
	},
	title: {
		fontWeight: "600",
		fontSize: 18,
		color: "#1E1B4B",
	},
});
