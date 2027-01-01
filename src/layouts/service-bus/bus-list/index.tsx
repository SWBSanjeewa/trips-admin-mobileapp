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


const client = axios.create({
	baseURL: BASE_URL
});

import { useSafeAreaInsets } from "react-native-safe-area-context";

import {routeTypes, getRouteColor, vehcileTypes, getVehicleColor}  from "../../../app/routes-common";

//import * as Device from 'expo-device';
//import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';

import { AutocompleteDropdown ,IAutocompleteDropdownRef} from 'react-native-autocomplete-dropdown';

import AntDesign from '@expo/vector-icons/AntDesign';

import FontAwesome5 from '@expo/vector-icons/FontAwesome5';

import { toJS } from "mobx";
import { getSnapshot } from "mobx-state-tree";
import { vehicleKey, seatLayoutPhotoUrl, busVehiclePhotoUrl } from "../../../components/vehicle-select-dropdown.component";
import { BASE_URL } from "../../../config";
import { Anywhere, SearchResultsHeader, StopSearchPanel, runsBetween, suggestNames } from "../../../components/stop-search-panel.component";
import { loadHomeTown } from "../../../app/home-town";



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

	// Search works on the buses already loaded, which are the ones this user may see.
	const [from, setFrom] = useState("");
	const [to, setTo] = useState("");
	// From or To "Anywhere": any stop; searched has "" for it.
	const [anywhere, setAnywhere] = useState<Anywhere>({ from: false, to: false });
	const [searched, setSearched] = useState<{ from: string; to: string; fromAny: boolean; toAny: boolean } | null>(null);
	const [serviceFilter, setServiceFilter] = useState<{ id: string; name: string } | null>(null);
	// Each loaded bus's stop names, journey and return journey in order, by bus id.
	const stopsById = useRef<Record<string, string[][]>>({});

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
		const stops: Record<string, string[][]> = {};
		(Array.isArray(data) ? data : []).forEach((element) => {
			const places = (list: any) => (Array.isArray(list) ? list : []).map((st: any) => st?.place).filter(Boolean).map(String);
			stops[String(element._id || "")] = [places(element.journey?.stoppings), places(element.returnJourney?.stoppings), places(element.stoppings)].filter((l) => l.length);
			const journeyStart = element.journey?.stoppings?.[0];
			const returnStart = element.returnJourney?.stoppings?.[0];
			// The backend finds buses by Mongo's `_id` only.
			appStore.busses.addBus(String(element._id || ""),String(element._id || ""),element.transportServiceId,element.transportServiceName,element.transportServiceThemeColor || "",element.vehicleType || "",element.routeType,element.registrationNumber,element.title,element.description,toListStops(element.stoppings),element.vehicleId,
				coord(journeyStart?.latitude),coord(journeyStart?.longitude),coord(returnStart?.latitude),coord(returnStart?.longitude));
		});
		stopsById.current = stops;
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

	// Start with buses from the user's home town to anywhere, unless a search was started meanwhile.
	const searchTouched = useRef(false);
	useEffect(() => {
		let active = true;
		(async () => {
			const town = appStore.user.homeTown || await loadHomeTown(appStore);
			const place = town?.place?.trim();
			if (!active || !place || searchTouched.current) return;
			setFrom(place);
			appStore.searchContext.setFrom(place);
			setAnywhere({ from: false, to: true });
			setSearched({ from: place, to: "", fromAny: false, toAny: true });
		})();
		return () => { active = false; };
	}, []);

	const clearSearch = (): void => {
		searchTouched.current = true;
		appStore.searchContext.reset();
		setFrom("");
		setTo("");
		setAnywhere({ from: false, to: false });
		setSearched(null);
		setServiceFilter(null);
	};
	const onSearchClosePress = (): void => {
		searchCallback(false);
		clearSearch();
	};
	const onFromChange = (value: string) => { searchTouched.current = true; setFrom(value); appStore.searchContext.setFrom(value); };
	const onToChange = (value: string) => { searchTouched.current = true; setTo(value); appStore.searchContext.setTo(value); };
	const onAnywhereChange = (value: Anywhere) => { searchTouched.current = true; setAnywhere(value); };
	// Stop names of the loaded buses that contain what was typed.
	const suggestStops = async (q: string): Promise<string[]> => suggestNames(Object.values(stopsById.current).flat(2), q);


	const onSearchPress = (): void => {
		searchTouched.current = true;
		setSearched({ from: anywhere.from ? "" : from.trim(), to: anywhere.to ? "" : to.trim(), fromAny: anywhere.from, toAny: anywhere.to });
		//loadBusses("/buses/search/routeType/"+appStore.searchContext.type+
		//"/transportService/"+appStore.searchContext.transportServiceName+
		//"/from/"+appStore.searchContext.from+
		//"/to/"+appStore.searchContext.to);
	};


	const onItemPress = (info: ListRenderItemInfo<Bus>): void => {
		
		
		// By id: the list shown may be filtered.
		const bus = appStore.busses.busses.find((b) => b.id === info.item.id);
		if (!bus) return;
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
								onPress={() => setServiceFilter({ id: String(info.item.transportServiceId), name: info.item.transportServiceName })}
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
					{searched || serviceFilter ? "No buses match this search" : "No buses yet"}
				</RNText>
				<RNText style={styles.emptySubtitle}>
					{searched || serviceFilter
						? "Try another stop, or clear the search to see every bus."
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

	// Plain snapshot: reloading resets the store, and cards must not hold the removed bus nodes.
	const allBuses: any[] = getSnapshot(appStore.busses.busses) as any[];
	const shown = allBuses.filter((b) =>
		(!serviceFilter || String(b.transportServiceId) === serviceFilter.id)
		// Anywhere to anywhere is every bus.
		&& (!searched || (!searched.from && !searched.to) || runsBetween(stopsById.current[b.id] || [], searched.from, searched.to)));
	const stopsLabel = !searched ? ""
		: searched.from && searched.to ? `${searched.from} → ${searched.to}`
		: searched.from ? (searched.toAny ? `${searched.from} → Anywhere` : `Stops at ${searched.from}`)
		: searched.to ? (searched.fromAny ? `Anywhere → ${searched.to}` : `Stops at ${searched.to}`)
		: "Anywhere → Anywhere";
	const searchLabel = [stopsLabel, serviceFilter?.name].filter(Boolean).join(" · ");

	return (
		<SafeAreaLayout style={styles.parentContainer}>
		
		<ScrollView ref={refScrollView } keyboardShouldPersistTaps="always"> 
			
			{search && (
				<View style={{ paddingHorizontal: 14, paddingTop: 10 }}>
					<StopSearchPanel title="Find buses" from={from} to={to} onFromChange={onFromChange} onToChange={onToChange} suggest={suggestStops}
						onSearch={onSearchPress} onClose={onSearchClosePress} buttonText="Search Buses" requireBoth={false}
						anywhere={anywhere} onAnywhereChange={onAnywhereChange} />
				</View>
			)}

			{!loading && (searched || serviceFilter) ? (
				<View style={{ paddingHorizontal: 14, paddingTop: search ? 0 : 10 }}>
					<SearchResultsHeader count={shown.length} noun={["bus", "buses"]} searched={searchLabel} onClear={search ? undefined : clearSearch} />
				</View>
			) : null}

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
				data={shown}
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
