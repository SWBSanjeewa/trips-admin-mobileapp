import { BottomNavigation, BottomNavigationTab, List, Text ,Input, IndexPath, SelectItem} from "@ui-kitten/components";
import React,{useState,useEffect,useCallback,useRef, forwardRef} from "react";
import { TextInput, ListRenderItemInfo, StyleSheet, View , ScrollView,SafeAreaView, ActivityIndicator, TouchableOpacity, Text as RNText} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useRoute } from "@react-navigation/native";
import { Tour } from "./extra/data";

import { Image } from 'expo-image';

import { CachedImage } from '@georstat/react-native-image-cache';
import { SafeAreaProvider } from "react-native-safe-area-context";
import { SafeAreaLayout } from "./../../../components/safe-area-layout.component";

import axios, { AxiosResponse, AxiosRequestConfig, RawAxiosRequestHeaders } from 'axios';

import AppStore from "../../../store/AppStore";
import { useStore } from "mobx-store-provider";
import { HomeOutlineIcon, PersonOutlineIcon } from "../../../components/icons";
import { useFocusEffect } from '@react-navigation/native';

import { TranportServiceSuggestions}  from "./extra/transportservices-auto-suggestions"

const client = axios.create({
	baseURL: 'https://routes.lk:7007'
});

import { useSafeAreaInsets } from "react-native-safe-area-context";

import {routeTypes, getRouteColor, getTagColor, getTourTypeColor}  from "../../../app/routes-common";

//import * as Device from 'expo-device';
//import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';

import { AutocompleteDropdown ,IAutocompleteDropdownRef} from 'react-native-autocomplete-dropdown';

import { GooglePlacesAutocomplete } from 'react-native-google-places-autocomplete';

import FontAwesome5 from '@expo/vector-icons/FontAwesome5';

import { toJS } from "mobx";
import Galeria from "@nandorojo/galeria/build/GaleriaView";


//export default ({ navigation , search}): React.ReactElement => {
export default React.forwardRef(({ navigation,searchCallback, search },ref) => {
	
	const { refFrom, refTo ,refScrollView} = ref;
	//const refAutoCompleteFrom = useRef();

	const refAutoCompleteTo = useRef();

	const insetsConfig = useSafeAreaInsets();

	const routeTypeRef = useRef<typeof IAutocompleteDropdownRef>();

	const GOOGLE_GEO_API_KEY="AIzaSyDmFlx79dIq9lzTupQGttpE8m8eQ5ZS5yA"

	const route = useRoute();

	//const [busses, setBusses] = useState([]);

	
	const [searchClose, setSearchClose] = React.useState(false);

	const [forceRefresh, setForceRefresh] = React.useState(false);

	const [localSearch, setLocalSearch] = React.useState(true);

	const [loading, setLoading] = useState(true);

	// Photo URLs that failed to load; their cards show the placeholder and can't be tapped.
	const [failedPhotos, setFailedPhotos] = useState<string[]>([]);
	const onPhotoError = (url: string) =>
		setFailedPhotos(prev => (prev.includes(url) ? prev : [...prev, url]));

	const [routeType, setRouteType] = React.useState("");

	const [transportService, setTransportService] = React.useState("");

	const [transportServiceId, setTransportServiceId] = React.useState("");

	const [expoPushToken, setExpoPushToken] = React.useState("");

	const [transportServiceSuggestionsList, setTransportServiceSuggestionsList] = useState(null)

	const dropdownController = useRef(null)

  	const searchRef = useRef(null);

	const [searchFrom, setSearchFrom] = React.useState("");

	const [searchTo, setSearchTo] = React.useState("");

	const [selectedIndexBusType, setSelectedIndexBusType] = React.useState<IndexPath | IndexPath[]>(new IndexPath(0));
	const searchRouteType = routeTypes[selectedIndexBusType.row];

	const ItemSeparatorComponent = () => <View style={{ height: 1, width: '100%', backgroundColor: '#d8e1e6' }} />

	const InputComponent = () => <TextInput  value={appStore.searchContext.type} />
	

	const appStore = useStore(AppStore);

	const [reload, setReload] = React.useState(false);

	const BASE_URL = 'https://routes.lk:7007';
	
	const isTourOwner = (): boolean => {
		
		console.log("isBusOwner"+appStore.user.mobileNumber);
		if(appStore.user.role == "admin"){
			console.log("role is admin");
			return true;
		}
		
		appStore.bus.owners.map(function(owner, index){
			console.log("owner:"+owner);
			if(owner == appStore.user.mobileNumber){
				return true;
			}
		});
		console.log("not admin and owner:");

		return false;
	};

	function handleRegistrationError(errorMessage: string) {
		alert(errorMessage);
		throw new Error(errorMessage);
	  }

	//  ExponentPushToken[OyLQqtNccNC_aSC5SchhdR]
	/*
	async function registerForPushNotificationsAsync() {
		if (Platform.OS === 'android') {
		  Notifications.setNotificationChannelAsync('default', {
			name: 'default',
			importance: Notifications.AndroidImportance.MAX,
			vibrationPattern: [0, 250, 250, 250],
			lightColor: '#FF231F7C',
		  });
		}
	  
		if (Device.isDevice) {
		  const { status: existingStatus } = await Notifications.getPermissionsAsync();
		  let finalStatus = existingStatus;
		  if (existingStatus !== 'granted') {
			const { status } = await Notifications.requestPermissionsAsync();
			finalStatus = status;
		  }
		  console.log("Permission Granted:"+finalStatus);
		  if (finalStatus !== 'granted') {
			handleRegistrationError('Permission not granted to get push token for push notification!');
			return;
		  }
		  console.log();
		  const projectId =
			Constants?.expoConfig?.extra?.eas?.projectId ?? Constants?.easConfig?.projectId;
		  if (!projectId) {
			handleRegistrationError('Project ID not found');
		  }
		  try {
			const pushTokenString = (
			  await Notifications.getExpoPushTokenAsync({
				projectId,
			  })
			).data;
			console.log(pushTokenString);
			return pushTokenString;
		  } catch (e: unknown) {
			handleRegistrationError(`${e}`);
		  }
		} else {
		  handleRegistrationError('Must use physical device for push notifications');
		}
	  }
		*/
	// /byRouteType/:routeType"
	const loadTours = async(searchUrl) => {
		setLoading(true);
		const config: AxiosRequestConfig = {
			
			headers: {
			  'Accept': 'application/json',
			  'token': appStore.user.accessToken
			} as RawAxiosRequestHeaders,
		  };
		  try {
			console.log("appStore.user.accessToken::####"+appStore.user.accessToken);
			const userId = appStore.user.mobileNumber;
			const response: AxiosResponse = await client.get(searchUrl, config);
			console.log(response.status);
			console.log(response.data);  
			appStore.tours.reset();

			                                                          //addTour(id,objectId,title,stoppingsPlaces,noOfSeats,noOfDays,tags,photos,schedules){
			response.data.forEach((element) => appStore.tours.addTour(element.id,element.objectId,element.title,element.stoppingsPlaces,element.noOfSeats,element.noOfDays,element.tags,element.photos,element.schedules));
			console.log(">>>"+appStore.tours.tours.length);
			//var owner = isBusOwner(); 
			//console.log("Is owner::"+owner);
		  } catch(err) {
			console.log(searchUrl);
			console.log(err);
			
		  }  
		  setLoading(false);
	};

	const searchBussesBck = async(searchUrl) => {
		JSON.stringify(appStore.searchContext);
	}
	
	const searchBusses = async(searchUrl) => {
		setLoading(true);
		const config: AxiosRequestConfig = {
			params: {
				"routeType": appStore.searchContext.type,
				"transportServiceName": appStore.searchContext.transportServiceName,
				"from": appStore.searchContext.from,
				"to": appStore.searchContext.to,
			},
			headers: {
			  'Accept': 'application/json',
			  'token': appStore.user.accessToken
			} as RawAxiosRequestHeaders,
		  };
		  try {
			console.log("appStore.user.accessToken::####"+appStore.user.accessToken);
			const userId = appStore.user.mobileNumber;
			
			const response: AxiosResponse = await client.get(searchUrl, config);
			console.log(response.status);
			console.log(response.data);  
			setBusses(response.data); 
			var owner = isBusOwner(); 
			console.log("Is owner::"+owner);
		  } catch(err) {
			console.log(searchUrl);
			console.log(err);
			
		  }  
		  setLoading(false);
	};


	const onSearchClosePress = (): void => {	
		appStore.searchContext.reset();
		searchCallback(false);
		loadTours("/buses/getAll");	
	};

	const onSearchPress = (): void => {
		console.log(JSON.stringify(toJS(appStore.searchContext)));	
		searchBusses("/buses/search");
		//loadBusses("/buses/search/routeType/"+appStore.searchContext.type+
		//"/transportService/"+appStore.searchContext.transportServiceName+
		//"/from/"+appStore.searchContext.from+
		//"/to/"+appStore.searchContext.to);
	};


	const onItemPress = (info: ListRenderItemInfo<Bus>): void => {
		
		
		const tour = appStore.tours.tours[info.index];
		
		//console.log(bus.title);
		//console.log(" info.item._id"+ info.item._id+" journeyStartLatitude:"+bus.journey.stoppings[0].latitude);
		navigation && navigation.navigate("TourSchedules", { id: tour.id });
	};

	


	const renderItemHeader = (info: ListRenderItemInfo<Tour>): React.ReactElement => {
		// Skip blank entries (just the server URL, no file) and photos that failed to load.
		const photos = (info.item.photos ?? []).filter(
			(url: string) => !!url && !url.endsWith("/") && !failedPhotos.includes(url)
		);
		const nextDate = info.item.schedules?.[0]?.tourStartDate;
		return (
			<View style={styles.heroContainer}>
				{photos.length > 0 ? (
					<Galeria urls={photos}>
						<Galeria.Image>
							<Image contentFit="cover" source={photos[0]} style={styles.heroImage} transition={250} onError={() => onPhotoError(photos[0])} />
						</Galeria.Image>
					</Galeria>
				) : (
					<View style={[styles.heroImage, styles.heroPlaceholder]}>
						<MaterialIcons name="landscape" size={56} color="#A5B4FC" />
					</View>
				)}

				{/* Darken the bottom of the photo so the title stays readable */}
				<LinearGradient
					colors={["transparent", "rgba(17,24,39,0.85)"]}
					style={styles.heroGradient}
					pointerEvents="none"
				/>

				<View style={styles.heroTopRow} pointerEvents="none">
					<View style={styles.daysBadge}>
						<MaterialIcons name="wb-sunny" size={14} color="#F59E0B" />
						<RNText style={styles.daysBadgeText}>{info.item.noOfDays} {Number(info.item.noOfDays) === 1 ? "Day" : "Days"}</RNText>
					</View>
					{photos.length > 1 && (
						<View style={styles.photoCountBadge}>
							<MaterialIcons name="photo-library" size={13} color="#FFFFFF" />
							<RNText style={styles.photoCountText}>{photos.length}</RNText>
						</View>
					)}
				</View>

				<View style={styles.heroBottom} pointerEvents="none">
					<RNText style={styles.heroTitle} numberOfLines={2}>{info.item.title}</RNText>
					{nextDate ? (
						<View style={styles.nextDepartureRow}>
							<MaterialIcons name="event" size={14} color="#C7D2FE" />
							<RNText style={styles.nextDepartureText}>Next departure · {nextDate}</RNText>
						</View>
					) : (
						<RNText style={styles.nextDepartureText}>No upcoming departures</RNText>
					)}
				</View>
			</View>
		);
	};


	const [selectedIndex, setSelectedIndex] = React.useState(0);

	
	const onSelect = (index: number): void => {
		if(index == 1)
			navigation.navigate("UserProfile");
	};

	const onTransportServicePress = (item): void => {
		
		setTransportService(item.transportServiceName);
		setTransportServiceId(item.transportServiceId);

		var url;
		if(routeType == ""){
			url = "/buses/byTransportService/"+item.transportServiceId;
		}else{
			url = "/buses/search/routeType/"+routeType+"/transportService/"+item.transportServiceId;
		}
		console.log("url::"+url);
		loadTours(url);	
	};

	const onRouteTypePress = (routeType): void => {
		setRouteType(routeType);
		var url;
		if(transportService == ""){
			url = "/buses/byRouteType/"+routeType;
		}else{
			url = "/buses/search/routeType/"+routeType+"/transportService/"+transportServiceId;
		}
		console.log("url::"+url);
		loadTours(url);	
	};

	

	const onTransportServiceClosePress = (): void => {
		setTransportService("");
		setTransportServiceId("");
		var url;
		if(routeType == ""){
			url = "/buses/getAll";
		}else{
			url = "/buses/byRouteType/"+routeType;
		}
		loadTours(url);	
	};

	const onRouteTypeClosePress = (): void => {
		setRouteType("");
		var url;
		if(transportService == ""){
			url = "/buses/getAll";
		}else{
			url = "/buses/byTransportService/"+transportServiceId;
		}
		loadTours(url);	
	};

	function searchCloseOk(){
		if(localSearch)
			return true;
		else{
			if(!search){
				return true;
			}
		}
		return false;
	};


	const renderItem = (info: ListRenderItemInfo<Tour>): React.ReactElement => {
		const places = (info.item.stoppingsPlaces ?? []) as any[];
		const tags = info.item.tags ?? [];
		const seats = (info.item as any).noOfSeats;
		return (
			<View style={styles.tourCard} key={"tour_" + info.index}>
				{renderItemHeader(info)}

				<TouchableOpacity activeOpacity={0.85} onPress={() => onItemPress(info)} style={styles.tourBody}>
					{places.length > 0 && (
						<View style={styles.routeRow}>
							<MaterialIcons name="route" size={16} color="#4F46E5" style={{ marginTop: 1 }} />
							<RNText style={styles.routeText}>
								{places.map((stopping, i) => (
									<RNText key={"stop_" + i}>
										{i > 0 && <RNText style={styles.routeArrow}>  →  </RNText>}
										<RNText style={i === 0 || i === places.length - 1 ? styles.routeEndpoint : undefined}>
											{stopping.place}
										</RNText>
									</RNText>
								))}
							</RNText>
						</View>
					)}

					{(tags.length > 0 || seats) && (
						<View style={styles.tagRow}>
							{seats ? (
								<View style={[styles.tagChip, { backgroundColor: "#ECFDF5", borderColor: "#A7F3D0" }]}>
									<MaterialIcons name="event-seat" size={12} color="#047857" />
									<RNText style={[styles.tagText, { color: "#047857" }]}>{seats} seats</RNText>
								</View>
							) : null}
							{tags.map((tag, i) => {
								const color = getTagColor(tag) ?? "#4F46E5";
								return (
									<View key={"tag_" + i} style={[styles.tagChip, { backgroundColor: color + "14", borderColor: color + "40" }]}>
										<View style={[styles.tagDot, { backgroundColor: color }]} />
										<RNText style={[styles.tagText, { color }]}>{tag}</RNText>
									</View>
								);
							})}
						</View>
					)}

					<View style={styles.cardFooter}>
						<RNText style={styles.cardFooterText}>View schedules</RNText>
						<View style={styles.cardFooterArrow}>
							<MaterialIcons name="arrow-forward" size={16} color="#FFFFFF" />
						</View>
					</View>
				</TouchableOpacity>
			</View>
		);
	};

	const renderEmpty = (): React.ReactElement | null => (
		loading ? null : (
			<View style={styles.emptyState}>
				<View style={styles.emptyIcon}>
					<MaterialIcons name="explore" size={40} color="#4F46E5" />
				</View>
				<RNText style={styles.emptyTitle}>No tours yet</RNText>
				<RNText style={styles.emptySubtitle}>Tap the + button above to create your first tour.</RNText>
			</View>
		)
	);

	const getTransportServiceSuggestions = useCallback(async q => {
		const filterToken = q.toLowerCase()
		console.log('getSuggestions', q)
		if (typeof q !== 'string' || q.length < 3) {
		  setTransportServiceSuggestionsList(null)
		  return
		}
		setLoading(true)
		
		const config: AxiosRequestConfig = {
			headers: {
			  'Accept': 'application/json',
			  'token': appStore.user.accessToken
			} as RawAxiosRequestHeaders,
		  };
		  try {	
			const response: AxiosResponse = await client.get(`/transportServices/list` , config);
			setLoading(false);
			console.log(response.status);
			console.log(response.data);  
			//setTransportServices(response.data); 
			const items = await response.data;
			const suggestions = items
		  	.filter(item => item.name.toLowerCase().includes(filterToken))
			.map(item => ({
				id: item._id,
				title: item.name,
			}))
			setTransportServiceSuggestionsList(suggestions)
			setLoading(false) 
		  } catch(err) {
			console.log(err);
			setLoading(false);
		  }  
		
		
	  }, [])

	const onBusTypeSelect = (index): void => {
		setSelectedIndexBusType(index);
		appStore.searchContext.setType(routeTypes[index-1].name);
	};
	
	/*
	useEffect(() => {
		registerForPushNotificationsAsync()
      .then(token => setExpoPushToken(token ?? ''))
      .catch((error: any) => setExpoPushToken(`${error}`));
	}, []);
	*/
	
	const renderOptionBusTypes = (routeType): React.ReactElement => (
		<SelectItem key={routeType.name} title={evaProps => <View style={{ flexDirection: "row",  justifyContent: 'space-between'}}>
			<FontAwesome5 name="bus" size={24} color={getRouteColor(routeType.name)} />
			<Text style={{ paddingHorizontal: 5}}>{routeType.name}</Text>
		</View>} />
	);

	const onRouteTypeSelect = (value): void => {
		console.log("Selected route Id:"+value?.id);
		appStore.searchContext.setRouteTypeIndex(value?.id);
		appStore.searchContext.setType(value?.title);
	};

	/*
	useFocusEffect(
		React.useCallback(() => {
			console.log("reload::::"+route.params?.reload);
			//if(route.params?.reload){
				loadBusses("/buses/getAll");
			//}
			
		  return () => {
			
		  };
		}, [route.params?.reload])
	);
	*/

	// appStore.bus.setRouteType("school-service");
	useFocusEffect(
		React.useCallback(() => {
			
			console.log("reload::::"+route.params?.reload);
			if(route.params?.reload){
				loadTours("/tours/getAll");
			}else{
				setLoading(false);
			}
			//console.log("tours:::"+appStore.busses.busses.length);
			
		  return () => {
			
		  };
		}, [route.params?.reload])
	);
	
	const onClearPress = useCallback(() => {
		setTransportServiceSuggestionsList(null)
	  }, [])
	
	  const onOpenSuggestionsList = useCallback(isOpened => {}, [])

	return (
		<SafeAreaLayout style={styles.parentContainer}>
		
		<ScrollView ref={refScrollView } keyboardShouldPersistTaps="always"> 
			
			{search && (
				//!appStore.searchContext.close && (
				<View style={styles.searchPanel}>
					<View style={styles.searchPanelHeader}>
						<RNText style={styles.searchPanelTitle}>Find tours</RNText>
						<TouchableOpacity onPress={onSearchClosePress} style={styles.searchCloseButton} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
							<MaterialIcons name="close" size={18} color="#4F46E5" />
						</TouchableOpacity>
					</View>
					
					<View style={{  padding: 1, margin: 0,borderColor: "#eee", borderWidth: 0 ,flexDirection: "column", justifyContent: "flex-start"}}>
							<Text style={{  padding: 1, margin: 1, paddingLeft: 5}}>Route Type</Text>			
							<View style={{ margin: 2}}>
							<AutocompleteDropdown
								ref={routeTypeRef}
								containerStyle={{ flexGrow: 1, flexShrink: 1 }}
								clearOnFocus={false}
								closeOnBlur={true}
								closeOnSubmit={false}
								initialValue={{ id: appStore.searchContext.routeTypeIndex }} // or just '2'
								onSelectItem={onRouteTypeSelect}
								ItemSeparatorComponent={ItemSeparatorComponent}
								inputContainerStyle={{
									backgroundColor: '#eee',
									borderRadius: 25,
								}}
								dataSet={[
									{ id: '1', title: 'Any' },
									{ id: '2', title: 'staff-service' },
									{ id: '3', title: 'school-service' },
									{ id: '4', title: 'route' },
									{ id: '5', title: 'other' },
								]}/>
						</View>
					</View>
					<View style={{  padding: 1, margin: 1,borderColor: "#eee", borderWidth: 0 ,flexDirection: "column", justifyContent: "flex-start"}}>
							<Text style={{  padding: 1, margin: 1, paddingLeft: 5}}>Transport Service</Text>			
							<TranportServiceSuggestions/>
					</View>
					<View style={{  padding: 1, margin: 1 ,flexDirection: "column", justifyContent: "flex-start"}}>
							<Text style={{  padding: 1, margin: 1, paddingLeft: 5}}>From</Text>	
							<View>
							<GooglePlacesAutocomplete
								keyboardShouldPersistTaps={'always'}
								ref={refFrom }
								styles={{
									container:{
										borderColor: "#fff",
										borderWidth: 1,
										backgroundColor: '#eee',
										borderRadius: 25,		 
									},
									textInputContainer: {
										marginTop: 2,
										padding: 5,
										borderColor: 'green',
										backgroundColor: '#11',
										borderWidth: 0,
										borderRadius: 25,
									},
									textInput: {
										height: 25,
										color: '#111',
										fontSize: 16, 
										backgroundColor: '#eee',
									}
								}}
								
								renderRow={(rowData) => {
									const title = rowData.structured_formatting.main_text;
									var address=""
									if(rowData.structured_formatting.secondary_text){
										var lastIndex=rowData.structured_formatting.secondary_text.lastIndexOf(",");
										if(lastIndex>0)
											address = rowData.structured_formatting.secondary_text.slice(0,lastIndex);
									}
									
									return (
									<View style={{ padding: 0 }}>
									
									<Text style={{ fontSize: 14 }}>{title}</Text>
									<Text style={{ fontSize: 14, color: '#777777',}}>{address}</Text>
									</View>
									);
									}}
									placeholder={appStore.searchContext.from}
									
									textInputProps={{
										selectionColor:"#142169",
										cursorColor:"#142169",
										placeholderTextColor:"#444"
									}}
									
									

									fetchDetails={true}
									onPress={(data, details = null) => {
										// 'details' is provided when fetchDetails = true
										console.log(data);
										console.log("*****");
										console.log(data.description)
										
										var address=data.description;
										
										if(data.description.indexOf(",")>0){
										var index=data.description.indexOf(",");
										address = data.description.slice(0,index);
										}
					
										refFrom.current?.setAddressText(address);
										setSearchFrom(address);
										appStore.searchContext.setFrom(address);
										//setSearch({searchKeyword: data.description});
										
										
									}}

									onFail={(error) => console.error(error)}
									predefinedPlaces={[]}
									minLength={3}
									debounce={200}
									timeout={20000}
									query={{
										key: 'AIzaSyDmFlx79dIq9lzTupQGttpE8m8eQ5ZS5yA',
										language: 'en',
										components: 'country:lk',
										componentRestrictions:'country:lk',
									}}
								/>
						
						</View>

						<View style={{  padding: 1, margin: 1,borderColor: "#eee", borderWidth: 0 ,flexDirection: "column", justifyContent: "flex-start"}}>
							<Text style={{  padding: 1, margin: 1, paddingLeft: 5}}>To</Text>	
							<View>
							<GooglePlacesAutocomplete
							    keyboardShouldPersistTaps="always"
								ref={refTo }
								styles={{
									container:{
										borderColor: "#fff",
										borderWidth: 1,
										backgroundColor: '#eee',
										borderRadius: 25,		 
									},
									textInputContainer: {
										marginTop: 2,
										padding: 5,
										borderColor: 'green',
										backgroundColor: '#11',
										borderWidth: 0,
										borderRadius: 25,
									},
									textInput: {
										height: 25,
										color: '#111',
										fontSize: 16, 
										backgroundColor: '#eee',
									}
								}}
				
								renderRow={(rowData) => {
									const title = rowData.structured_formatting.main_text;
									var address=""
									if(rowData.structured_formatting.secondary_text){
										var lastIndex=rowData.structured_formatting.secondary_text.lastIndexOf(",");
										if(lastIndex>0)
											address = rowData.structured_formatting.secondary_text.slice(0,lastIndex);
									}
									
									return (
									<View style={{ padding: 0 }}>
									
									<Text style={{ fontSize: 14 }}>{title}</Text>
									<Text style={{ fontSize: 14, color: '#777777',}}>{address}</Text>
									</View>
									);
									}}
									placeholder={appStore.searchContext.to}
									textInputProps={{
										selectionColor:"#142169",
										cursorColor:"#142169",
										placeholderTextColor:"#444"
									}}
									minLength={3}
									
									
									fetchDetails={true}
									onPress={(data, details = null) => {
										// 'details' is provided when fetchDetails = true
										console.log(data);
										console.log("*****");
										console.log(data.description)
										
										var address=data.description;
										
										if(data.description.indexOf(",")>0){
										var index=data.description.indexOf(",");
										address = data.description.slice(0,index);
										}

										
					
										refTo.current.setAddressText(address);
										appStore.searchContext.setTo(address);
										setSearchTo(address);
										//setSearch({searchKeyword: data.description});
										
										
									}}

									onFail={(error) => console.error(error)}

									debounce={200}
									timeout={20000}
									predefinedPlaces={[]}
								
									query={{
										key: 'AIzaSyDmFlx79dIq9lzTupQGttpE8m8eQ5ZS5yA',
										language: 'en',
										components: 'country:lk',
										componentRestrictions:'country:lk',
									}}
								/>
						</View>
						</View>
					</View>
					<View style={{paddingTop: 12, paddingHorizontal: 4, flexDirection: "row", justifyContent: "flex-end"}}>
						<TouchableOpacity style={styles.searchButton} onPress={()=>onSearchPress()} activeOpacity={0.85}>
							<MaterialIcons name="search" size={18} color="#FFFFFF" />
							<RNText style={styles.searchButtonText}>Search</RNText>
						</TouchableOpacity>
					</View>
					
					</View>
				
				//)
			)}

			{(routeType != "" || transportService != "") && (
				<View style={styles.filterRow}>
					{routeType != "" && (
						<TouchableOpacity style={styles.filterChip} onPress={() => onRouteTypeClosePress()} activeOpacity={0.8}>
							<RNText style={styles.filterChipText}>Route: {routeType}</RNText>
							<MaterialIcons name="close" size={14} color="#4F46E5" />
						</TouchableOpacity>
					)}
					{transportService != "" && (
						<TouchableOpacity style={styles.filterChip} onPress={() => onTransportServiceClosePress()} activeOpacity={0.8}>
							<RNText style={styles.filterChipText}>Service: {transportService}</RNText>
							<MaterialIcons name="close" size={14} color="#4F46E5" />
						</TouchableOpacity>
					)}
				</View>
			)}

			{loading && (
				<View style={styles.loadingBox}>
					<ActivityIndicator size="large" color="#4F46E5" />
					<RNText style={styles.loadingText}>Loading tours…</RNText>
				</View>
			)}

			<List
				style={styles.list}
				contentContainerStyle={styles.listContent}
				data={appStore.tours.tours}
				extraData={failedPhotos}
				renderItem={renderItem}
				ListEmptyComponent={renderEmpty}
			/>
				</ScrollView>
			
		</SafeAreaLayout>
	);
});

const styles = StyleSheet.create({

	inputContainerLabel: {
		flex: 1,
		flexDirection: "row", 
		justifyContent: "space-between",
        padding: 2, // Also used to make it look nicer
    },
	inputContainerFocus: {
		flex: 5,
		flexDirection: "row", 
		justifyContent: "space-between",
		borderColor: "#142169",
        borderWidth: 1, // Create border
        borderRadius: 8, // Not needed. Just make it look nicer.
        padding: 2, // Also used to make it look nicer
        zIndex: 0, // Ensure border has z-index of 0
    },
	parentContainer: {
		//flexWrap: "wrap",
		//alignSelf: "center",
		flex: 1,
		backgroundColor: "#F5F7FF",
	},
	list: {
		backgroundColor: "transparent",
	},
	listContent: {
		paddingHorizontal: 14,
		paddingTop: 6,
		paddingBottom: 24,
	},

	// Tour card
	tourCard: {
		backgroundColor: "#FFFFFF",
		borderRadius: 22,
		marginVertical: 10,
		shadowColor: "#312E81",
		shadowOffset: { width: 0, height: 8 },
		shadowOpacity: 0.12,
		shadowRadius: 16,
		elevation: 6,
	},
	heroContainer: {
		height: 230,
		borderTopLeftRadius: 22,
		borderTopRightRadius: 22,
		overflow: "hidden",
		backgroundColor: "#E0E7FF",
	},
	heroImage: {
		width: "100%",
		height: 230,
	},
	heroPlaceholder: {
		alignItems: "center",
		justifyContent: "center",
		backgroundColor: "#E0E7FF",
	},
	heroGradient: {
		position: "absolute",
		left: 0,
		right: 0,
		bottom: 0,
		height: 130,
	},
	heroTopRow: {
		position: "absolute",
		top: 12,
		left: 12,
		right: 12,
		flexDirection: "row",
		justifyContent: "space-between",
		alignItems: "center",
	},
	daysBadge: {
		flexDirection: "row",
		alignItems: "center",
		backgroundColor: "rgba(255,255,255,0.95)",
		paddingVertical: 5,
		paddingHorizontal: 10,
		borderRadius: 14,
	},
	daysBadgeText: {
		marginLeft: 5,
		fontSize: 13,
		fontWeight: "700",
		color: "#1E1B4B",
	},
	photoCountBadge: {
		flexDirection: "row",
		alignItems: "center",
		backgroundColor: "rgba(17,24,39,0.55)",
		paddingVertical: 4,
		paddingHorizontal: 8,
		borderRadius: 12,
	},
	photoCountText: {
		marginLeft: 4,
		color: "#FFFFFF",
		fontSize: 12,
		fontWeight: "600",
	},
	heroBottom: {
		position: "absolute",
		left: 16,
		right: 16,
		bottom: 14,
	},
	heroTitle: {
		color: "#FFFFFF",
		fontSize: 22,
		fontWeight: "800",
		letterSpacing: 0.2,
		textShadowColor: "rgba(0,0,0,0.35)",
		textShadowOffset: { width: 0, height: 1 },
		textShadowRadius: 4,
	},
	nextDepartureRow: {
		flexDirection: "row",
		alignItems: "center",
		marginTop: 6,
	},
	nextDepartureText: {
		marginLeft: 5,
		color: "#E0E7FF",
		fontSize: 13,
		fontWeight: "600",
	},
	tourBody: {
		paddingHorizontal: 16,
		paddingTop: 14,
		paddingBottom: 14,
	},
	routeRow: {
		flexDirection: "row",
		alignItems: "flex-start",
	},
	routeText: {
		flex: 1,
		marginLeft: 8,
		fontSize: 14,
		lineHeight: 20,
		color: "#6B7280",
	},
	routeEndpoint: {
		color: "#1F2937",
		fontWeight: "700",
	},
	routeArrow: {
		color: "#A5B4FC",
		fontWeight: "700",
	},
	tagRow: {
		flexDirection: "row",
		flexWrap: "wrap",
		marginTop: 12,
	},
	tagChip: {
		flexDirection: "row",
		alignItems: "center",
		borderWidth: 1,
		borderRadius: 12,
		paddingVertical: 4,
		paddingHorizontal: 10,
		marginRight: 6,
		marginBottom: 6,
	},
	tagDot: {
		width: 6,
		height: 6,
		borderRadius: 3,
		marginRight: 6,
	},
	tagText: {
		fontSize: 12,
		fontWeight: "700",
		marginLeft: 2,
	},
	cardFooter: {
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "space-between",
		marginTop: 10,
		paddingTop: 12,
		borderTopWidth: 1,
		borderTopColor: "#EEF2FF",
	},
	cardFooterText: {
		color: "#4F46E5",
		fontSize: 14,
		fontWeight: "700",
	},
	cardFooterArrow: {
		width: 30,
		height: 30,
		borderRadius: 10,
		backgroundColor: "#4F46E5",
		alignItems: "center",
		justifyContent: "center",
	},

	// Filters, loading, empty
	filterRow: {
		flexDirection: "row",
		flexWrap: "wrap",
		paddingHorizontal: 14,
		paddingTop: 10,
	},
	filterChip: {
		flexDirection: "row",
		alignItems: "center",
		backgroundColor: "#EEF2FF",
		borderColor: "#C7D2FE",
		borderWidth: 1,
		borderRadius: 16,
		paddingVertical: 6,
		paddingHorizontal: 12,
		marginRight: 8,
		marginBottom: 6,
	},
	filterChipText: {
		color: "#3730A3",
		fontSize: 13,
		fontWeight: "600",
		marginRight: 6,
	},
	loadingBox: {
		alignItems: "center",
		paddingVertical: 30,
	},
	loadingText: {
		marginTop: 10,
		color: "#6B7280",
		fontSize: 14,
	},
	emptyState: {
		alignItems: "center",
		paddingVertical: 60,
		paddingHorizontal: 30,
	},
	emptyIcon: {
		width: 80,
		height: 80,
		borderRadius: 24,
		backgroundColor: "#EEF2FF",
		alignItems: "center",
		justifyContent: "center",
		marginBottom: 16,
	},
	emptyTitle: {
		fontSize: 18,
		fontWeight: "800",
		color: "#1E1B4B",
	},
	emptySubtitle: {
		marginTop: 6,
		fontSize: 14,
		color: "#6B7280",
		textAlign: "center",
	},

	// Search panel
	searchPanel: {
		backgroundColor: "#FFFFFF",
		margin: 12,
		padding: 12,
		borderRadius: 20,
		shadowColor: "#312E81",
		shadowOffset: { width: 0, height: 4 },
		shadowOpacity: 0.08,
		shadowRadius: 10,
		elevation: 3,
	},
	searchPanelHeader: {
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "space-between",
		marginBottom: 6,
		paddingHorizontal: 4,
	},
	searchPanelTitle: {
		fontSize: 17,
		fontWeight: "800",
		color: "#1E1B4B",
	},
	searchCloseButton: {
		width: 30,
		height: 30,
		borderRadius: 10,
		backgroundColor: "#EEF2FF",
		alignItems: "center",
		justifyContent: "center",
	},
	searchButton: {
		flexDirection: "row",
		alignItems: "center",
		backgroundColor: "#4F46E5",
		paddingVertical: 10,
		paddingHorizontal: 20,
		borderRadius: 12,
	},
	searchButtonText: {
		marginLeft: 6,
		color: "#FFFFFF",
		fontSize: 15,
		fontWeight: "700",
	},
	item: {
		marginVertical: 18,
	    marginHorizontal: 8
	},
	itemHeader: {
		height: 220,
	},
	itemContent: {
		marginVertical: 8,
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
});
