import { BottomNavigation, BottomNavigationTab, Button, Card, List, Text ,Input, IndexPath, SelectItem} from "@ui-kitten/components";
import React,{useState,useEffect,useCallback,useRef, forwardRef} from "react";
import { TextInput, ListRenderItemInfo, StyleSheet, View , ScrollView,Pressable, ActivityIndicator, TouchableOpacity, Text as RNText} from "react-native";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { getComfortClassStyle } from "../../../app/schedule-format";
import { useRoute } from "@react-navigation/native";
import { RouteBus } from "./extra/data";

import { CachedImage } from '@georstat/react-native-image-cache';
import { Image } from 'expo-image';
import { SafeAreaProvider } from "react-native-safe-area-context";
import { SafeAreaLayout } from "./../../../components/safe-area-layout.component";

import axios, { AxiosResponse, AxiosRequestConfig, RawAxiosRequestHeaders } from 'axios';

import AppStore from "../../../store/AppStore";
import { useStore } from "mobx-store-provider";
import { HomeOutlineIcon, PersonOutlineIcon } from "../../../components/icons";
import { useFocusEffect } from '@react-navigation/native';
import EvilIcons from '@expo/vector-icons/EvilIcons';

import {routeBusTypes, operatorTypes, getRouteBusThemePhotoUrl, getSelectedDaysFromNumbers}  from "../../../app/routes-common";

import { TranportServiceSuggestions}  from "./extra/transportservices-auto-suggestions";
import { StoppingsSuggestions}  from "./extra/stoppings-auto-suggestions";

const client = axios.create({
	baseURL: BASE_URL
});

import { useSafeAreaInsets } from "react-native-safe-area-context";

import {routeTypes, getRouteColor, vehcileTypes, getTourTypeColor}  from "../../../app/routes-common";

//import * as Device from 'expo-device';
//import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';

import { AutocompleteDropdown ,IAutocompleteDropdownRef} from 'react-native-autocomplete-dropdown';

import AntDesign from '@expo/vector-icons/AntDesign';

import FontAwesome5 from '@expo/vector-icons/FontAwesome5';

import { toJS } from "mobx";

import DateTimePickerModal from "react-native-modal-datetime-picker";

import { format ,add} from 'date-fns'
import { BASE_URL } from '../../../config';

export default React.forwardRef(({ navigation,searchCallback, search },ref) => {
	
	const { refFrom, refTo ,refScrollView} = ref;
	//const refAutoCompleteFrom = useRef();

	const refAutoCompleteTo = useRef();

	const insetsConfig = useSafeAreaInsets();

	const routeTypeRef = useRef<typeof IAutocompleteDropdownRef>();

	const GOOGLE_GEO_API_KEY="AIzaSyDmFlx79dIq9lzTupQGttpE8m8eQ5ZS5yA"

	const route = useRoute();

	const [selectedDate, setSelectedDate] = useState();
	
	const [isDatePickerVisible, setDatePickerVisibility] = useState(false);

	
	const [searchClose, setSearchClose] = React.useState(false);

	const [forceRefresh, setForceRefresh] = React.useState(false);

	const [localSearch, setLocalSearch] = React.useState(true);

	const [loading, setLoading] = useState(true);

	const [routeType, setRouteType] = React.useState("");

	const [transportService, setTransportService] = React.useState("");

	const [transportServiceId, setTransportServiceId] = React.useState("");

	const [expoPushToken, setExpoPushToken] = React.useState("");

	const [transportServiceSuggestionsList, setTransportServiceSuggestionsList] = useState(null)

	const dropdownController = useRef(null)

  	const searchRef = useRef(null);

	const [defaultDate, setDefaultDate] = React.useState<Date>(new Date());

	const [searchFrom, setSearchFrom] = React.useState("");

	const [searchTo, setSearchTo] = React.useState("");

	const [selectedIndexBusType, setSelectedIndexBusType] = React.useState<IndexPath | IndexPath[]>(new IndexPath(0));
	const searchRouteType = routeTypes[selectedIndexBusType.row];

	const ItemSeparatorComponent = () => <View style={{ height: 1, width: '100%', backgroundColor: '#d8e1e6' }} />

	const InputComponent = () => <TextInput  value={appStore.searchContext.type} />
	

	const appStore = useStore(AppStore);

	const [reload, setReload] = React.useState(false);

	const hideDatePicker = () => {
		setDatePickerVisibility(false);
	};

	// Route numbers whose theme picture failed to load; their cards show a bus icon instead.
	const [failedThemePhotos, setFailedThemePhotos] = useState<string[]>([]);
	
	const isTourOwner = (): boolean => {
		
		console.log("isBusOwner"+appStore.user.mobileNumber);
		if(appStore.user.role == "admin"){
			console.log("role is admin");
			return true;
		}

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
	const loadRouteBuses = async(searchUrl) => {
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
			appStore.routeBuses.reset();
			response.data.forEach((element) => appStore.routeBuses.addRouteBus(element._id,element.title,element.routeNo,element.operator,element.transportAuthority,element.typeOfService,element.stoppingPlaces, element.distance, element.runningTime,element.journey,element.returnJourney));
			console.log(">>>"+appStore.routeBuses.routeBuses.length);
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
				"from": appStore.searchContext.from,
				"to": appStore.searchContext.to,
			},
			headers: {
			  'Accept': 'application/json',
			  'token': appStore.user.accessToken
			} as RawAxiosRequestHeaders,
		  };
		  console.log("appStore.searchContext.from::"+appStore.searchContext.from);
		  console.log("appStore.searchContext.to::"+appStore.searchContext.to);
		  try {
			console.log("appStore.user.accessToken::####"+appStore.user.accessToken);
			const userId = appStore.user.mobileNumber;
			
			const response: AxiosResponse = await client.get(searchUrl, config);
			console.log(response.status);
			console.log(response.data);  
			appStore.routeBuses.reset();
			response.data.forEach((element) => appStore.routeBuses.addRouteBus(element._id,element.title,element.routeNo,element.operator,element.transportAuthority,element.typeOfService,element.stoppingPlaces, element.distance, element.runningTime,element.journey,element.returnJourney));
			
		  } catch(err) {
			console.log(searchUrl);
			console.log(err);
			
		  }  
		  setLoading(false);
	};


	const onSearchClosePress = (): void => {	
		appStore.searchContext.reset();
		searchCallback(false);
		loadRouteBuses("/routebuses/getAll");	
	};

	const onSearchPress = (): void => {
		console.log(JSON.stringify(toJS(appStore.searchContext)));	
		searchBusses("/routebuses/search/buses");
		//loadBusses("/buses/search/routeType/"+appStore.searchContext.type+
		//"/transportService/"+appStore.searchContext.transportServiceName+
		//"/from/"+appStore.searchContext.from+
		//"/to/"+appStore.searchContext.to);
	};


	const onItemPress = (info: ListRenderItemInfo<RouteBus>): void => {
		
		
		const routeBus = appStore.routeBuses.routeBuses[info.index];
		//console.log(bus.title);
		//console.log(" info.item._id"+ info.item._id+" journeyStartLatitude:"+bus.journey.stoppings[0].latitude);
		console.log(JSON.stringify(routeBus));
		navigation && navigation.navigate("RouteBusDetails", { id: routeBus.objectId , reload: true, runningTime: routeBus.runningTime});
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
			url = "/routebuses/byTransportService/"+item.transportServiceId;
		}else{
			url = "/routebuses/search/routeType/"+routeType+"/transportService/"+item.transportServiceId;
		}
		console.log("url::"+url);
		loadRouteBuses(url);	
	};

	const onRouteTypePress = (routeType): void => {
		setRouteType(routeType);
		var url;
		if(transportService == ""){
			url = "/routebuses/byRouteType/"+routeType;
		}else{
			url = "/routebuses/search/routeType/"+routeType+"/transportService/"+transportServiceId;
		}
		console.log("url::"+url);
		loadRouteBuses(url);	
	};

	

	const onTransportServiceClosePress = (): void => {
		setTransportService("");
		setTransportServiceId("");
		var url;
		if(routeType == ""){
			url = "/routebuses/getAll";
		}else{
			url = "/routebuses/byRouteType/"+routeType;
		}
		loadRouteBuses(url);	
	};

	const onRouteTypeClosePress = (): void => {
		setRouteType("");
		var url;
		if(transportService == ""){
			url = "/routebuses/getAll";
		}else{
			url = "/routebuses/byTransportService/"+transportServiceId;
		}
		loadRouteBuses(url);	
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

	const getOpenStatus = (index) => {
		if(index==0){
			return true;
		}
		return false;
	};

	
	const getTimetableTypeText = (timetable) => {
		if(timetable.type =="Selected Days"){
			return getSelectedDaysFromNumbers(timetable.runningDays);
		}
		return timetable.type;
	};

	const renderItem = (info: ListRenderItemInfo<any>): React.ReactElement => {
		const item = info.item;
		const places: any[] = item.stoppingPlaces ?? [];
		const service = item.typeOfService ? getComfortClassStyle(item.typeOfService) : null;
		const serviceInfo = routeBusTypes.find(t => t.name === item.typeOfService);
		const operatorColor = operatorTypes.find(o => o.name === item.operator)?.themeColor || "#4B5563";
		const themePhoto = getRouteBusThemePhotoUrl(item.operator, item.typeOfService);
		const themeUrl = themePhoto ? BASE_URL + "/route_buses/" + themePhoto : "";
		const showPhoto = !!themeUrl && !failedThemePhotos.includes(themeUrl);
		const hasStats = !!item.distance || !!item.runningTime;
		return (
			<TouchableOpacity
				style={styles.routeCard}
				key={"route_" + info.index}
				activeOpacity={0.88}
				onPress={() => onItemPress(info)}
				accessibilityRole="button"
				accessibilityLabel={`Route ${item.routeNo} ${item.title}`}>

				{/* Route number and title */}
				<View style={styles.cardTop}>
					{!!item.routeNo && (
						<View style={styles.routeNoBadge}>
							<RNText style={styles.routeNoText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{item.routeNo}</RNText>
						</View>
					)}
					<RNText style={styles.routeTitle} numberOfLines={2}>{item.title || "Untitled route"}</RNText>
				</View>

				{/* Bus picture and stops */}
				<View style={styles.cardMiddle}>
					<View style={styles.themeFrame}>
						{showPhoto ? (
							<Image
								contentFit="contain"
								source={themeUrl}
								style={styles.themeImage}
								transition={200}
								onError={() => setFailedThemePhotos(prev => prev.includes(themeUrl) ? prev : [...prev, themeUrl])}
							/>
						) : (
							<MaterialIcons name="directions-bus" size={36} color="#A5B4FC" />
						)}
					</View>
					<View style={styles.stopsColumn}>
						{places.length > 0 ? (
							<RNText style={styles.routeText} numberOfLines={4}>
								{places.map((stopping, i) => (
									<RNText key={"stop_" + i}>
										{i > 0 && <RNText style={styles.routeArrow}>  →  </RNText>}
										<RNText style={i === 0 || i === places.length - 1 ? styles.routeEndpoint : undefined}>
											{stopping.place}
										</RNText>
									</RNText>
								))}
							</RNText>
						) : (
							<RNText style={styles.mutedText}>No stops added yet</RNText>
						)}
					</View>
				</View>

				{/* Authority, operator, service type */}
				<View style={styles.chipRow}>
					{!!service && (
						<View style={[styles.chip, { backgroundColor: service.bg, borderColor: service.border }]}>
							<MaterialIcons name={service.icon} size={13} color={service.fg} />
							<RNText style={[styles.chipText, { color: service.fg }]}>{item.typeOfService}</RNText>
							{serviceInfo?.ac && (
								<View style={styles.acBadge}>
									<MaterialIcons name="ac-unit" size={10} color="#0369A1" />
									<RNText style={styles.acBadgeText}>AC</RNText>
								</View>
							)}
						</View>
					)}
					{!!item.operator && (
						<View style={[styles.chip, { backgroundColor: operatorColor + "12", borderColor: operatorColor + "40" }]}>
							<View style={[styles.chipDot, { backgroundColor: operatorColor }]} />
							<RNText style={[styles.chipText, { color: operatorColor }]}>{item.operator}</RNText>
						</View>
					)}
					{!!item.transportAuthority && (
						<View style={[styles.chip, styles.authorityChip]}>
							<MaterialIcons name="account-balance" size={12} color="#4B5563" />
							<RNText style={[styles.chipText, { color: "#4B5563" }]}>{item.transportAuthority}</RNText>
						</View>
					)}
				</View>

				{/* Distance and running time */}
				<View style={styles.cardFooter}>
					{hasStats ? (
						<View style={styles.statsRow}>
							{!!item.distance && (
								<View style={styles.stat}>
									<MaterialIcons name="straighten" size={15} color="#4F46E5" />
									<RNText style={styles.statText}>{item.distance} km</RNText>
								</View>
							)}
							{!!item.runningTime && (
								<View style={styles.stat}>
									<MaterialIcons name="schedule" size={15} color="#0E7490" />
									<RNText style={styles.statText}>{item.runningTime}</RNText>
								</View>
							)}
						</View>
					) : (
						<RNText style={styles.cardFooterLink}>View details</RNText>
					)}
					<View style={styles.cardFooterArrow}>
						<MaterialIcons name="arrow-forward" size={16} color="#FFFFFF" />
					</View>
				</View>
			</TouchableOpacity>
		);
	};

	const renderEmpty = (): React.ReactElement | null => (
		loading ? null : (
			<View style={styles.emptyState}>
				<View style={styles.emptyIcon}>
					<MaterialIcons name="alt-route" size={40} color="#4F46E5" />
				</View>
				<RNText style={styles.emptyTitle}>{search ? "No routes found" : "No routes yet"}</RNText>
				<RNText style={styles.emptySubtitle}>
					{search ? "Try different From and To stops." : "Tap the + button above to add a route."}
				</RNText>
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

	const handleConfirm = (date) => {
				//console.warn("A date has been picked: ", date);
				//setTime(date);
			//	var newdate  = new TZDate("2024-09-12T00:00:00Z", "Asia/Singapore");
		
				hideDatePicker();  
				setDefaultDate(date);
				//const timeZoneOffsetInMinutes = date.getTimezoneOffset();
				//console.log(">>"+timeZoneOffsetInMinutes);
				//const utcTime = date.getTime() - (timeZoneOffsetInMinutes * 60000);
				//const actualDate = new Date(utcTime); //setting the actual date on dateTimePicker renders the correct date on calendar.
				console.warn("A date has been actualDate: ", date);
				console.warn("A date has been actualDate: ", format(date, 'yyyy-MM-dd'));
	
				console.warn("A date has been actualDate +2 : ", add(date, { days: 2 }));
	
				//appStore.tour.addSchedule("","",format(date, 'yyyy-MM-dd'), format(date, 'yyyy-MM-dd'),format(date, 'yyyy-MM-dd'),format(date, 'yyyy-MM-dd'),"",[]);
				//appStore.tour.addSc.setTime(format(date, 'hh:mm a'));
	
				//setStartDate(date);
				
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
				loadRouteBuses("/routeBuses/getAll");
			}else{
				setLoading(false);
			}
			console.log("tours:::"+appStore.routeBuses.routeBuses.length);
			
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
						<RNText style={styles.searchPanelTitle}>Find routes</RNText>
						<TouchableOpacity onPress={onSearchClosePress} style={styles.searchCloseButton} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} accessibilityRole="button" accessibilityLabel="Close search">
							<MaterialIcons name="close" size={18} color="#4F46E5" />
						</TouchableOpacity>
					</View>

					<View style={[styles.searchField, { zIndex: 3 }]}>
						<View style={styles.searchLabelRow}>
							<View style={[styles.searchLabelDot, { backgroundColor: "#059669" }]} />
							<RNText style={styles.searchLabel}>From</RNText>
						</View>
						<StoppingsSuggestions stoppingType="from"/>
					</View>

					<View style={[styles.searchField, { zIndex: 2 }]}>
						<View style={styles.searchLabelRow}>
							<View style={[styles.searchLabelDot, { backgroundColor: "#DC2626" }]} />
							<RNText style={styles.searchLabel}>To</RNText>
						</View>
						<StoppingsSuggestions stoppingType="to"/>
					</View>

					<View style={styles.searchField}>
						<View style={styles.searchLabelRow}>
							<MaterialIcons name="event" size={13} color="#6B7280" />
							<RNText style={[styles.searchLabel, { marginLeft: 4 }]}>Date</RNText>
						</View>
						<TouchableOpacity
							style={styles.dateField}
							onPress={() => setDatePickerVisibility(true)}
							activeOpacity={0.8}
							accessibilityRole="button"
							accessibilityLabel={`Date, ${format(defaultDate, 'EEEE d MMMM yyyy')}`}>
							<RNText style={styles.dateFieldText}>{format(defaultDate, 'EEE, d MMM yyyy')}</RNText>
							<MaterialIcons name="keyboard-arrow-down" size={22} color="#6B7280" />
						</TouchableOpacity>
					</View>

					<View style={{paddingTop: 12, flexDirection: "row", justifyContent: "flex-end"}}>
						<TouchableOpacity style={styles.searchButton} onPress={()=>onSearchPress()} activeOpacity={0.85} accessibilityRole="button">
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
						<TouchableOpacity style={styles.filterChip} onPress={() => onRouteTypeClosePress()} activeOpacity={0.8} accessibilityRole="button" accessibilityLabel={`Remove route filter ${routeType}`}>
							<RNText style={styles.filterChipText}>Route: {routeType}</RNText>
							<MaterialIcons name="close" size={14} color="#4F46E5" />
						</TouchableOpacity>
					)}
					{transportService != "" && (
						<TouchableOpacity style={styles.filterChip} onPress={() => onTransportServiceClosePress()} activeOpacity={0.8} accessibilityRole="button" accessibilityLabel={`Remove service filter ${transportService}`}>
							<RNText style={styles.filterChipText}>Service: {transportService}</RNText>
							<MaterialIcons name="close" size={14} color="#4F46E5" />
						</TouchableOpacity>
					)}
				</View>
			)}

			{loading && (
				<View style={styles.loadingBox}>
					<ActivityIndicator size="large" color="#4F46E5" />
					<RNText style={styles.loadingText}>Loading routes…</RNText>
				</View>
			)}

			<List
				style={styles.list}
				contentContainerStyle={styles.listContent}
				data={appStore.routeBuses.routeBuses}
				extraData={failedThemePhotos}
				renderItem={renderItem}
				ListEmptyComponent={renderEmpty}
			/>
				</ScrollView>

				<DateTimePickerModal
											isVisible= {isDatePickerVisible}
											date={selectedDate}
											mode="date"
											display="inline"
											onConfirm={handleConfirm}
											onCancel={hideDatePicker}/>	
			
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

	// Route card
	routeCard: {
		backgroundColor: "#FFFFFF",
		borderRadius: 20,
		padding: 16,
		marginVertical: 8,
		shadowColor: "#312E81",
		shadowOffset: { width: 0, height: 6 },
		shadowOpacity: 0.1,
		shadowRadius: 14,
		elevation: 5,
	},
	cardTop: {
		flexDirection: "row",
		alignItems: "center",
	},
	routeNoBadge: {
		minWidth: 56,
		maxWidth: 110,
		height: 44,
		paddingHorizontal: 10,
		borderRadius: 12,
		backgroundColor: "#1E1B4B",
		alignItems: "center",
		justifyContent: "center",
		marginRight: 12,
	},
	routeNoText: {
		color: "#FDE047",
		fontSize: 18,
		fontWeight: "900",
		letterSpacing: 0.5,
	},
	routeTitle: {
		flex: 1,
		fontSize: 18,
		fontWeight: "800",
		color: "#111827",
	},
	cardMiddle: {
		flexDirection: "row",
		alignItems: "center",
		marginTop: 14,
	},
	themeFrame: {
		width: 84,
		height: 84,
		borderRadius: 14,
		backgroundColor: "#F5F7FF",
		borderWidth: 1,
		borderColor: "#E0E7FF",
		alignItems: "center",
		justifyContent: "center",
		overflow: "hidden",
		marginRight: 12,
	},
	themeImage: {
		width: 78,
		height: 78,
	},
	stopsColumn: {
		flex: 1,
	},
	routeText: {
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
	mutedText: {
		fontSize: 14,
		color: "#9CA3AF",
	},
	chipRow: {
		flexDirection: "row",
		flexWrap: "wrap",
		marginTop: 14,
	},
	chip: {
		flexDirection: "row",
		alignItems: "center",
		borderWidth: 1,
		borderRadius: 12,
		paddingVertical: 4,
		paddingHorizontal: 10,
		marginRight: 6,
		marginBottom: 6,
	},
	chipDot: {
		width: 6,
		height: 6,
		borderRadius: 3,
	},
	chipText: {
		marginLeft: 5,
		fontSize: 12,
		fontWeight: "700",
	},
	authorityChip: {
		backgroundColor: "#F3F4F6",
		borderColor: "#E5E7EB",
	},
	acBadge: {
		flexDirection: "row",
		alignItems: "center",
		backgroundColor: "#E0F2FE",
		borderRadius: 8,
		paddingHorizontal: 5,
		paddingVertical: 1,
		marginLeft: 6,
	},
	acBadgeText: {
		marginLeft: 2,
		fontSize: 10,
		fontWeight: "800",
		color: "#0369A1",
	},
	cardFooter: {
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "space-between",
		marginTop: 6,
		paddingTop: 12,
		borderTopWidth: 1,
		borderTopColor: "#EEF2FF",
	},
	statsRow: {
		flexDirection: "row",
		alignItems: "center",
		flex: 1,
	},
	stat: {
		flexDirection: "row",
		alignItems: "center",
		marginRight: 16,
	},
	statText: {
		marginLeft: 5,
		fontSize: 14,
		fontWeight: "700",
		color: "#1F2937",
	},
	cardFooterLink: {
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

	// Search panel
	searchPanel: {
		backgroundColor: "#FFFFFF",
		borderRadius: 18,
		marginHorizontal: 14,
		marginTop: 10,
		padding: 14,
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
		marginBottom: 4,
	},
	searchPanelTitle: {
		fontSize: 17,
		fontWeight: "800",
		color: "#1E1B4B",
	},
	searchCloseButton: {
		width: 30,
		height: 30,
		borderRadius: 15,
		backgroundColor: "#EEF2FF",
		alignItems: "center",
		justifyContent: "center",
	},
	searchField: {
		marginTop: 10,
	},
	searchLabelRow: {
		flexDirection: "row",
		alignItems: "center",
		marginBottom: 6,
	},
	searchLabelDot: {
		width: 8,
		height: 8,
		borderRadius: 4,
		marginRight: 6,
	},
	searchLabel: {
		fontSize: 12,
		fontWeight: "700",
		color: "#6B7280",
		textTransform: "uppercase",
		letterSpacing: 0.4,
	},
	dateField: {
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "space-between",
		minHeight: 44,
		paddingHorizontal: 12,
		borderRadius: 10,
		borderWidth: 1,
		borderColor: "#E4E9F2",
		backgroundColor: "#F7F9FC",
	},
	dateFieldText: {
		fontSize: 15,
		fontWeight: "600",
		color: "#111827",
	},
	searchButton: {
		flexDirection: "row",
		alignItems: "center",
		backgroundColor: "#4F46E5",
		paddingVertical: 10,
		paddingHorizontal: 18,
		borderRadius: 12,
	},
	searchButtonText: {
		color: "#FFFFFF",
		fontSize: 15,
		fontWeight: "700",
		marginLeft: 6,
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
		borderRadius: 40,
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
});
