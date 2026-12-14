import { BottomNavigation, BottomNavigationTab, Button, Card, List, Text ,Input, IndexPath, SelectItem} from "@ui-kitten/components";
import React,{useState,useEffect,useCallback,useRef, forwardRef} from "react";
import { TextInput, ListRenderItemInfo, StyleSheet, View , ScrollView,SafeAreaView, ActivityIndicator, TouchableOpacity, Text as RNText} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { Image } from "expo-image";
import { useRoute } from "@react-navigation/native";
import { Bus } from "./extra/data";

import { CachedImage } from '@georstat/react-native-image-cache';
import { SafeAreaProvider } from "react-native-safe-area-context";
import { SafeAreaLayout } from "./../../../components/safe-area-layout.component";

import axios, { AxiosResponse, AxiosRequestConfig, RawAxiosRequestHeaders } from 'axios';

import AppStore from "../../../store/AppStore";
import { useStore } from "mobx-store-provider";
import { HomeOutlineIcon, PersonOutlineIcon } from "../../../components/icons";
import { useFocusEffect } from '@react-navigation/native';
import EvilIcons from '@expo/vector-icons/EvilIcons';

import { TranportServiceSuggestions}  from "./extra/transportservices-auto-suggestions"

const client = axios.create({
	baseURL: 'https://routes.lk:7007'
});

import { useSafeAreaInsets } from "react-native-safe-area-context";

import {routeTypes, getRouteColor, vehcileTypes, getVehicleColor}  from "../../../app/routes-common";

//import * as Device from 'expo-device';
//import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';

import { AutocompleteDropdown ,IAutocompleteDropdownRef} from 'react-native-autocomplete-dropdown';

import { GooglePlacesAutocomplete } from 'react-native-google-places-autocomplete';
import AntDesign from '@expo/vector-icons/AntDesign';

import FontAwesome5 from '@expo/vector-icons/FontAwesome5';

import { toJS } from "mobx";
import { getSnapshot } from "mobx-state-tree";
import { vehicleKey, seatLayoutPhotoUrl, busVehiclePhotoUrl } from "../../../components/vehicle-select-dropdown.component";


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
	
	const isBusOwner = (): boolean => {
		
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
	// Coordinates are stored as strings; buses without a journey get empty ones instead of breaking the list.
	const coord = (value: any): string => (value == null ? "" : String(value));

	// Card photo and name per vehicle id, from each bus's transport service vehicles.
	const [vehiclesById, setVehiclesById] = useState<Record<string, { seatLayoutPhoto: string; title: string; vehicleType: string }>>({});
	// Theme colour per transport service id, from the same vehicles request.
	const [serviceColors, setServiceColors] = useState<Record<string, string>>({});
	const loadedServiceIds = useRef<Set<string>>(new Set());
	const loadVehicles = async (data: any[]) => {
		const serviceIds = Array.from(new Set(
			data.filter((b) => b?.vehicleId && b?.transportServiceId).map((b) => String(b.transportServiceId)),
		)).filter((id) => !loadedServiceIds.current.has(id));
		if (serviceIds.length === 0) return;
		serviceIds.forEach((id) => loadedServiceIds.current.add(id));
		const config: AxiosRequestConfig = {
			headers: { Accept: "application/json", token: appStore.user.accessToken } as RawAxiosRequestHeaders,
		};
		const results = await Promise.allSettled(serviceIds.map((id) => client.get(`/transportServices/${id}/vehicles`, config)));
		const found: Record<string, { seatLayoutPhoto: string; title: string; vehicleType: string }> = {};
		const colors: Record<string, string> = {};
		results.forEach((r, i) => {
			if (r.status !== "fulfilled") { loadedServiceIds.current.delete(serviceIds[i]); return; }
			if (r.value.data?.themeColor) colors[serviceIds[i]] = r.value.data.themeColor;
			(r.value.data?.vehicles || []).forEach((v: any) => {
				const key = vehicleKey(v);
				if (!key) return;
				found[key] = { seatLayoutPhoto: seatLayoutPhotoUrl(v.vehicleSeatLayoutId), title: v.title || "", vehicleType: v.vehicleType || "" };
			});
		});
		setVehiclesById((prev) => ({ ...prev, ...found }));
		setServiceColors((prev) => ({ ...prev, ...colors }));
	};

	// The list's stop model holds strings only; buses store stops in a few shapes ({ place } only, numeric coordinates, nulls).
	const toListStops = (stoppings: any): any[] =>
		(Array.isArray(stoppings) ? stoppings : []).map((st: any) => ({
			place: st?.place != null ? String(st.place) : "",
			latitude: st?.latitude != null ? String(st.latitude) : "",
			longitude: st?.longitude != null ? String(st.longitude) : "",
			time: st?.time != null ? String(st.time) : "",
		}));

	const populateBusses = (data: any) => {
		loadVehicles(Array.isArray(data) ? data : []);
		appStore.busses.reset();
		(Array.isArray(data) ? data : []).forEach((element) => {
			const journeyStart = element.journey?.stoppings?.[0];
			const returnStart = element.returnJourney?.stoppings?.[0];
			// Buses created without an `id` are opened by Mongo's `_id` (the backend accepts either).
			appStore.busses.addBus(String(element.id || element._id || ""),String(element.objectId || element._id || ""),element.transportServiceId,element.transportServiceName,element.transportServiceThemeColor || "",element.vehicleType || "",element.routeType,element.registrationNumber,element.title,element.description,toListStops(element.stoppings),element.vehicleId,
				coord(journeyStart?.latitude),coord(journeyStart?.longitude),coord(returnStart?.latitude),coord(returnStart?.longitude));
		});
	};

	// /byRouteType/:routeType"
	const loadBusses = async(searchUrl) => {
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
			console.log("searchUrl::####"+searchUrl);
			
			const response: AxiosResponse = await client.get(searchUrl, config);
			console.log(response.status);
			console.log(response.data);  
			//setBusses(response.data); 
			populateBusses(response.data);
			console.log(">>>"+appStore.busses.busses.length);
			var owner = isBusOwner(); 
			console.log("Is owner::"+owner);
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
			populateBusses(response.data);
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
		loadBusses("/buses/getAll");	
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
		
		
		const bus = appStore.busses.busses[info.index];
		console.log(bus.title);
		//console.log(" info.item._id"+ info.item._id+" journeyStartLatitude:"+bus.journey.stoppings[0].latitude);
		navigation && navigation.navigate("BusDetails", { id: bus.id , journeyStartLatitude: bus.journeyStartLatitude, journeyStartLongitude: bus.journeyStartLongitude, returnJourneyStartLatitude: bus.returnJourneyStartLatitude, returnJourneyStartLongitude: bus.returnJourneyStartLongitude});
	};

	// Photo URLs that failed to load; their cards fall back to the placeholder.
	const [failedPhotos, setFailedPhotos] = useState<string[]>([]);
	const onPhotoError = (url: string) =>
		setFailedPhotos(prev => (prev.includes(url) ? prev : [...prev, url]));

	const renderItemHeader = (info: ListRenderItemInfo<any>): React.ReactElement => {
		// The card image is the vehicle's first photo, served by GET /transportServices/:id/vehicles/:regNumber/photo;
		// if the vehicle has no photo, its seat layout photo.
		const vehicle = info.item.vehicleId ? vehiclesById[info.item.vehicleId] : undefined;
		const candidates = [busVehiclePhotoUrl(info.item.transportServiceId, info.item.registrationNumber), vehicle?.seatLayoutPhoto || ""];
		const photoUrl = candidates.find((u) => !!u && !failedPhotos.includes(u)) || "";
		const showPhoto = !!photoUrl;
		return (
			<View style={styles.heroContainer}>
				
				{showPhoto ? (
					<Image contentFit="cover" source={photoUrl} style={styles.heroImage} transition={250} onError={() => onPhotoError(photoUrl)} />
				) : (
					<View style={[styles.heroImage, styles.heroPlaceholder]}>
						<MaterialIcons name="directions-bus" size={56} color="#A5B4FC" />
					</View>
				)}

				{/* Darken the bottom of the photo so the title stays readable */}
				<LinearGradient
					colors={["transparent", "rgba(17,24,39,0.85)"]}
					style={styles.heroGradient}
					pointerEvents="none"
				/>

				<View style={styles.heroTopRow} pointerEvents="box-none">
					{!!vehicle?.title && (
						<View style={styles.photoCountBadge} pointerEvents="none">
							<MaterialIcons name="directions-bus" size={13} color="#FFFFFF" />
							<RNText style={styles.photoCountText} numberOfLines={1}>{vehicle.title}</RNText>
						</View>
					)}
				</View>

				<View style={styles.heroBottom} pointerEvents="none">
					<RNText style={styles.heroTitle} numberOfLines={2}>{info.item.title || "Untitled bus"}</RNText>
					{!!info.item.registrationNumber && (
						<View style={styles.plate}>
							<RNText style={styles.plateText}>{info.item.registrationNumber}</RNText>
						</View>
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
		loadBusses(url);	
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
		loadBusses(url);	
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
		loadBusses(url);	
	};

	const onRouteTypeClosePress = (): void => {
		setRouteType("");
		var url;
		if(transportService == ""){
			url = "/buses/getAll";
		}else{
			url = "/buses/byTransportService/"+transportServiceId;
		}
		loadBusses(url);	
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


	const renderItem = (info: ListRenderItemInfo<any>): React.ReactElement => {
		const stoppings: any[] = info.item.stoppings ?? [];
		// Type and colour come from the bus's vehicle and its transport service; older buses still carry their own.
		const busVehicle = info.item.vehicleId ? vehiclesById[info.item.vehicleId] : undefined;
		const vehicleType: string = busVehicle?.vehicleType || info.item.vehicleType || "";
		const serviceColor = serviceColors[info.item.transportServiceId] || info.item.transportServiceThemeColor || "#142169";
		return (
			<View style={styles.busCard} key={"bus_" + info.index}>
				<TouchableOpacity activeOpacity={0.9} onPress={() => onItemPress(info)}>
					{renderItemHeader(info)}
				</TouchableOpacity>

				<TouchableOpacity activeOpacity={0.85} onPress={() => onItemPress(info)} style={styles.busBody}>
					{stoppings.length > 0 && (
						<View style={styles.routeRow}>
							<MaterialIcons name="route" size={16} color="#4F46E5" style={{ marginTop: 2 }} />
							<RNText style={styles.routeText}>
								{stoppings.map((stopping, i) => (
									<RNText key={"stop_" + i}>
										{i > 0 && <RNText style={styles.routeArrow}>  →  </RNText>}
										<RNText style={i === 0 || i === stoppings.length - 1 ? styles.routeEndpoint : undefined}>
											{stopping.place}
										</RNText>
									</RNText>
								))}
							</RNText>
						</View>
					)}

					{!!info.item.description && (
						<RNText style={styles.description} numberOfLines={2}>{info.item.description}</RNText>
					)}

					<View style={styles.chipRow}>
						{!!vehicleType && (
							<View style={styles.vehicleChip}>
								<MaterialIcons name="airport-shuttle" size={13} color="#0E7490" />
								<RNText style={styles.vehicleChipText}>{vehicleType}</RNText>
							</View>
						)}
						{!!info.item.transportServiceName && (
							<TouchableOpacity
								style={[styles.serviceChip, { backgroundColor: serviceColor + "14", borderColor: serviceColor + "55" }]}
								onPress={() => onTransportServicePress(info.item)}
								activeOpacity={0.8}
								accessibilityRole="button"
								accessibilityLabel={`Show only ${info.item.transportServiceName} buses`}>
								<View style={[styles.serviceDot, { backgroundColor: serviceColor }]} />
								<RNText style={[styles.serviceChipText, { color: serviceColor }]} numberOfLines={1}>{info.item.transportServiceName}</RNText>
							</TouchableOpacity>
						)}
					</View>

					<View style={styles.cardFooter}>
						<RNText style={styles.cardFooterText}>View details</RNText>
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
					<MaterialIcons name="directions-bus" size={40} color="#4F46E5" />
				</View>
				<RNText style={styles.emptyTitle}>
					{routeType != "" || transportService != "" ? "No buses match these filters" : "No buses yet"}
				</RNText>
				<RNText style={styles.emptySubtitle}>
					{routeType != "" || transportService != ""
						? "Remove a filter above to see more buses."
						: "Tap the + button above to add your first bus."}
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
				loadBusses("/buses/byRouteType/"+appStore.bus.routeType);
			}else{
				setLoading(false);
			}
			console.log("busses:::"+appStore.busses.busses.length);
			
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
						<RNText style={styles.searchPanelTitle}>Find buses</RNText>
						<TouchableOpacity onPress={onSearchClosePress} style={styles.searchCloseButton} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} accessibilityRole="button" accessibilityLabel="Close search">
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
					<RNText style={styles.loadingText}>Loading buses…</RNText>
				</View>
			)}

			<List
				style={styles.list}
				contentContainerStyle={styles.listContent}
				// Plain snapshot: reloading resets the store, and cards must not hold the removed bus nodes.
				data={getSnapshot(appStore.busses.busses)}
				extraData={[failedPhotos, vehiclesById, serviceColors]}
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

	// Bus card
	busCard: {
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
		height: 210,
		borderTopLeftRadius: 22,
		borderTopRightRadius: 22,
		overflow: "hidden",
		backgroundColor: "#E0E7FF",
	},
	heroImage: {
		width: "100%",
		height: 210,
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
		height: 120,
	},
	heroTopRow: {
		position: "absolute",
		top: 12,
		left: 12,
		right: 12,
		flexDirection: "row",
		justifyContent: "flex-end",
		alignItems: "center",
	},
	photoCountBadge: {
		maxWidth: "55%",
		flexDirection: "row",
		alignItems: "center",
		backgroundColor: "rgba(17,24,39,0.55)",
		paddingVertical: 4,
		paddingHorizontal: 8,
		borderRadius: 12,
	},
	photoCountText: {
		flexShrink: 1,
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
		flexDirection: "row",
		alignItems: "flex-end",
		justifyContent: "space-between",
	},
	heroTitle: {
		flex: 1,
		color: "#FFFFFF",
		fontSize: 21,
		fontWeight: "800",
		letterSpacing: 0.2,
		marginRight: 10,
		textShadowColor: "rgba(0,0,0,0.35)",
		textShadowOffset: { width: 0, height: 1 },
		textShadowRadius: 4,
	},
	plate: {
		backgroundColor: "#FDE047",
		borderColor: "#1F2937",
		borderWidth: 1.5,
		borderRadius: 6,
		paddingVertical: 3,
		paddingHorizontal: 8,
	},
	plateText: {
		color: "#111827",
		fontSize: 13,
		fontWeight: "800",
		letterSpacing: 0.8,
	},
	busBody: {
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
	description: {
		marginTop: 8,
		fontSize: 13,
		lineHeight: 18,
		color: "#6B7280",
	},
	chipRow: {
		flexDirection: "row",
		flexWrap: "wrap",
		marginTop: 12,
	},
	vehicleChip: {
		flexDirection: "row",
		alignItems: "center",
		backgroundColor: "#ECFEFF",
		borderColor: "#A5F3FC",
		borderWidth: 1,
		borderRadius: 12,
		paddingVertical: 4,
		paddingHorizontal: 10,
		marginRight: 6,
		marginBottom: 6,
	},
	vehicleChipText: {
		marginLeft: 4,
		fontSize: 12,
		fontWeight: "700",
		color: "#0E7490",
	},
	serviceChip: {
		flexDirection: "row",
		alignItems: "center",
		borderWidth: 1,
		borderRadius: 12,
		paddingVertical: 4,
		paddingHorizontal: 10,
		marginRight: 6,
		marginBottom: 6,
		maxWidth: "100%",
	},
	serviceDot: {
		width: 6,
		height: 6,
		borderRadius: 3,
		marginRight: 6,
	},
	serviceChipText: {
		fontSize: 12,
		fontWeight: "700",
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

	// Search panel
	searchPanel: {
		backgroundColor: "#FFFFFF",
		borderRadius: 18,
		marginHorizontal: 14,
		marginTop: 10,
		padding: 12,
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
		borderRadius: 15,
		backgroundColor: "#EEF2FF",
		alignItems: "center",
		justifyContent: "center",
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
