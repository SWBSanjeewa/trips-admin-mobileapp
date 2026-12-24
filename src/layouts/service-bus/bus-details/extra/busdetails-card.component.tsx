import { TopNavigationAction,Input, Button, Card, Avatar, Text ,Divider, IconElement} from "@ui-kitten/components";
import React,{useState,useEffect,useRef,forwardRef,useImperativeHandle} from "react";
import { View, ScrollView, TouchableOpacity, Image, Text as RNText, StyleSheet, ActivityIndicator, Alert,ListRenderItemInfo} from "react-native";
import { useRoute } from "@react-navigation/native";
import AppStore from "../../../../store/AppStore";
import { useStore } from "mobx-store-provider";
import { observer } from "mobx-react";
import { addDays, format, isToday, isTomorrow, isYesterday } from "date-fns";
import { Passenger,Owner } from "./data";

import { CachedImage } from '@georstat/react-native-image-cache';
import { Image as ExpoImage } from 'expo-image';
import Galeria from "@nandorojo/galeria/build/GaleriaView";

import axios, { AxiosResponse, AxiosRequestConfig, RawAxiosRequestHeaders } from 'axios';

import { useSafeAreaInsets } from "react-native-safe-area-context";
import RBSheet from 'react-native-raw-bottom-sheet';

import { DayPicker } from '@routeslk/react-native-picker-weekday';

import MaterialIcons from '@expo/vector-icons/MaterialIcons';

import { ArrowIosBackIcon } from "../../../../components/icons";


import { SafeAreaLayout } from "../../../../components/safe-area-layout.component";

const client = axios.create({
	baseURL: BASE_URL
});

import { toJS } from "mobx";

import {
	MaterialIcons as MDIcon,
} from '@expo/vector-icons';

import BottomSheet, { BottomSheetBackdrop, BottomSheetScrollView } from '@gorhom/bottom-sheet';

import {routeTypes, vehcileTypes, getVehicleColor}  from "../../../../app/routes-common";

import EvilIcons from '@expo/vector-icons/EvilIcons';

import { useFocusEffect } from '@react-navigation/native';
import { busDateNote, runsOnDate } from "../../../../services/running-days";
import { useBusVehicle, busVehiclePhotoUrl, seatLayoutPhotoUrl } from "../../../../components/vehicle-select-dropdown.component";
import { BASE_URL } from "../../../../config";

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
// Observes the bus so the page refreshes after Edit Bus changes it.
export const BusDetailsCard = observer(React.forwardRef(({navigation},refStandard) => {

	const [journeyWeekdays, setJourneyWeekdays] = React.useState([2,3,4,5,6])

	const [returnJourneyWeekdays, setReturnJourneyWeekdays] = React.useState([2,3,4,5,6])
	
	const appStore = useStore(AppStore);


	const insetsConfig = useSafeAreaInsets();

	const refStandardConfirmation = useRef();

	const [loading, setLoading] = useState(true);

	// Day shown in the date bar; starts on today.
	const [selectedDate, setSelectedDate] = useState<Date>(() => new Date());
	const changeDay = (days: number) => setSelectedDate((date) => addDays(date, days));


	

	const route = useRoute<any>();

	const [journeyLiveChecked, setJourneyLiveChecked] = React.useState(false);

	const [returnJourneyLiveChecked, setReturnJourneyLiveChecked] = React.useState(false);

	// Photo URLs that failed to load; the hero falls back to the next one.
	const [failedPhotos, setFailedPhotos] = useState<string[]>([]);

	// Photo, type and seat count come from the bus's transport service vehicle; the colour from its service.
	const { vehicle: busVehicle, themeColor: serviceThemeColor } = useBusVehicle(
		appStore.user.accessToken, appStore.bus.transportServiceId, appStore.bus.vehicleId, appStore.bus.registrationNumber);

	

	// First stop of a journey, used to centre maps; buses without stops fall back to the other journey.
	const journeyStart = () => appStore.bus.journey.stoppings[0] || appStore.bus.returnJourney.stoppings[0];
	const returnJourneyStart = () => appStore.bus.returnJourney.stoppings[0] || appStore.bus.journey.stoppings[0];
	const mapParams = (stop: any) => ({ id: route.params.id, latitude: stop?.latitude, longitude: stop?.longitude });

	const onJourneyLivePressed = async () => {	
		if (!appStore.bus.journey.stoppings[0]) {
			Alert.alert("No stops yet", "Add stops to the journey before going live.");
			return;
		}
		navigation && navigation.navigate("BusLive", { ...mapParams(appStore.bus.journey.stoppings[0]), journeyType: "Journey", live: true });
	};

	const onReturnJourneyLivePressed = async () => {	
		if (!appStore.bus.returnJourney.stoppings[0]) {
			Alert.alert("No stops yet", "Add stops to the return journey before going live.");
			return;
		}
		navigation && navigation.navigate("BusLive", { ...mapParams(appStore.bus.returnJourney.stoppings[0]), journeyType: "ReturnJourney", live: true });
	};


	
	

	const MenuIcon = (props): IconElement => (
		<MaterialIcons name="more-vert" size={24} color="black" />
	);

	
	const loadBusses = async() => {
		const config: AxiosRequestConfig = {
			headers: {
			  'Accept': 'application/json',
			  'token': appStore.user.accessToken
			} as RawAxiosRequestHeaders,
		  };
		  try {
			console.log("params.id:"+route.params.id);
			console.log(JSON.stringify(route));
			const response: AxiosResponse = await client.get('/buses/'+route.params.id , config);
			console.log(response.status);
			console.log("##### appStore.user.mobileNumber::"+appStore.user.mobileNumber);
			console.log("Bus from id:"+response.data); 
			console.log(JSON.stringify(response.data)); 

			// Clear whatever bus was open before; the stops and passengers below are appended.
			appStore.bus.reset();
			appStore.bus.populate(response.data);
			appStore.bus.setBusDates(response.data.extraDates, response.data.notRunningDates);

			console.log("Populate finished!!");
			console.log(JSON.stringify(toJS(appStore.bus)));
			//console.log("#### Passengers count :"+response.data.passengers.length);
			if(response.data.stoppings != null){
				response.data.stoppings.forEach(element => {
					appStore.bus.addStopping( element.place,Number(element.latitude),Number(element.longitude),element.time)
				});
		    }
			if(response.data.journey != null){
				appStore.bus.setJourneyRunningDays(response.data.journey.runningDays);
				response.data.journey.stoppings.forEach(element => {
					console.log("Adding place:"+element.place); 
					appStore.bus.addJourneyStopping( element.place,
					Number(element.latitude),
					Number(element.longitude),
					element.time,
					)
					});
		    }
			if(response.data.returnJourney != null){
				appStore.bus.setReturnJourneyRunningDays(response.data.returnJourney.runningDays);
				response.data.returnJourney.stoppings.forEach(element => {
					appStore.bus.addReturnJourneyStopping( element.place,
					Number(element.latitude),
					Number(element.longitude),
					element.time,
					)
					});
		    }
			if(response.data.passengers != null){
				response.data.passengers.forEach(element => {
					appStore.bus.addPassenger( element.name,
					element.mobileNumber,
					element.journeyStart,
					Number(element.journeyStartLatitude),
					Number(element.journeyStartLongitude),
					element.journeyEnd,
					Number(element.journeyEndLatitude),
					Number(element.journeyEndLongitude),
					element.returnJourneyStart,
					Number(element.returnJourneyStartLatitude),
					Number(element.returnJourneyStartLongitude),
					element.returnJourneyEnd,
					Number(element.returnJourneyEndLatitude),
					Number(element.returnJourneyEndLongitude),
					element.journeyWeekdays,
					element.returnJourneyWeekdays,
					element.watchers,
					element.status || ""
					)
					});
		    }

			
			




			
			//setBusnew(response.data);  
			//console.log(JSON.stringify(toJS(newBusStore)));
		  } catch(err) {
			console.log(err);
		  }  
		
	};

	const renderItem = (info: ListRenderItemInfo<Passenger>): React.ReactElement => (
		<Card key={"driver_"+info.index} style={styles.item}>
			<View style={{ flexDirection: "row",  justifyContent: 'flex-start', margin: 2}}>
					<View style={{ padding: 5}}>
						<Avatar {...{source:BASE_URL + "/users/"+info.item.mobileNumber+"/profile-photo.jpg"}} key={"profile_photo_"+info.item.mobileNumber} style={{ borderWidth: 2, borderColor: "grey"}}  ImageComponent={CachedImage} size="large"/>
					</View>
					<View style={{ padding: 5}}>
						<Text>{info.item.name}</Text>
						<Text>{info.item.mobileNumber}</Text>
					</View>
				</View>
		</Card>
	);

	const renderOwnerItem = (info: ListRenderItemInfo<Owner>): React.ReactElement => (
		<Card key={"driver_"+info.index} style={styles.item}>
			<View style={{ flexDirection: "row",  justifyContent: 'flex-start', margin: 2}}>
					<View style={{ padding: 5}}>
						<Avatar {...{source:BASE_URL + "/users/"+info.item.mobileNumber+"/profile-photo.jpg"}} key={"profile_photo_"+info.item.mobileNumber} style={{ borderWidth: 2, borderColor: "grey"}}  ImageComponent={CachedImage} size="large"/>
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
		navigation.navigate("BusEdit");
	};

	const onDeletePress = () => {
		refStandardConfirmation.current.open();
		
	};

	const deleteBusCancelled = () => {
		refStandardConfirmation.current.close();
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
			const response: AxiosResponse = await client.delete(`/buses/`+route.params.id, config);
			console.log(response.status);
			console.log(response.data.json); 
			console.log("Submitting..."); 
			appStore.bus.reset();
			navigation && navigation.navigate("BusHome", {reload: true});
		  } catch(err) {
			console.log(err);
			Alert.alert("Could not delete bus", "Please check your connection and try again.");
		  }  
		
	};

	

	useEffect(() => {
		console.log("### effects");
		const fetch = async ()=>{
			console.log("### calling loadbuses");
			await loadBusses();
			setLoading(false);
		}
		fetch();	
	}, []);

	
	

	if (loading) {
		return (
			<View style={styles.loadingBox}>
				<ActivityIndicator size="large" color={PRIMARY} />
				<RNText style={styles.loadingText}>Loading bus…</RNText>
			</View>
		);
	}

	const bus = appStore.bus;
	// Last stop of each journey, read from the store so it is current after editing.
	const lastStop = (stops: any[]) => (stops.length > 1 ? stops[stops.length - 1] : undefined);
	const journeyEnd = lastStop(bus.journey.stoppings);
	const returnJourneyEnd = lastStop(bus.returnJourney.stoppings);
	// Cover: same image as the bus list card, the vehicle's first photo from
	// GET /transportServices/:id/vehicles/:regNumber/photo, else its seat layout photo.
	const photo = [
		busVehiclePhotoUrl(bus.transportServiceId, bus.registrationNumber),
		seatLayoutPhotoUrl(busVehicle?.vehicleSeatLayoutId),
	].find((u) => !!u && !failedPhotos.includes(u)) || "";
	// Tapping the cover opens Galeria with the photos from the vehicle details loaded from the backend
	// (GET /transportServices/:id/vehicles), as in the tour list; the cover alone until they load.
	const vehiclePhotos = (busVehicle?.photos || []).filter((u) => !!u && !failedPhotos.includes(u));
	const photos: string[] = !photo ? [] : vehiclePhotos.length > 0 ? vehiclePhotos : [photo];
	const onPhotoError = (url: string) =>
		setFailedPhotos((prev) => (prev.includes(url) ? prev : [...prev, url]));
	const serviceColor = serviceThemeColor || "#142169";
	const stoppings: any[] = bus.stoppings || [];
	const passengerCount = (bus.passengers || []).length;
	const driverCount = (bus.drivers || []).length;

	// The date is greyed out when neither journey runs on it.
	const journeyRuns = runsOnDate(bus, bus.journey, selectedDate);
	const returnJourneyRuns = runsOnDate(bus, bus.returnJourney, selectedDate);
	const busRunsOnDate = journeyRuns || returnJourneyRuns;
	// Why it runs or doesn't on this date, when that was set on the Schedule page.
	const dateNote = busDateNote(bus, selectedDate);
	const runsText = (!busRunsOnDate ? "Doesn't run"
		: journeyRuns && returnJourneyRuns ? "Runs"
		: journeyRuns ? "Only Journey runs" : "Only Return Journey runs") + " on " + format(selectedDate, "EEE d MMM");

	// Passengers still on the bus: those who left or were turned down have no pick-up or drop-off to show.
	const activePassengers: any[] = (bus.passengers || []).filter((p: any) => !["REJECTED", "UNSUBSCRIBE"].includes(p.status));

	const renderJourney = (
		title: string,
		journey: any,
		endPlace: string,
		endTime: string,
		onLivePress: () => void,
		onStopsPress: () => void,
	) => {
		const start = journey.stoppings[0];
		const stopCount = journey.stoppings.length;
		const days = parseRunningDays(journey.runningDays);
		// Live positions are always sent for today, so other dates can't go live. Today has to be one of
		// the journey's running days, or ticked on the Schedule page.
		const runs = runsOnDate(bus, journey, selectedDate);
		const canGoLive = isToday(selectedDate) && runs;
		return (
			<View style={styles.card}>
				<View style={styles.cardHeader}>
					<View style={styles.cardHeaderIcon}>
						<MaterialIcons name={title === "Journey" ? "east" : "west"} size={18} color={PRIMARY} />
					</View>
					<RNText style={styles.cardTitle}>{title}</RNText>
					<TouchableOpacity
						style={[styles.goLiveButton, !canGoLive && styles.goLiveButtonDisabled]}
						onPress={onLivePress}
						disabled={!canGoLive}
						activeOpacity={0.85}
						accessibilityRole="button"
						accessibilityState={{ disabled: !canGoLive }}
						accessibilityHint={canGoLive ? undefined : runs ? "Only available for today" : "This journey doesn't run on this day. You can turn it on from the schedule."}
						accessibilityLabel={`Go live on ${title}`}>
						<MaterialIcons name="sensors" size={16} color={canGoLive ? "#FFFFFF" : "#9CA3AF"} />
						<RNText style={[styles.goLiveText, !canGoLive && styles.goLiveTextDisabled]}>Go Live</RNText>
					</TouchableOpacity>
				</View>

				{start ? (
					<View style={styles.timeline}>
						<View style={styles.timelineRow}>
							<View style={styles.timelineRail}>
								<View style={[styles.timelineDot, { backgroundColor: "#059669" }]} />
								<View style={styles.timelineLine} />
							</View>
							<View style={styles.timelineBody}>
								<RNText style={[styles.timelineLabel, { color: "#059669" }]}>START</RNText>
								<RNText style={styles.timelinePlace} numberOfLines={2}>{start.place}</RNText>
							</View>
							{!!start.time && (
								<View style={styles.timeChip}>
									<MaterialIcons name="schedule" size={13} color="#0E7490" />
									<RNText style={styles.timeChipText}>{start.time}</RNText>
								</View>
							)}
						</View>
						{stopCount > 2 && (
							<View style={styles.timelineRow}>
								<View style={styles.timelineRail}>
									<View style={styles.timelineLineFull} />
								</View>
								<RNText style={styles.timelineMiddle}>{stopCount - 2} {stopCount - 2 === 1 ? "stop" : "stops"} in between</RNText>
							</View>
						)}
						<View style={styles.timelineRow}>
							<View style={styles.timelineRail}>
								<View style={styles.timelineLineTop} />
								<View style={[styles.timelineDot, { backgroundColor: "#DC2626" }]} />
							</View>
							<View style={styles.timelineBody}>
								<RNText style={[styles.timelineLabel, { color: "#DC2626" }]}>END</RNText>
								<RNText style={styles.timelinePlace} numberOfLines={2}>{endPlace || "—"}</RNText>
							</View>
							{!!endTime && (
								<View style={styles.timeChip}>
									<MaterialIcons name="schedule" size={13} color="#0E7490" />
									<RNText style={styles.timeChipText}>{endTime}</RNText>
								</View>
							)}
						</View>
					</View>
				) : (
					<RNText style={styles.mutedText}>No stops added yet.</RNText>
				)}

				<RNText style={styles.smallLabel}>Running days</RNText>
				<View style={styles.daysRow} accessible accessibilityLabel={`Runs on ${WEEKDAYS.filter((_, i) => days.includes(i + 1)).join(", ") || "no days"}`}>
					{WEEKDAYS.map((day, i) => {
						const active = days.includes(i + 1);
						return (
							<View key={day} style={[styles.dayChip, active && styles.dayChipActive]}>
								<RNText style={[styles.dayChipText, active && styles.dayChipTextActive]}>{day}</RNText>
							</View>
						);
					})}
				</View>

				<TouchableOpacity style={styles.linkRow} onPress={onStopsPress} activeOpacity={0.8} accessibilityRole="button" accessibilityLabel={`${title} stops`}>
					<MaterialIcons name="place" size={18} color={PRIMARY} />
					<RNText style={styles.linkRowText}>Stops</RNText>
					<RNText style={styles.linkRowCount}>{stopCount}</RNText>
					<MaterialIcons name="chevron-right" size={22} color="#9CA3AF" />
				</TouchableOpacity>

				{/* Everyone in the order the bus reaches them, getting on and off */}
				<TouchableOpacity style={styles.linkRow} activeOpacity={0.8}
					onPress={() => navigation.navigate("BusPassengerOrder", { journeyType: title !== "Journey" ? "ReturnJourney" : "Journey" })}
					accessibilityRole="button" accessibilityLabel={`${title} passengers in order, ${activePassengers.length}`}>
					<MaterialIcons name="format-list-numbered" size={18} color={PRIMARY} />
					<RNText style={styles.linkRowText}>Passengers in Order</RNText>
					<RNText style={styles.linkRowCount}>{activePassengers.length}</RNText>
					<MaterialIcons name="chevron-right" size={22} color="#9CA3AF" />
				</TouchableOpacity>

				{/* Where passengers get on and off, on a map */}
				<View style={styles.pointButtons}>
					{(["pickup", "dropoff"] as const).map((kind) => {
						const isReturn = title !== "Journey";
						const field = `${isReturn ? "returnJourney" : "journey"}${kind === "pickup" ? "Start" : "End"}`;
						const count = activePassengers.filter((p: any) => Number(p[`${field}Latitude`]) || Number(p[`${field}Longitude`])).length;
						const color = kind === "pickup" ? "#0E7490" : "#B45309";
						return (
							<TouchableOpacity key={kind} style={[styles.pointButton, { borderColor: color + "55", backgroundColor: color + "10" }]} activeOpacity={0.8}
								onPress={() => navigation.navigate("BusPassengerPoints", { journeyType: isReturn ? "ReturnJourney" : "Journey", kind })}
								accessibilityRole="button" accessibilityLabel={`${title} ${kind === "pickup" ? "pick up" : "drop off"} places, ${count} passengers`}>
								<MaterialIcons name={kind === "pickup" ? "login" : "logout"} size={17} color={color} />
								<RNText style={[styles.pointButtonText, { color }]}>{kind === "pickup" ? "Pick Up" : "Drop Off"}</RNText>
								<RNText style={[styles.pointButtonCount, { color }]}>{count}</RNText>
							</TouchableOpacity>
						);
					})}
				</View>
			</View>
		);
	};

	return (
		<SafeAreaLayout style={styles.screen} insets="bottom">
		<ScrollView style={styles.screen} contentContainerStyle={styles.content}>
			
			{/* Vehicle photo; tap to open the photo viewer */}
			<View style={styles.hero}>
				{photo ? (
					<Galeria urls={photos}>
						<Galeria.Image>
							<ExpoImage contentFit="cover" source={photo} style={styles.heroImage} transition={200} onError={() => onPhotoError(photo)} />
						</Galeria.Image>
					</Galeria>
				) : (
					<View style={[styles.heroImage, styles.heroPlaceholder]}>
						<MaterialIcons name="directions-bus" size={64} color="#A5B4FC" />
					</View>
				)}

				{photos.length > 1 && (
					<View style={styles.photoCountBadge} pointerEvents="none">
						<MaterialIcons name="photo-library" size={13} color="#FFFFFF" />
						<RNText style={styles.photoCountText}>{photos.length}</RNText>
					</View>
				)}

				{!!bus.registrationNumber && (
					<View style={styles.heroBottom} pointerEvents="none">
						<View style={styles.plate}>
							<RNText style={styles.plateText}>{bus.registrationNumber}</RNText>
						</View>
					</View>
				)}
			</View>

			{/* Overview */}
			<View style={styles.card}>
				<View style={styles.chipRow}>
					{!!bus.transportServiceName && (
						<View style={[styles.serviceChip, { backgroundColor: serviceColor + "14", borderColor: serviceColor + "55" }]}>
							<View style={[styles.serviceDot, { backgroundColor: serviceColor }]} />
							<RNText style={[styles.serviceChipText, { color: serviceColor }]} numberOfLines={1}>{bus.transportServiceName}</RNText>
						</View>
					)}
					{!!busVehicle?.vehicleType && (
						<View style={styles.vehicleChip}>
							<MaterialIcons name="airport-shuttle" size={13} color="#0E7490" />
							<RNText style={styles.vehicleChipText}>{busVehicle.vehicleType}</RNText>
						</View>
					)}
					{(busVehicle?.seats || 0) > 0 && (
						<View style={styles.seatsChip}>
							<MaterialIcons name="event-seat" size={13} color="#047857" />
							<RNText style={styles.seatsChipText}>{busVehicle?.seats} seats</RNText>
						</View>
					)}
				</View>

				{stoppings.length > 0 && (
					<View style={styles.routeRow}>
						<MaterialIcons name="route" size={16} color={PRIMARY} style={{ marginTop: 2 }} />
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

				{!!bus.description && <RNText style={styles.description}>{bus.description}</RNText>}
			</View>

			{/* Date, with previous and next day */}
			<View style={[styles.card, styles.dateBar]}>
				<TouchableOpacity style={styles.dateButton} onPress={() => changeDay(-1)} activeOpacity={0.7} hitSlop={6}
					accessibilityRole="button" accessibilityLabel="Previous day">
					<MaterialIcons name="chevron-left" size={26} color={PRIMARY} />
				</TouchableOpacity>
				<View style={styles.dateCenter}>
					{/* The label goes back to today; the date opens that day's schedule. */}
					{isToday(selectedDate) ? (
						<RNText style={styles.dateLabel}>{dayLabel(selectedDate)}</RNText>
					) : (
						<TouchableOpacity onPress={() => setSelectedDate(new Date())} activeOpacity={0.7} hitSlop={8}
							accessibilityRole="button" accessibilityLabel="Go to today">
							<RNText style={styles.dateLabel}>{dayLabel(selectedDate)}</RNText>
						</TouchableOpacity>
					)}
					<TouchableOpacity style={styles.dateOpen} onPress={() => navigation.navigate("BusSchedule", { id: route.params.id, date: format(selectedDate, "yyyy-MM-dd") })}
						activeOpacity={0.7} accessibilityRole="button" accessibilityLabel={`${format(selectedDate, "EEEE, d MMMM yyyy")}. ${runsText}${dateNote ? `. ${dateNote}` : ""}`}
						accessibilityHint="Opens the schedule for this day">
						<RNText style={[styles.dateText, !busRunsOnDate && styles.dateTextDisabled]} numberOfLines={1} adjustsFontSizeToFit>{format(selectedDate, "EEE, d MMMM yyyy")}</RNText>
						<RNText style={[styles.runsText, !busRunsOnDate && styles.notRunningText]}>{runsText}</RNText>
						{dateNote ? <RNText style={styles.dateNote} numberOfLines={2}>{dateNote}</RNText> : null}
					</TouchableOpacity>
				</View>
				<TouchableOpacity style={styles.dateButton} onPress={() => changeDay(1)} activeOpacity={0.7} hitSlop={6}
					accessibilityRole="button" accessibilityLabel="Next day">
					<MaterialIcons name="chevron-right" size={26} color={PRIMARY} />
				</TouchableOpacity>
			</View>

			{renderJourney("Journey", bus.journey, journeyEnd?.place || "", journeyEnd?.time || "", onJourneyLivePressed,
				() => navigation.navigate("BusJourneyStoppings", mapParams(journeyStart())))}

			{renderJourney("Return Journey", bus.returnJourney, returnJourneyEnd?.place || "", returnJourneyEnd?.time || "", onReturnJourneyLivePressed,
				() => navigation.navigate("BusReturnJourneyStoppings", mapParams(returnJourneyStart())))}

			{/* People */}
			<View style={styles.card}>
				<TouchableOpacity
					style={styles.peopleRow}
					onPress={() => navigation.navigate("BusPassengers", { ...mapParams(journeyStart()), readOnly: true })}
					activeOpacity={0.8}
					accessibilityRole="button"
					accessibilityLabel={`Passengers, ${passengerCount}`}>
					<View style={[styles.peopleIcon, { backgroundColor: "#EEF2FF" }]}>
						<MaterialIcons name="groups" size={20} color={PRIMARY} />
					</View>
					<View style={{ flex: 1 }}>
						<RNText style={styles.peopleTitle}>Passengers</RNText>
						<RNText style={styles.peopleSubtitle}>{passengerCount === 0 ? "None yet" : `${passengerCount} registered`}</RNText>
					</View>
					<MaterialIcons name="chevron-right" size={22} color="#9CA3AF" />
				</TouchableOpacity>
				<View style={styles.peopleDivider} />
				<TouchableOpacity
					style={styles.peopleRow}
					onPress={() => navigation.navigate("BusDriversList", { ...mapParams(journeyStart()), readOnly: true })}
					activeOpacity={0.8}
					accessibilityRole="button"
					accessibilityLabel={`Drivers, ${driverCount}`}>
					<View style={[styles.peopleIcon, { backgroundColor: "#FEF3C7" }]}>
						<MaterialIcons name="badge" size={20} color="#B45309" />
					</View>
					<View style={{ flex: 1 }}>
						<RNText style={styles.peopleTitle}>Drivers</RNText>
						<RNText style={styles.peopleSubtitle}>{driverCount === 0 ? "None yet" : `${driverCount} assigned`}</RNText>
					</View>
					<MaterialIcons name="chevron-right" size={22} color="#9CA3AF" />
				</TouchableOpacity>
			</View>

			{/* Actions sheet, opened from the ⋮ menu */}
			<RBSheet draggable dragOnContent key="busActions" ref={refStandard} height={230}
				customStyles={{ container: styles.sheet }}>
				<View style={styles.sheetBody}>
					<RNText style={styles.sheetTitle}>Actions</RNText>
					<TouchableOpacity onPress={onEditPress} style={styles.sheetRow} activeOpacity={0.8} accessibilityRole="button">
						<View style={[styles.sheetIcon, { backgroundColor: "#EEF2FF" }]}>
							<MaterialIcons name="edit" size={18} color={PRIMARY} />
						</View>
						<RNText style={styles.sheetRowText}>Edit bus</RNText>
						<MaterialIcons name="chevron-right" size={22} color="#9CA3AF" />
					</TouchableOpacity>
					<TouchableOpacity onPress={onDeletePress} style={styles.sheetRow} activeOpacity={0.8} accessibilityRole="button">
						<View style={[styles.sheetIcon, { backgroundColor: "#FEF2F2" }]}>
							<MaterialIcons name="delete-outline" size={18} color="#DC2626" />
						</View>
						<RNText style={[styles.sheetRowText, { color: "#DC2626" }]}>Delete bus</RNText>
						<MaterialIcons name="chevron-right" size={22} color="#9CA3AF" />
					</TouchableOpacity>
				</View>

				<RBSheet draggable dragOnContent key="busDeleteConfirmation" ref={refStandardConfirmation} height={260}
					customStyles={{ container: styles.sheet }}>
					<View style={styles.sheetBody}>
						<View style={styles.confirmIcon}>
							<MaterialIcons name="warning-amber" size={28} color="#DC2626" />
						</View>
						<RNText style={styles.confirmTitle}>Delete this bus?</RNText>
						<RNText style={styles.confirmText}>{bus.title || "This bus"} will be removed permanently. This can't be undone.</RNText>
						<View style={styles.confirmActions}>
							<TouchableOpacity style={styles.confirmCancel} onPress={deleteBusCancelled} activeOpacity={0.8} accessibilityRole="button">
								<RNText style={styles.confirmCancelText}>Cancel</RNText>
							</TouchableOpacity>
							<TouchableOpacity style={styles.confirmDelete} onPress={deleteBusPress} activeOpacity={0.85} accessibilityRole="button">
								<MaterialIcons name="delete-outline" size={18} color="#FFFFFF" />
								<RNText style={styles.confirmDeleteText}>Delete</RNText>
							</TouchableOpacity>
						</View>
					</View>
				</RBSheet>
			</RBSheet>

		</ScrollView>
		</SafeAreaLayout>
	);
}));

const PRIMARY = "#4F46E5";

// Running days are stored as "2,3,4,5,6" with 1 = Sunday.
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const parseRunningDays = (value?: string): number[] =>
	(value || "").split(",").map(d => parseInt(d, 10)).filter(d => d >= 1 && d <= 7);

// Small line above the date; other days offer the way back to today.
const dayLabel = (date: Date): string =>
	isToday(date) ? "Today" : isTomorrow(date) ? "Tomorrow · Tap for today" : isYesterday(date) ? "Yesterday · Tap for today" : "Tap for today";

const styles = StyleSheet.create({
	screen: {
		flex: 1,
		backgroundColor: "#F5F7FF",
	},
	content: {
		padding: 14,
		paddingBottom: 32,
	},
	loadingBox: {
		flex: 1,
		alignItems: "center",
		justifyContent: "center",
		paddingVertical: 40,
		backgroundColor: "#F5F7FF",
	},
	loadingText: {
		marginTop: 10,
		color: "#6B7280",
		fontSize: 14,
	},

	// Hero
	hero: {
		height: 240,
		borderRadius: 22,
		overflow: "hidden",
		backgroundColor: "#E0E7FF",
		marginBottom: 12,
	},
	heroImage: {
		width: "100%",
		height: 240,
	},
	heroPlaceholder: {
		alignItems: "center",
		justifyContent: "center",
	},
	photoCountBadge: {
		position: "absolute",
		top: 12,
		right: 12,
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
		bottom: 22,
		flexDirection: "row",
		justifyContent: "flex-end",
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

	// Cards
	card: {
		backgroundColor: "#FFFFFF",
		borderRadius: 18,
		padding: 16,
		marginBottom: 12,
		shadowColor: "#312E81",
		shadowOffset: { width: 0, height: 4 },
		shadowOpacity: 0.08,
		shadowRadius: 10,
		elevation: 3,
	},
	cardHeader: {
		flexDirection: "row",
		alignItems: "center",
		marginBottom: 14,
	},
	cardHeaderIcon: {
		width: 32,
		height: 32,
		borderRadius: 10,
		backgroundColor: "#EEF2FF",
		alignItems: "center",
		justifyContent: "center",
		marginRight: 10,
	},
	cardTitle: {
		flex: 1,
		fontSize: 17,
		fontWeight: "800",
		color: "#1E1B4B",
	},
	chipRow: {
		flexDirection: "row",
		flexWrap: "wrap",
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
	seatsChip: {
		flexDirection: "row",
		alignItems: "center",
		backgroundColor: "#ECFDF5",
		borderColor: "#A7F3D0",
		borderWidth: 1,
		borderRadius: 12,
		paddingVertical: 4,
		paddingHorizontal: 10,
		marginRight: 6,
		marginBottom: 6,
	},
	seatsChipText: {
		marginLeft: 4,
		fontSize: 12,
		fontWeight: "700",
		color: "#047857",
	},
	routeRow: {
		flexDirection: "row",
		alignItems: "flex-start",
		marginTop: 8,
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
		marginTop: 10,
		fontSize: 14,
		lineHeight: 20,
		color: "#4B5563",
	},
	mutedText: {
		color: "#9CA3AF",
		fontSize: 14,
		marginBottom: 12,
	},
	smallLabel: {
		fontSize: 11,
		fontWeight: "700",
		color: "#9CA3AF",
		textTransform: "uppercase",
		letterSpacing: 0.5,
		marginTop: 4,
		marginBottom: 8,
	},

	// Date bar
	dateBar: {
		flexDirection: "row",
		alignItems: "center",
		padding: 10,
	},
	dateButton: {
		width: 42,
		height: 42,
		borderRadius: 12,
		backgroundColor: "#EEF2FF",
		alignItems: "center",
		justifyContent: "center",
	},
	dateCenter: {
		flex: 1,
		alignItems: "center",
		paddingHorizontal: 8,
	},
	dateOpen: {
		alignSelf: "stretch",
		alignItems: "center",
	},
	dateLabel: {
		fontSize: 12,
		fontWeight: "700",
		color: PRIMARY,
		marginBottom: 2,
	},
	dateText: {
		fontSize: 16,
		fontWeight: "700",
		color: "#1E1B4B",
	},
	dateTextDisabled: {
		color: "#9CA3AF",
	},
	dateNote: { marginTop: 2, fontSize: 12, fontStyle: "italic", color: "#6B7280", textAlign: "center" },
	runsText: {
		fontSize: 12,
		fontWeight: "600",
		color: "#047857",
		marginTop: 2,
		textAlign: "center",
	},
	notRunningText: {
		color: "#B45309",
	},

	// Live
	goLiveButton: {
		flexDirection: "row",
		alignItems: "center",
		backgroundColor: "#059669",
		paddingVertical: 7,
		paddingHorizontal: 12,
		borderRadius: 16,
	},
	goLiveButtonDisabled: {
		backgroundColor: "#E5E7EB",
	},
	goLiveTextDisabled: {
		color: "#9CA3AF",
	},
	goLiveText: {
		color: "#FFFFFF",
		fontSize: 13,
		fontWeight: "800",
		marginLeft: 5,
	},
	// Timeline
	timeline: {
		marginBottom: 10,
	},
	timelineRow: {
		flexDirection: "row",
		alignItems: "center",
		minHeight: 44,
	},
	timelineRail: {
		width: 20,
		alignSelf: "stretch",
		alignItems: "center",
		justifyContent: "center",
		marginRight: 10,
	},
	timelineDot: {
		width: 12,
		height: 12,
		borderRadius: 6,
		borderWidth: 2,
		borderColor: "#FFFFFF",
	},
	timelineLine: {
		position: "absolute",
		top: "50%",
		bottom: 0,
		width: 2,
		backgroundColor: "#E0E7FF",
	},
	timelineLineTop: {
		position: "absolute",
		top: 0,
		bottom: "50%",
		width: 2,
		backgroundColor: "#E0E7FF",
	},
	timelineLineFull: {
		position: "absolute",
		top: 0,
		bottom: 0,
		width: 2,
		backgroundColor: "#E0E7FF",
	},
	timelineBody: {
		flex: 1,
		paddingVertical: 4,
	},
	timelineLabel: {
		fontSize: 10,
		fontWeight: "800",
		letterSpacing: 0.6,
	},
	timelinePlace: {
		fontSize: 15,
		fontWeight: "700",
		color: "#111827",
		marginTop: 1,
	},
	timelineMiddle: {
		fontSize: 12,
		color: "#9CA3AF",
		fontStyle: "italic",
	},
	timeChip: {
		flexDirection: "row",
		alignItems: "center",
		backgroundColor: "#CFFAFE",
		borderColor: "#67E8F9",
		borderWidth: 1,
		borderRadius: 14,
		paddingVertical: 4,
		paddingHorizontal: 8,
		marginLeft: 8,
	},
	timeChipText: {
		marginLeft: 4,
		fontSize: 12,
		fontWeight: "700",
		color: "#0E7490",
	},

	// Running days
	daysRow: {
		flexDirection: "row",
		justifyContent: "space-between",
	},
	dayChip: {
		flex: 1,
		alignItems: "center",
		paddingVertical: 7,
		marginHorizontal: 2,
		borderRadius: 10,
		backgroundColor: "#F3F4F6",
	},
	dayChipActive: {
		backgroundColor: PRIMARY,
	},
	dayChipText: {
		fontSize: 12,
		fontWeight: "700",
		color: "#9CA3AF",
	},
	dayChipTextActive: {
		color: "#FFFFFF",
	},
	pointButtons: {
		flexDirection: "row",
		gap: 10,
		marginTop: 12,
	},
	pointButton: {
		flex: 1,
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "center",
		gap: 6,
		height: 42,
		borderRadius: 12,
		borderWidth: 1,
	},
	pointButtonText: {
		fontSize: 14,
		fontWeight: "800",
	},
	pointButtonCount: {
		fontSize: 12,
		fontWeight: "800",
		opacity: 0.8,
	},
	linkRow: {
		flexDirection: "row",
		alignItems: "center",
		marginTop: 14,
		paddingTop: 12,
		borderTopWidth: 1,
		borderTopColor: "#EEF2FF",
	},
	linkRowText: {
		flex: 1,
		marginLeft: 8,
		fontSize: 15,
		fontWeight: "700",
		color: "#1F2937",
	},
	linkRowCount: {
		fontSize: 13,
		fontWeight: "700",
		color: PRIMARY,
		backgroundColor: "#EEF2FF",
		borderRadius: 10,
		paddingHorizontal: 8,
		paddingVertical: 2,
		overflow: "hidden",
		marginRight: 4,
	},

	// People
	peopleRow: {
		flexDirection: "row",
		alignItems: "center",
		paddingVertical: 4,
	},
	peopleIcon: {
		width: 40,
		height: 40,
		borderRadius: 12,
		alignItems: "center",
		justifyContent: "center",
		marginRight: 12,
	},
	peopleTitle: {
		fontSize: 15,
		fontWeight: "700",
		color: "#1F2937",
	},
	peopleSubtitle: {
		fontSize: 13,
		color: "#6B7280",
		marginTop: 1,
	},
	peopleDivider: {
		height: 1,
		backgroundColor: "#EEF2FF",
		marginVertical: 10,
		marginLeft: 52,
	},

	// Sheets
	sheet: {
		borderTopLeftRadius: 20,
		borderTopRightRadius: 20,
	},
	sheetBody: {
		paddingHorizontal: 18,
		paddingTop: 4,
	},
	sheetTitle: {
		fontSize: 17,
		fontWeight: "800",
		color: "#1E1B4B",
		textAlign: "center",
		marginBottom: 10,
	},
	sheetRow: {
		flexDirection: "row",
		alignItems: "center",
		paddingVertical: 12,
		paddingHorizontal: 12,
		borderRadius: 14,
		borderWidth: 1,
		borderColor: "#EEF0F5",
		marginBottom: 10,
	},
	sheetIcon: {
		width: 34,
		height: 34,
		borderRadius: 10,
		alignItems: "center",
		justifyContent: "center",
		marginRight: 12,
	},
	sheetRowText: {
		flex: 1,
		fontSize: 15,
		fontWeight: "700",
		color: "#1F2937",
	},
	confirmIcon: {
		alignSelf: "center",
		width: 52,
		height: 52,
		borderRadius: 26,
		backgroundColor: "#FEF2F2",
		alignItems: "center",
		justifyContent: "center",
		marginBottom: 10,
	},
	confirmTitle: {
		fontSize: 18,
		fontWeight: "800",
		color: "#111827",
		textAlign: "center",
	},
	confirmText: {
		fontSize: 14,
		color: "#6B7280",
		textAlign: "center",
		marginTop: 6,
	},
	confirmActions: {
		flexDirection: "row",
		marginTop: 20,
	},
	confirmCancel: {
		flex: 1,
		minHeight: 48,
		borderRadius: 14,
		borderWidth: 1,
		borderColor: "#E5E7EB",
		alignItems: "center",
		justifyContent: "center",
		marginRight: 10,
	},
	confirmCancelText: {
		fontSize: 15,
		fontWeight: "700",
		color: "#374151",
	},
	confirmDelete: {
		flex: 1,
		minHeight: 48,
		borderRadius: 14,
		backgroundColor: "#DC2626",
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "center",
	},
	confirmDeleteText: {
		fontSize: 15,
		fontWeight: "700",
		color: "#FFFFFF",
		marginLeft: 6,
	},
});
