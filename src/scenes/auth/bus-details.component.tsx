import { TopNavigation, TopNavigationAction ,IconElement} from "@ui-kitten/components";
import React,{useRef} from "react";
import { RefreshIcon } from "../../components/icons";
import { SafeAreaLayout } from "../../components/safe-area-layout.component";
import { StyleSheet } from "react-native";
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import AppStore from "../../store/AppStore";
import { useStore } from "mobx-store-provider";
import { observer } from "mobx-react";
import RBSheet from 'react-native-raw-bottom-sheet';
import { useRoute } from "@react-navigation/native";
import ContentView from "../../layouts/service-bus/bus-details";
import { BackButton } from "../../components/back-button.component";
import { MarqueeText } from "../../components/marquee-text.component";


// The bus's name, sliding when wider than the header. A component of its own (not an inline
// function) so the header keeps it between renders and the slide isn't restarted.
const HeaderTitleText = observer((): React.ReactElement => {
	const appStore = useStore(AppStore);
	return <MarqueeText style={styles.title} containerStyle={styles.titleBox}>{appStore.bus.title || ""}</MarqueeText>;
});
// TopNavigation only renders a plain function as the title, and observer() returns an object.
const HeaderTitle = (): React.ReactElement => <HeaderTitleText />;

// Observes the bus so the title follows the bus's name once loaded, and after an edit.
export const BusDetailsScreen = observer(({ navigation }: any): React.ReactElement => {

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
		appStore.bus.reset();		
		var localreload = false;
		var localreload = route.params?.reload;
		console.log("localreload::"+localreload);
		navigation && navigation.navigate("BusHome", {reload: localreload});
	};

	const onMorePress = () => {
		ref.current?.open();
	};

	return (
		<SafeAreaLayout style={styles.container} insets="top">
			<TopNavigation title={HeaderTitle} accessoryLeft={renderBackAction} accessoryRight={renderMoreAction}/>
				<ContentView navigation={navigation} ref={ref}/>
			
		</SafeAreaLayout>	
	);
});

const styles = StyleSheet.create({
	container: {
		flex: 1,
	},
	// The header centres its title over its full width, so the title keeps clear of
	// the back and menu buttons by the same margin on both sides.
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
