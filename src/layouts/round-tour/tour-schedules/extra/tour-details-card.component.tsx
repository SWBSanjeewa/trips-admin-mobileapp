import { Layout, Button, Card, Avatar, Text ,List, IconElement,TopNavigation} from "@ui-kitten/components";
import React,{useState,useEffect,useRef,forwardRef,useImperativeHandle} from "react";
import { View, ScrollView, TouchableOpacity, Text as RNText, StyleSheet, ActivityIndicator, Alert,ListRenderItemInfo, Dimensions, Animated, Easing} from "react-native";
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


import { Galeria } from '@nandorojo/galeria'


import { SafeAreaLayout } from "../../../../components/safe-area-layout.component";
import { BackButton } from "../../../../components/back-button.component";

const client = axios.create({
	baseURL: BASE_URL
});

import { toJS } from "mobx";

import {
	MaterialIcons as MDIcon,
} from '@expo/vector-icons';

import BottomSheet, { BottomSheetBackdrop, BottomSheetScrollView } from '@gorhom/bottom-sheet';

import {routeTypes, getRouteColor, vehcileTypes, getVehicleColor}  from "../../../../app/routes-common";
import { getComfortClassStyle, formatAmount, getPerSeatText, getSeatsText, getScheduleStatus, scheduleStatusNow, schedulesFor, countBookedSeats } from "../../../../app/schedule-format";

import EvilIcons from '@expo/vector-icons/EvilIcons';

import { useFocusEffect } from '@react-navigation/native';
import { BASE_URL } from '../../../../config';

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

// Shows text normally when it fits; scrolls it horizontally in a loop when it is too long.
const MarqueeText = ({ text, maxWidth, style }: { text: string; maxWidth: number; style?: any }) => {
	const [textWidth, setTextWidth] = useState(0);
	const translateX = useRef(new Animated.Value(0)).current;
	const overflow = textWidth > maxWidth;

	useEffect(() => {
		translateX.stopAnimation();
		translateX.setValue(0);
		if (!overflow) return;

		const gap = 40;
		const distance = textWidth + gap;
		const loop = Animated.loop(
			Animated.sequence([
				Animated.delay(1200),
				Animated.timing(translateX, {
					toValue: -distance,
					duration: distance * 25,
					easing: Easing.linear,
					useNativeDriver: true,
				}),
				Animated.timing(translateX, { toValue: 0, duration: 0, useNativeDriver: true }),
			])
		);
		loop.start();
		return () => loop.stop();
	}, [overflow, textWidth, text]);

	return (
		<View style={{ maxWidth, overflow: "hidden" }}>
			{/* Hidden copy used only to measure the full, unwrapped text width */}
			<View style={{ position: "absolute", width: 5000, opacity: 0 }} pointerEvents="none">
				<RNText
					style={[style, { alignSelf: "flex-start" }]}
					numberOfLines={1}
					onLayout={e => setTextWidth(e.nativeEvent.layout.width)}
				>
					{text}
				</RNText>
			</View>
			{overflow ? (
				<Animated.View style={{ flexDirection: "row", width: textWidth * 2 + 40, transform: [{ translateX }] }}>
					<RNText style={[style, { width: textWidth }]} numberOfLines={1}>{text}</RNText>
					<View style={{ width: 40 }} />
					<RNText style={[style, { width: textWidth }]} numberOfLines={1}>{text}</RNText>
				</Animated.View>
			) : (
				<RNText style={style} numberOfLines={1}>{text}</RNText>
			)}
		</View>
	);
};

//const BusDetailsCard = forwardRef(({ navigation }, bottomSheetRef) => {
//	React.forwardRef(({ name }, ref) => {
export const TourDetailsCard = React.forwardRef(({navigation},refStandard) => {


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
		navigation && navigation.navigate("BusLive", { id: appStore.bus.objectId ,latitude: appStore.bus.journey.stoppings[0].latitude,  longitude: appStore.bus.journey.stoppings[0].longitude, live: true});
	};

	const onReturnJourneyLivePressed = async () => {	
		navigation && navigation.navigate("BusLive", { id: appStore.bus.objectId ,latitude: appStore.bus.returnJourney.stoppings[0].latitude,  longitude: appStore.bus.returnJourney.stoppings[0].longitude, live: true});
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

			// Tour Details has already filled this in; the places and photos below are appended.
			appStore.tour.reset();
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
			
			
			response.data.forEach((element) => appStore.tourSchedules.addTourSchedule(element.id,element.tourId,element.vehicleSeatLayoutId,element.remarks,element.noOfDays,element.startDate,element.startTime,element.tags,element.price,element.minimumSeats,element.maximumSeats,element.comfortClass,element.status,countBookedSeats(element.bookings),element.bookingStartTime,element.bookingConfirmStartTime,element.tourConfirmEndTime,element));
			console.log(">>>"+appStore.tourSchedules.tourSchedules.length);
			console.log(JSON.stringify(toJS(appStore.tourSchedules)));
		  } catch(err) {
			console.log(err);
		  }  
		
	};

	const renderItem = (info: ListRenderItemInfo<TourSchedule>): React.ReactElement => {
		const item: any = info.item;
		const isAC = item.tags?.includes("AC");
		const otherTags: string[] = (item.tags || []).filter((t: string) => t !== "AC");
		const totalPrice = Number(item.price) || 0;
		const minSeats = Number(item.minimumSeats) || 0;
		const maxSeats = Number(item.maximumSeats) || 0;
		const showFooter = totalPrice > 0 || maxSeats > 0;
		const classStyle = item.comfortClass ? getComfortClassStyle(item.comfortClass) : null;
		const status = getScheduleStatus(scheduleStatusNow(item));
		const perSeatText = getPerSeatText(totalPrice, minSeats, maxSeats);
		const seatsText = getSeatsText(minSeats, maxSeats);
		const bookedSeats = Number(item.bookedSeats) || 0;
		const showBooked = maxSeats > 0 || bookedSeats > 0;
		const minimumReached = minSeats > 0 && bookedSeats >= minSeats;
		const isFull = maxSeats > 0 && bookedSeats >= maxSeats;
		const seatsToMinimum = Math.max(minSeats - bookedSeats, 0);
		const bookedFraction = maxSeats > 0 ? Math.min(bookedSeats / maxSeats, 1) : 0;
		const bookedNote = isFull ? "Full"
			: minimumReached ? "Minimum reached"
			: seatsToMinimum > 0 ? `${seatsToMinimum} to minimum`
			: "";
		return (
			<TouchableOpacity
				key={"schedule_"+info.index}
				style={styles.scheduleCard}
				activeOpacity={0.85}
				onPress={() => navigation.navigate("TourScheduleView", { id: item.id })}
				accessibilityRole="button"
				accessibilityLabel={`Schedule on ${item.startDate} at ${item.startTime}`}>
				<View style={styles.scheduleAccent} />
				<View style={{ flex: 1 }}>
				<View style={styles.scheduleBody}>
					<View style={styles.scheduleInfo}>
						<View style={[styles.statusPill, { backgroundColor: status.bg, borderColor: status.border }]}>
							<MaterialIcons name={status.icon} size={13} color={status.fg} />
							<RNText style={[styles.statusPillText, { color: status.fg }]}>{status.label}</RNText>
						</View>
						<View style={styles.startDateChip}>
							<MaterialIcons name="event" size={18} color="#FFFFFF" />
							<RNText style={styles.startDateText}>{item.startDate}</RNText>
						</View>
						<View style={styles.scheduleRow}>
							<View style={styles.startTimeChip}>
								<MaterialIcons name="schedule" size={16} color="#0E7490" />
								<RNText style={styles.startTimeText}>{item.startTime}</RNText>
							</View>
							{!!item.noOfDays && (
								<View style={styles.daysChip}>
									<MaterialIcons name="wb-sunny" size={14} color="#B45309" />
									<RNText style={styles.daysText}>{item.noOfDays} {Number(item.noOfDays) === 1 ? "day" : "days"}</RNText>
								</View>
							)}
						</View>
						<View style={styles.tagRow}>
							{isAC && (
								<View style={styles.acBadge}>
									<MaterialIcons name="ac-unit" size={14} color="#FFFFFF" />
									<RNText style={styles.acBadgeText}>AC</RNText>
								</View>
							)}
							{otherTags.map(tag => (
								<View key={tag} style={styles.tagChip}>
									<RNText style={styles.tagText}>{tag}</RNText>
								</View>
							))}
						</View>
						{!!item.remarks && (
							<RNText style={styles.remarksText} numberOfLines={2}>{item.remarks}</RNText>
						)}
					</View>
					<View style={styles.vehicleColumn}>
						<View style={[styles.seatLayoutFrame, !!classStyle && styles.seatLayoutFrameWithClass]}>
							<Image
								contentFit="contain"
								source={BASE_URL + "/vehicleSeatLayouts/"+item.vehicleSeatLayoutId+"/photos"}
								style={styles.seatLayoutImage}
							/>
						</View>
						{!!classStyle && (
							<View style={[styles.classCaption, { backgroundColor: classStyle.bg, borderColor: classStyle.border }]}>
								<MaterialIcons name={classStyle.icon} size={12} color={classStyle.fg} />
								<RNText style={[styles.classCaptionText, { color: classStyle.fg }]} numberOfLines={1}>
									{item.comfortClass}
								</RNText>
							</View>
						)}
					</View>
				</View>
				{showFooter && (
					<View style={styles.scheduleFooter}>
						<View style={styles.footerItem}>
							<RNText style={styles.footerLabel}>Total</RNText>
							<RNText style={styles.footerValue} numberOfLines={1}>
								{totalPrice > 0 ? `LKR ${formatAmount(totalPrice)}` : "—"}
							</RNText>
						</View>
						<View style={styles.footerDivider} />
						<View style={[styles.footerItem, { flex: 1.4 }]}>
							<RNText style={styles.footerLabel}>Per seat</RNText>
							<RNText style={[styles.footerValue, { color: "#047857" }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
								{perSeatText}
							</RNText>
						</View>
						<View style={styles.footerDivider} />
						<View style={styles.footerItem}>
							<RNText style={styles.footerLabel}>Seats</RNText>
							<View style={{ flexDirection: "row", alignItems: "center" }}>
								<MaterialIcons name="event-seat" size={14} color="#4F46E5" />
								<RNText style={[styles.footerValue, { marginLeft: 3 }]} numberOfLines={1}>{seatsText}</RNText>
							</View>
						</View>
					</View>
				)}
				{showBooked && (
					<View
						style={styles.bookedStrip}
						accessible
						accessibilityLabel={`${bookedSeats}${maxSeats > 0 ? ` of ${maxSeats}` : ""} seats booked${bookedNote ? `, ${bookedNote}` : ""}`}>
						<MaterialIcons name="people" size={15} color={minimumReached ? "#047857" : "#4F46E5"} />
						<RNText style={styles.bookedStripCount}>
							{bookedSeats}{maxSeats > 0 ? ` / ${maxSeats}` : ""} booked
						</RNText>
						{maxSeats > 0 && (
							<View style={styles.bookedStripTrack}>
								<View style={[
									styles.bookedStripFill,
									{ width: `${bookedFraction * 100}%` },
									minimumReached && { backgroundColor: "#047857" },
								]} />
							</View>
						)}
						{!!bookedNote && (
							<RNText style={[styles.bookedStripNote, minimumReached && { color: "#047857" }]} numberOfLines={1}>
								{bookedNote}
							</RNText>
						)}
					</View>
				)}
				</View>
			</TouchableOpacity>
		);
	};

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
		navigation.navigate("TourEdit");
	};

	const onDeletePress = () => {
		refStandardConfirmation.current.open();
		
	};

	const deleteBusCancelled = () => {
		refStandardConfirmation.current.close();
	};

	const onScheduleAddPress = () => {
		// Start from a clean form (an abandoned edit may have left values behind).
		appStore.tourSchedule.reset();
		appStore.tourSchedule.setNoOfDays(appStore.tour.noOfDays);
		navigation.navigate("TourScheduleAdd", {id: ""})
		
	};

	const renderBackAction = (): React.ReactElement => (
			<BackButton onPress={navigation.goBack} />
		);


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

	// Bumped after each reload so the list re-renders with the refreshed store data.
	const [scheduleVersion, setScheduleVersion] = useState(0);
	const hasFocusedOnce = useRef(false);

	// Reload schedules when coming back to this screen (e.g. after adding one).
	// The first focus is skipped because the effect above already loads them.
	useFocusEffect(
		React.useCallback(() => {
			if (!hasFocusedOnce.current) {
				hasFocusedOnce.current = true;
				return;
			}
			let active = true;
			loadTourUpcomingSchedules().then(() => {
				if (active) setScheduleVersion(v => v + 1);
			});
			return () => { active = false; };
		}, [])
	);

	// Tab 0 is Upcoming, tab 1 is Done; the schedule's dates decide which one it is in.
	const renderTabContent = () => {
		const done = selectedIndex === 1;
		return (
			<Layout style={{ flex: 1, padding: 2 , margin: 2}}>
				{!done && appStore.user.isAdmin && (
					<TouchableOpacity
						style={styles.addScheduleButton}
						onPress={onScheduleAddPress}
						activeOpacity={0.85}
						accessibilityRole="button"
						accessibilityLabel="Add Schedule"
					>
						<View style={styles.addScheduleIconWrap}>
							<MaterialIcons name="add" size={18} color="#4F46E5" />
						</View>
						<RNText style={styles.addScheduleText}>Add Schedule</RNText>
					</TouchableOpacity>
				)}
				<List
					key={done ? "done" : "upcoming"}
					style={styles.scheduleList}
					contentContainerStyle={styles.listContent}
					data={schedulesFor(appStore.tourSchedules.tourSchedules.slice() as any[], done)}
					extraData={scheduleVersion}
					renderItem={renderItem}
					ListEmptyComponent={
						<View style={styles.emptyList}>
							<MaterialIcons name={done ? "task-alt" : "event-busy"} size={32} color="#9CA3AF" />
							<RNText style={styles.emptyListText}>{done ? "No finished schedules yet" : "No upcoming schedules"}</RNText>
						</View>
					}
				/>
			</Layout>
		);
	};

	if (loading) {
		return <ActivityIndicator />;
	}

	return (
		<SafeAreaLayout style={{ flex: 1}} insets="top">
			<TopNavigation title={() => (
							<MarqueeText
								text={appStore.tour.title || "Schedules"}
								maxWidth={SCREEN_WIDTH - 90}
								style={{ fontWeight: "500", fontSize: 18 }}
							/>)} accessoryLeft={renderBackAction} />
						
							
		<ScrollView style={{ flex: 1}}>
			
		<View style={styles.item}>
					
			  <Layout style={{ flex: 1, padding: 5, margin: 5}}>
      {/* THE NAVIGATION: Scrollable TabBar */}
      <View style={styles.segmentContainer}>
        {[
          { label: "Upcoming", icon: "event" },
          { label: "Done", icon: "task-alt" },
        ].map((tab, index) => {
          const selected = selectedIndex === index;
          return (
            <TouchableOpacity
              key={tab.label}
              style={[styles.segmentTab, selected && styles.segmentTabSelected]}
              onPress={() => setSelectedIndex(index)}
              activeOpacity={0.8}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
            >
              <MaterialIcons name={tab.icon as any} size={18} color={selected ? "#FFFFFF" : "#6B7280"} />
              <RNText style={[styles.segmentText, selected && styles.segmentTextSelected]}>
                {tab.label}
              </RNText>
            </TouchableOpacity>
          );
        })}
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
	scheduleList: {
		backgroundColor: "transparent",
	},
	emptyList: {
		alignItems: "center",
		paddingVertical: 36,
	},
	emptyListText: {
		marginTop: 8,
		fontSize: 14,
		color: "#6B7280",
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
	segmentContainer: {
		flexDirection: "row",
		backgroundColor: "#EEF2FF",
		borderRadius: 14,
		padding: 4,
		marginHorizontal: 4,
		marginBottom: 4,
	},
	segmentTab: {
		flex: 1,
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "center",
		paddingVertical: 10,
		borderRadius: 10,
	},
	segmentTabSelected: {
		backgroundColor: "#4F46E5",
		shadowColor: "#4F46E5",
		shadowOffset: { width: 0, height: 3 },
		shadowOpacity: 0.3,
		shadowRadius: 5,
		elevation: 4,
	},
	segmentText: {
		marginLeft: 6,
		fontSize: 15,
		fontWeight: "600",
		color: "#6B7280",
	},
	segmentTextSelected: {
		color: "#FFFFFF",
		fontWeight: "700",
	},
	addScheduleButton: {
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "center",
		backgroundColor: "#4F46E5",
		paddingVertical: 12,
		paddingHorizontal: 20,
		borderRadius: 12,
		marginHorizontal: 4,
		marginVertical: 8,
		shadowColor: "#4F46E5",
		shadowOffset: { width: 0, height: 4 },
		shadowOpacity: 0.25,
		shadowRadius: 6,
		elevation: 5,
	},
	addScheduleIconWrap: {
		width: 24,
		height: 24,
		borderRadius: 12,
		backgroundColor: "#FFFFFF",
		alignItems: "center",
		justifyContent: "center",
		marginRight: 10,
	},
	addScheduleText: {
		color: "#FFFFFF",
		fontSize: 16,
		fontWeight: "700",
		letterSpacing: 0.5,
	},
	scheduleCard: {
		flexDirection: "row",
		backgroundColor: "#FFFFFF",
		borderRadius: 16,
		marginHorizontal: 4,
		marginVertical: 8,
		overflow: "hidden",
		borderWidth: 1,
		borderColor: "#E0E7FF",
		shadowColor: "#1E1B4B",
		shadowOffset: { width: 0, height: 4 },
		shadowOpacity: 0.08,
		shadowRadius: 10,
		elevation: 3,
	},
	statusPill: {
		flexDirection: "row",
		alignItems: "center",
		alignSelf: "flex-start",
		maxWidth: "100%",
		borderWidth: 1,
		borderRadius: 12,
		paddingHorizontal: 8,
		paddingVertical: 3,
		marginBottom: 8,
	},
	statusPillText: {
		flexShrink: 1,
		fontSize: 12,
		fontWeight: "800",
		marginLeft: 4,
	},
	vehicleColumn: {
		width: 100,
		alignItems: "stretch",
	},
	seatLayoutFrameWithClass: {
		borderBottomLeftRadius: 0,
		borderBottomRightRadius: 0,
	},
	classCaption: {
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "center",
		borderWidth: 1,
		borderTopWidth: 0,
		borderBottomLeftRadius: 12,
		borderBottomRightRadius: 12,
		paddingVertical: 4,
		paddingHorizontal: 4,
	},
	classCaptionText: {
		fontSize: 11,
		fontWeight: "800",
		marginLeft: 3,
		letterSpacing: 0.2,
	},
	bookedStrip: {
		flexDirection: "row",
		alignItems: "center",
		borderTopWidth: 1,
		borderTopColor: "#EEF0F5",
		paddingVertical: 8,
		paddingHorizontal: 12,
	},
	bookedStripCount: {
		fontSize: 13,
		fontWeight: "800",
		color: "#111827",
		marginLeft: 6,
	},
	bookedStripTrack: {
		flex: 1,
		height: 6,
		borderRadius: 3,
		backgroundColor: "#EEF2FF",
		marginHorizontal: 10,
		overflow: "hidden",
	},
	bookedStripFill: {
		height: 6,
		borderRadius: 3,
		backgroundColor: "#4F46E5",
	},
	bookedStripNote: {
		marginLeft: "auto",
		fontSize: 11,
		fontWeight: "700",
		color: "#B45309",
	},
	scheduleFooter: {
		flexDirection: "row",
		alignItems: "center",
		borderTopWidth: 1,
		borderTopColor: "#EEF0F5",
		backgroundColor: "#FAFBFF",
		paddingVertical: 10,
		paddingHorizontal: 10,
	},
	footerItem: {
		flex: 1,
		alignItems: "center",
		paddingHorizontal: 4,
	},
	footerDivider: {
		width: 1,
		alignSelf: "stretch",
		backgroundColor: "#E5E7EB",
	},
	footerLabel: {
		fontSize: 10,
		fontWeight: "700",
		color: "#9CA3AF",
		textTransform: "uppercase",
		letterSpacing: 0.5,
		marginBottom: 2,
	},
	footerValue: {
		fontSize: 13,
		fontWeight: "800",
		color: "#111827",
	},
	scheduleAccent: {
		width: 6,
		backgroundColor: "#4F46E5",
	},
	scheduleBody: {
		flex: 1,
		flexDirection: "row",
		alignItems: "center",
		padding: 14,
	},
	scheduleInfo: {
		flex: 1,
		alignItems: "flex-start",
		paddingRight: 10,
	},
	daysChip: {
		flexDirection: "row",
		alignItems: "center",
		backgroundColor: "#FEF3C7",
		borderWidth: 1,
		borderColor: "#FCD34D",
		paddingVertical: 6,
		paddingHorizontal: 10,
		borderRadius: 20,
	},
	daysText: {
		color: "#B45309",
		fontSize: 13,
		fontWeight: "600",
		marginLeft: 4,
	},
	tagRow: {
		flexDirection: "row",
		flexWrap: "wrap",
		alignItems: "center",
	},
	acBadge: {
		flexDirection: "row",
		alignItems: "center",
		backgroundColor: "#0EA5E9",
		paddingVertical: 4,
		paddingHorizontal: 10,
		borderRadius: 12,
		marginRight: 6,
		marginBottom: 4,
	},
	acBadgeText: {
		color: "#FFFFFF",
		fontSize: 12,
		fontWeight: "800",
		marginLeft: 4,
		letterSpacing: 0.5,
	},
	tagChip: {
		backgroundColor: "#F3F4F6",
		paddingVertical: 4,
		paddingHorizontal: 10,
		borderRadius: 12,
		marginRight: 6,
		marginBottom: 4,
	},
	tagText: {
		color: "#374151",
		fontSize: 12,
		fontWeight: "600",
	},
	remarksText: {
		color: "#6B7280",
		fontSize: 13,
		marginTop: 4,
	},
	seatLayoutFrame: {
		width: 100,
		height: 100,
		borderRadius: 12,
		backgroundColor: "#F5F7FF",
		borderWidth: 1,
		borderColor: "#E0E7FF",
		alignItems: "center",
		justifyContent: "center",
		overflow: "hidden",
	},
	seatLayoutImage: {
		width: 92,
		height: 92,
	},
	scheduleRow: {
		flexDirection: "row",
		alignItems: "center",
		marginVertical: 8,
	},
	startDateChip: {
		flexDirection: "row",
		alignItems: "center",
		backgroundColor: "#4F46E5",
		paddingVertical: 8,
		paddingHorizontal: 14,
		borderRadius: 20,
		marginRight: 10,
		shadowColor: "#4F46E5",
		shadowOffset: { width: 0, height: 3 },
		shadowOpacity: 0.3,
		shadowRadius: 4,
		elevation: 4,
	},
	startDateText: {
		color: "#FFFFFF",
		fontSize: 16,
		fontWeight: "700",
		marginLeft: 6,
		letterSpacing: 0.3,
	},
	startTimeChip: {
		flexDirection: "row",
		alignItems: "center",
		backgroundColor: "#CFFAFE",
		borderWidth: 1,
		borderColor: "#67E8F9",
		paddingVertical: 6,
		paddingHorizontal: 12,
		borderRadius: 20,
	},
	startTimeText: {
		color: "#0E7490",
		fontSize: 14,
		fontWeight: "600",
		marginLeft: 5,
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