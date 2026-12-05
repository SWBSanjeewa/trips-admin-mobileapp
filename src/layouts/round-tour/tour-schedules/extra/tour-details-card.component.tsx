import { Layout, TabBar, Tab, Button, Card, Avatar, Text ,List, IconElement,TopNavigation, TopNavigationAction} from "@ui-kitten/components";
import React,{useState,useEffect,useRef,forwardRef,useImperativeHandle} from "react";
import { View, ScrollView, TouchableOpacity, Text as RNText, StyleSheet, ActivityIndicator, Alert,ListRenderItemInfo, Dimensions} from "react-native";
import { useRoute } from "@react-navigation/native";
import AppStore from "../../../../store/AppStore";
import { useStore } from "mobx-store-provider";
import { TourSchedule } from "./data";

import { Image } from 'expo-image';

import axios, { AxiosResponse, AxiosRequestConfig, RawAxiosRequestHeaders } from 'axios';

import { useSafeAreaInsets } from "react-native-safe-area-context";
import RBSheet from 'react-native-raw-bottom-sheet';

import { DayPicker } from '@routeslk/react-native-picker-weekday';

import MaterialIcons from '@expo/vector-icons/MaterialIcons';

import { ArrowIosBackIcon ,PlusOutlineIcon} from "../../../../components/icons";

import { Galeria } from '@nandorojo/galeria'


import { SafeAreaLayout } from "../../../../components/safe-area-layout.component";

const client = axios.create({
	baseURL: 'https://routes.lk:7007'
});

import { toJS } from "mobx";

import {
	MaterialIcons as MDIcon,
} from '@expo/vector-icons';

import BottomSheet, { BottomSheetBackdrop, BottomSheetScrollView } from '@gorhom/bottom-sheet';

import {routeTypes, getRouteColor, vehcileTypes, getVehicleColor}  from "../../../../app/routes-common";

import EvilIcons from '@expo/vector-icons/EvilIcons';

import { useFocusEffect } from '@react-navigation/native';

// forwardRef(function MyInput(props, ref) {
// const MyInput = forwardRef(function MyInput(props, ref) {
   // const FancyButton = React.forwardRef((props, ref) => (
//const BusDetailsCard =  forwardRef(function(navigation,ref){
	//React.forwardRef<View, IButton>((props, ref) => {
//const BusDetailsCard =  forwardRef((navigation,ref) => {
//	const BusDetailsAddCard = ({ navigation }): React.ReactElement => {
//	https://github.com/gorhom/react-native-bottom-sheet/issues/742
//const BusDetailsCard =  React.forwardRef<BottomSheet>({navigation, bottomSheetRef} => {
//const BusDetailsCard =  React.forwardRef<BottomSheet>(({navigation},bottomSheetRef): React.ReactElement => {
// Type 'ForwardedRef<unknown>' is not assignable to type 'Ref<BottomSheetMethods>'.

//const BusDetailsCard = forwardRef(({ navigation }, bottomSheetRef) => {
//	React.forwardRef(({ name }, ref) => {
export const TourDetailsCard = React.forwardRef(({navigation},refStandard) => {

	const BASE_URL = 'https://routes.lk:7007';

	const [selectedIndex, setSelectedIndex] = useState(0);

	const [journeyWeekdays, setJourneyWeekdays] = React.useState([2,3,4,5,6])

	const [returnJourneyWeekdays, setReturnJourneyWeekdays] = React.useState([2,3,4,5,6])
	
	const appStore = useStore(AppStore);


	const insetsConfig = useSafeAreaInsets();

	const refStandardConfirmation = useRef();

	const [loading, setLoading] = useState(true);

	const [journeyEndLocation, setJourneyEndLocation] = useState('');
	const [journeyEndTime, setJourneyEndTime] = useState('');

	const [returnJourneyEndLocation, setReturnJourneyEndLocation] = useState('');
	const [returnJourneyEndTime, setReturnJourneyEndTime] = useState('');
	

	const route = useRoute();

	const [journeyLiveChecked, setJourneyLiveChecked] = React.useState(false);

	const [returnJourneyLiveChecked, setReturnJourneyLiveChecked] = React.useState(false);

	const [imageIndex, setImageIndex] = useState(0);

	const SCREEN_WIDTH = Dimensions.get('window').width;

	

	const onJourneyLivePressed = async () => {	
		navigation && navigation.navigate("BusLive", { id: appStore.bus.id ,latitude: appStore.bus.journey.stoppings[0].latitude,  longitude: appStore.bus.journey.stoppings[0].longitude, live: true});
	};

	const onReturnJourneyLivePressed = async () => {	
		navigation && navigation.navigate("BusLive", { id: appStore.bus.id ,latitude: appStore.bus.returnJourney.stoppings[0].latitude,  longitude: appStore.bus.returnJourney.stoppings[0].longitude, live: true});
	};

	const onImagePressed = (): void => {
		if(appStore.bus.photos.length > imageIndex+1 ){
			setImageIndex(imageIndex+1);
		}else{
			setImageIndex(0);
		}
	};

	var fullPhotoUrls;

	
	

	const MenuIcon = (props): IconElement => (
		<MaterialIcons name="more-vert" size={24} color="black" />
	);

	
	const loadTour = async() => {
		const config: AxiosRequestConfig = {
			headers: {
			  'Accept': 'application/json',
			  'token': appStore.user.accessToken
			} as RawAxiosRequestHeaders,
		  };
		  try {
			console.log("params.id:"+route.params.id);
			console.log(JSON.stringify(route));
			const response: AxiosResponse = await client.get('/tours/'+route.params.id , config);
			console.log(response.status);
			console.log("##### appStore.user.mobileNumber::"+appStore.user.mobileNumber);
			console.log("Bus from id:"+response.data); 
			console.log(JSON.stringify(response.data)); 

			appStore.tour.populate(response.data);

			console.log("Populate finished!!");
			console.log(JSON.stringify(toJS(appStore.tour)));

			if(response.data.stoppingsPlaces != null){
				response.data.stoppingsPlaces.forEach(element => {
					appStore.tour.addStoppingPlace( element.place,Number(element.latitude),Number(element.longitude))
				});
		    }

		    if(response.data.photos != null){
				response.data.photos.forEach(element => {
					appStore.tour.addPhoto( BASE_URL+element)
				});
		    }


			

			
			/*
			if(response.data.photos != null){
				response.data.photos.forEach(element => {
					appStore.tour.addStopping( element.place,Number(element.latitude),Number(element.longitude),element.time)
				});
		    }

			if(response.data.stoppings != null){
				response.data.stoppings.forEach(element => {
					appStore.tour.addStopping( element.place,Number(element.latitude),Number(element.longitude),element.time)
				});
		    }
				*/
			
			
			

	
		  } catch(err) {
			console.log(err);
		  }  
		
	};


	const loadTourUpcomingSchedules = async() => {
		console.log("loadTourUpcomingSchedules");
		const config: AxiosRequestConfig = {
			headers: {
			  'Accept': 'application/json',
			  'token': appStore.user.accessToken
			} as RawAxiosRequestHeaders,
		  };
		  try {
			console.log("params.id:"+route.params.id);
			
			const response: AxiosResponse = await client.get('/tourSchedules/'+route.params.id+"/list" , config);
			
			console.log(JSON.stringify(response.data)); 

			appStore.tourSchedules.reset();	        
			
			
			response.data.forEach((element) => appStore.tourSchedules.addTourSchedule(element.id,element.tourId,element.vehicleSeatLayoutId,element.remarks,element.noOfDays,element.startDate,element.startTime,element.tags));
			console.log(">>>"+appStore.tourSchedules.tourSchedules.length);
			console.log(JSON.stringify(toJS(appStore.tourSchedules)));
		  } catch(err) {
			console.log(err);
		  }  
		
	};

	const renderItem = (info: ListRenderItemInfo<TourSchedule>): React.ReactElement => (
		<Card key={"driver_"+info.index} style={styles.item}>
			
			
			<View style={{ margin: 2}}>
				    <Text category='h6'>{info.item.tags[0]} </Text> 
				    <Image 
							contentFit="contain"
							source={"https://routes.lk:7007/vehicleSeatLayouts/"+info.item.vehicleSeatLayoutId+"/photos"}
							style={{ width: 200, height: 200, marginRight: 8 }} 
						  />
					<View style={{ padding: 5}}>
						<Text>{info.item.startDate}</Text>
						<Text>{info.item.startTime}</Text>
						
					</View>
				</View>
		</Card>
	);

	const renderOwnerItem = (info: ListRenderItemInfo<Owner>): React.ReactElement => (
		<Card key={"driver_"+info.index} style={styles.item}>
			<View style={{ flexDirection: "row",  justifyContent: 'flex-start', margin: 2}}>
					<View style={{ padding: 5}}>
						<Avatar {...{source:"https://routes.lk:7007/users/"+info.item.mobileNumber+"/profile-photo.jpg"}} key={"profile_photo_"+info.item.mobileNumber} style={{ borderWidth: 2, borderColor: "grey"}}  ImageComponent={CachedImage} size="large"/>
					</View>
					<View style={{ padding: 5}}>
						<Text>{info.item.name}</Text>
						<Text>{info.item.mobileNumber}</Text>
					</View>
				</View>
		</Card>
	);

	
	const onEditPress = () => {
		refStandard.current.close();
		navigation.navigate("TourEdit");
	};

	const onDeletePress = () => {
		refStandardConfirmation.current.open();
		
	};

	const deleteBusCancelled = () => {
		refStandardConfirmation.current.close();
	};

	const onScheduleAddPress = () => {
		appStore.tourSchedule.setNoOfDays(appStore.tour.noOfDays);
		navigation.navigate("TourScheduleAdd", {id: ""})
		
	};

	const renderBackAction = (): React.ReactElement => (
			<TopNavigationAction icon={ArrowIosBackIcon} onPress={navigation.goBack} />
		);

	const renderAddAction = (): React.ReactElement => (
			<TopNavigationAction icon={PlusOutlineIcon} onPress={onAddPress} />
		);

	const onAddPress = (): void => {
		//setDatePickerVisibility(true);
	};


	const deleteBusPress = async() => {
		
		const config: AxiosRequestConfig = {
			headers: {
			  'Accept': 'application/json',
			  'token': appStore.user.accessToken
			} as RawAxiosRequestHeaders,
		  };
		  try {
			console.log("Calling delete rest..."+route.params.id); 
			const response: AxiosResponse = await client.delete(`/buses/`+route.params.id );
			console.log(response.status);
			console.log(response.data.json); 
			console.log("Submitting..."); 
			appStore.bus.reset();
			navigation && navigation.navigate("BusHome", {reload: true});
		  } catch(err) {
			console.log(err);
		  }  
		
	};

	

	useEffect(() => {
		console.log("### effects");

		const fetch = async ()=>{
			console.log("### calling loadbuses");
			await loadTour();
			await loadTourUpcomingSchedules();
			setLoading(false);
		}
		fetch();	
	}, []);

	const renderTabContent = () => {
   
	if(selectedIndex === 0) {
		return (
		<Layout style={{ flex: 1, padding: 2 , margin: 2}}>
			<Button size='small' status='primary' onPress={onScheduleAddPress}>
			Add Schedule
			</Button>
			<List
							contentContainerStyle={styles.listContent}
							data={appStore.tourSchedules.tourSchedules}
							renderItem={renderItem}
						/>
			
		</Layout>
		);
	}else{
		return (
		<Layout style={{ flex: 1, padding: 20, alignItems: 'flex-start' }}>
			<Button size='small' status='primary'>
			Start {selectedIndex}
			</Button>
		</Layout>
		);

	}
  };

	
	

	if (loading) {
		return <ActivityIndicator />;
	}

	return (
		<SafeAreaLayout style={{ flex: 1}} insets="top">
			<TopNavigation title={props => (
							<RNText {...props} style={{fontWeight: "500", fontSize: 18}}>
							Schedules
							</RNText>)} accessoryLeft={renderBackAction} accessoryRight={renderAddAction} />
						
							
		<ScrollView style={{ flex: 1}}>
			
		<View style={styles.item}>
					
			  <Layout style={{ flex: 1, padding: 5, margin: 5}}>
      {/* THE NAVIGATION: Scrollable TabBar */}
      <View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <TabBar 
            selectedIndex={selectedIndex} 
            onSelect={index => setSelectedIndex(index)} 
            style={styles.tabView}
          >
            <Tab title="Upcoming" style={{ width: SCREEN_WIDTH / 2 }} />
            <Tab title="Done" style={{ width: SCREEN_WIDTH / 2 }}  />
          </TabBar>
        </ScrollView>
      </View>

      {/* THE CONTENT: Dynamically renders based on selectedIndex */}
      <Layout style={{ flex: 1, paddingVertical: 5 }}>
        {renderTabContent()}
      </Layout>
    </Layout>
		</View>
		
		
		
		<Card style={styles.item} onPress={() => navigation.navigate("TourSchedules", {id: ""})}>
			<View style={{ flexDirection: "row",  justifyContent: 'space-between'}}>
				<Text>Schedules</Text>
				<MDIcon name="arrow-forward" style={styles.itemContentIcon} onPress={() => navigation.navigate("TourSchedules",{id: ""})}/>
			</View>
		</Card>

		<RBSheet draggable dragOnContent key="busActions" ref={refStandard} height={250}>
			<View style={{ paddingHorizontal: 10}}>
				<View style={{ flexDirection: "row",  justifyContent: 'center' , padding: 5, margin: 5}}>
					<RNText style={{ fontWeight: "500", fontSize: 18}}>Actions</RNText>
				</View>
				<TouchableOpacity onPress={onEditPress} style={{ flexDirection: "row",  justifyContent: 'space-between' , margin: 5, padding: 10, borderColor: "grey", borderWidth: 1, borderRadius: 5 }}>
					<MDIcon name="edit" style={styles.editItemContentIcon}/>
					<Text>Edit</Text>
					<MDIcon name="arrow-forward" style={styles.itemContentIcon} onPress={onEditPress}/>
				</TouchableOpacity>

				<TouchableOpacity onPress={onDeletePress} style={{ flexDirection: "row",  justifyContent: 'space-between' , margin: 5, padding: 10, borderColor: "grey", borderWidth: 1, borderRadius: 5 }}>
					<MDIcon name="delete" style={styles.deleteItemContentIcon}/>
					<Text>Delete</Text>
					<MDIcon name="arrow-forward" style={styles.itemContentIcon} onPress={onEditPress}/>
				</TouchableOpacity>
				
			</View>

			<RBSheet draggable dragOnContent key="busDeleteConfirmation" ref={refStandardConfirmation} height={300}>
				<View style={{ paddingHorizontal: 10}}>
					<View style={{ flexDirection: "row",  justifyContent: 'center' , padding: 5, margin: 5}}>
						<RNText style={{ fontWeight: "500", fontSize: 18}}>Confirmation</RNText>
					</View>
					
					<Text style={{ padding: 5 }}>Are you sure?  You want to delete Bus</Text>
						
					<View style={{flex: 1,flexDirection: "row", justifyContent: "space-between"}}>
							<Button size="large" style={{ flex: 3 , margin: 5, backgroundColor: "#D69200" , borderRadius:50, margin: 10, borderColor: "#D69200" }} onPress={deleteBusCancelled} >Cancel</Button>
							<Button size="large" style={{ flex: 3 , margin: 5, backgroundColor: "#B12048", borderRadius:50, margin: 10, borderColor: "#B12048"}} onPress={deleteBusPress}>Delete</Button>
					</View>
				</View>
			</RBSheet>
		</RBSheet>
		
		</ScrollView>
		</SafeAreaLayout>
		
	);
});

const styles = StyleSheet.create({
	
	tabView: {
		flex: 1,
		width: '100%'
	},
	tabContainer: {
		flex: 1,
		alignItems: 'center',
		justifyContent: 'center'
	},
	listContent: {
		paddingHorizontal: 0,
		paddingVertical: 5,
	},
	containerContent: {
		flexDirection: "column",
		justifyContent: 'flex-start'
	},
	itemPhotos: {
		marginVertical: 0,
		margin: 5
	},
	item: {
		marginVertical: 8,
		margin: 0
	},
	itemHeader: {
		height: 220,
	},
	itemContent: {
		marginVertical: 2,
	},
	itemFooter: {
		flexDirection: "row",
		marginHorizontal: -8,
	},
	iconButton: {
		paddingHorizontal: 0,
	},
	itemAuthoringContainer: {
		flex: 1,
		justifyContent: "center",
		marginHorizontal: 16,
	},
	itemContentIcon: {
		fontSize: 20,
		color: '#666',
	},
	editItemContentIcon: {
		fontSize: 20,
		color: '#D69200',
	},
	deleteItemContentIcon: {
		fontSize: 20,
		color: '#B12048',
	},
	listContainer: {
		flex: 1,
		padding: 25,
	},
	  listTitle: {
		fontSize: 16,
		marginBottom: 20,
		color: 'black',
	  },
	  listButton: {
		flexDirection: 'row',
		alignItems: 'center',
		paddingVertical: 10,
	  },
	  listIcon: {
		fontSize: 26,
		color: '#666',
		width: 60,
	  },
	  listDeleteIcon: {
		fontSize: 26,
		color: 'red',
		width: 60,
	  },
	  listLabel: {
		fontSize: 16,
	  },
});