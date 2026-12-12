import { TopNavigation, TopNavigationAction ,IconElement} from "@ui-kitten/components";
import React,{useRef} from "react";
import { RefreshIcon } from "../../components/icons";
import { SafeAreaLayout } from "../../components/safe-area-layout.component";
import { StyleSheet, Text as RNText } from "react-native";
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import AppStore from "../../store/AppStore";
import { useStore } from "mobx-store-provider";
import { observer } from "mobx-react";
import RBSheet from 'react-native-raw-bottom-sheet';
import { useRoute } from "@react-navigation/native";
import ContentView from "../../layouts/service-bus/bus-details";
import { BackButton } from "../../components/back-button.component";
import { routeTypeLabel } from "../../app/routes-common";


// Observes the bus so the title follows its service type once loaded, and after an edit.
export const BusDetailsScreen = observer(({ navigation }: any): React.ReactElement => {

	const route = useRoute();

	const appStore = useStore(AppStore);
	// Read here, not in the title callback, which renders outside this observer.
	const title = routeTypeLabel(appStore.bus.routeType) || "Bus Details";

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
			<TopNavigation title={props => (
				<RNText {...props} style={{fontWeight: "500", fontSize: 18}}>
					{title}
				</RNText>)} accessoryLeft={renderBackAction} accessoryRight={renderMoreAction}/>
				<ContentView navigation={navigation} ref={ref}/>
			
		</SafeAreaLayout>	
	);
});

const styles = StyleSheet.create({
	container: {
		flex: 1,
	},
});
