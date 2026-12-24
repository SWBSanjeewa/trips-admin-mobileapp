import { Select, IndexPath, SelectItem, Button, Card, Avatar, Text ,Divider, IconElement,Input} from "@ui-kitten/components";
import React,{useState,useEffect,useRef,forwardRef,useImperativeHandle} from "react";
import { View, ScrollView, TouchableOpacity, Text as RNText, StyleSheet, ActivityIndicator, Pressable,ListRenderItemInfo, Alert} from "react-native";
import { getComfortClassStyle } from "../../../../app/schedule-format";
import { useRoute } from "@react-navigation/native";
import AppStore from "../../../../store/AppStore";
import { useStore } from "mobx-store-provider";
import { observer, inject} from "mobx-react";
import RBSheet from 'react-native-raw-bottom-sheet';

import {routeBusTypes, operatorTypes, transportAuthorityTypes,getRouteBusThemePhotoUrl, getSelectedDaysFromNumbers}  from "../../../../app/routes-common";

import axios, { AxiosResponse, AxiosRequestConfig, RawAxiosRequestHeaders } from 'axios';

import { useSafeAreaInsets } from "react-native-safe-area-context";

import { SafeAreaLayout } from "./../../../../components/safe-area-layout.component";

import MaterialIcons from '@expo/vector-icons/MaterialIcons';


const client = axios.create({
	baseURL: BASE_URL
});

import { toJS } from "mobx";

import {
	MaterialIcons as MDIcon,
} from '@expo/vector-icons';


import { Image } from 'expo-image';

import { Accordion } from '@animatereactnative/accordion';

import Entypo from '@expo/vector-icons/Entypo';
import { BASE_URL } from '../../../../config';



const BusDetailsCard = React.forwardRef(({navigation},refStandard) => {

	const [journeyWeekdays, setJourneyWeekdays] = React.useState([2,3,4,5,6])

	const [returnJourneyWeekdays, setReturnJourneyWeekdays] = React.useState([2,3,4,5,6])
	
	const appStore = useStore(AppStore);

	const route = useRoute();

	const refAutoComplete = useRef(null);


	const insetsConfig = useSafeAreaInsets();
		
	const refStandardConfirmation = useRef();

	const [loading, setLoading] = useState(true);

	
	const [selectedIndexTransportAuthorityType, setSelectedIndexTransportAuthorityType] = React.useState<IndexPath | IndexPath[]>(new IndexPath(0));
	const transportAuthorityType = transportAuthorityTypes[selectedIndexTransportAuthorityType.row];

	const [selectedOperatorIndex, setSelectedOperatorIndex] = React.useState<IndexPath | IndexPath[]>(new IndexPath(0));
	const operatorType = operatorTypes[selectedOperatorIndex.row];

	const [selectedIndexBusType, setSelectedIndexBusType] = React.useState<IndexPath | IndexPath[]>(new IndexPath(0));
	const routeType = routeBusTypes[selectedIndexBusType.row];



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
			console.log("%%%"+'/routebuses/'+route.params.id);
			const response: AxiosResponse = await client.get('/routebuses/'+route.params.id , config);
			console.log(response.status);
			console.log("##### appStore.user.mobileNumber::"+appStore.user.mobileNumber);
			console.log("Bus from id:"+response.data); 
			console.log(JSON.stringify(response.data)); 

			appStore.routeBus.populate(response.data);

			console.log("Populate finished!!");
			
			//console.log("#### Passengers count :"+response.data.passengers.length);
			if(response.data.stoppingPlaces != null){
				response.data.stoppingPlaces.forEach(element => {
					appStore.routeBus.addStoppingPlace( element.place,Number(element.latitude),Number(element.longitude))
				});
		    }

			if(response.data.journey.stoppings != null){
				response.data.journey.stoppings.forEach(element => {
					//appStore.routeBus.addStoppingPlace( element.place,element.latitude,element.longitude)
					appStore.routeBus.journey.addStopping(element.place, Number(element.latitude),Number(element.longitude),element.duration);
				});
		    }

			console.log("journey.schedules?.length::"+response.data.journey.schedules?.length);

			if(response.data.journey.schedules != null){
				response.data.journey.schedules.forEach((schedule,schedule_index) => {
					appStore.routeBus.journey.addSchedule(schedule.fromDate, schedule.toDate);
					schedule.timetables.forEach((timetable,timetable_index) => {
						appStore.routeBus.journey.schedules[schedule_index].addTimetable(timetable.type, timetable.runningDays);
						timetable.turns.forEach(turn => {
							appStore.routeBus.journey.schedules[schedule_index].timetables[timetable_index].addTurn(turn.onboardStartTime,turn.startTime,turn.runningNo,turn.stoppings,turn.registrationNo,turn.licenseNo,turn.eitherBuses);
							console.log("Turn"+schedule.fromDate+" "+schedule.toDate);
						});
						timetable?.dates?.forEach((sdate,date_index) => {
							appStore.routeBus.journey.schedules[schedule_index].timetables[timetable_index].addDate(date_index,sdate);
							//console.log("Turn"+schedule.fromDate+" "+schedule.toDate);
						});
					});
				});
		    }


			if(response.data.returnJourney.stoppings != null){
				response.data.returnJourney.stoppings.forEach(element => {
					//appStore.routeBus.addStoppingPlace( element.place,element.latitude,element.longitude)
					appStore.routeBus.returnJourney.addStopping(element.place, Number(element.latitude),Number(element.longitude),element.duration);
				});
		    }

			if(response.data.rotationBuses != null){
				response.data.rotationBuses.forEach(element => {
					appStore.routeBus.addRotationBus(element.regNo, element.licenseNo, element.startEnd);
				});
		    }

			if(response.data.rotationPlans != null){
				response.data.rotationPlans.forEach((rotationPlan, rotationPlan_index) => {
					appStore.routeBus.addRotationPlan(rotationPlan.fromDate, rotationPlan.toDate);
					rotationPlan.busAssigns.forEach((busAssign,busAssign_index) => {
						appStore.routeBus.rotationPlans[rotationPlan_index].addBusAssgin(busAssign.regNo, busAssign.runningNo);
					})	
				});
		    }

			if(response.data.returnJourney.schedules != null){
				response.data.returnJourney.schedules.forEach((schedule,schedule_index) => {
					appStore.routeBus.returnJourney.addSchedule(schedule.fromDate, schedule.toDate);
						schedule.timetables.forEach((timetable,timetable_index) => {
							appStore.routeBus.returnJourney.schedules[schedule_index].addTimetable(timetable.type, timetable.runningDays);
							timetable.turns.forEach(turn => {
								appStore.routeBus.returnJourney.schedules[schedule_index].timetables[timetable_index].addTurn(turn.onboardStartTime,turn.startTime,turn.runningNo,turn.stoppings,turn.registrationNo,turn.licenseNo,turn.eitherBuses);
								console.log("Turn"+schedule.fromDate+" "+schedule.toDate);
							});
							timetable?.dates?.forEach((sdate,date_index) => {
								appStore.routeBus.returnJourney.schedules[schedule_index].timetables[timetable_index].addDate(date_index,sdate);
								//console.log("Turn"+schedule.fromDate+" "+schedule.toDate);
							});
					});
				});
		    }
			
			console.log(JSON.stringify(toJS(appStore.routeBus)));

			
			
			//setBusnew(response.data);  
			console.log(">>> >>>");
			console.log(JSON.stringify(toJS(appStore.routeBus)));
		  } catch(err) {
			console.log(err);
		  }  
		
	};

	
	const onEditPress = () => {
		refStandard.current.close();
		navigation.navigate("RouteBusEdit");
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
			const response: AxiosResponse = await client.delete(`/routebuses/`+route.params.id, config);
			console.log(response.status);
			console.log(response.data.json); 
			console.log("Submitting..."); 
			appStore.bus.reset();
			navigation && navigation.navigate("RouteBusList", {reload: true});
		  } catch(err) {
			console.log(err);
			Alert.alert("Could not delete route", "Please check your connection and try again.");
		  } 
		  refStandardConfirmation.current.close();
		  refStandard.current.close();
		 
		
	};

	const getOpenStatus = (index) => {
		if(index==0){
			return true;
		}
		return false;
	};
	

	useEffect(() => {
	
		if(route.params?.reload){
			const fetch = async ()=>{
				console.log("### calling loadbuses");
				await loadBusses();
				setLoading(false);
			}
			fetch();
		}else{
			setLoading(false);
		}	
	}, []);

	const getTimetableTypeText = (timetable) => {
		if(timetable.type =="Selected Days"){
			return getSelectedDaysFromNumbers(timetable.runningDays);
		}
		return timetable.type;
	};


	const [themePhotoFailed, setThemePhotoFailed] = useState(false);

	if (loading) {
		return (
			<View style={styles.loadingBox}>
				<ActivityIndicator size="large" color={PRIMARY} />
				<RNText style={styles.loadingText}>Loading route…</RNText>
			</View>
		);
	}

	const bus: any = appStore.routeBus;
	const places: any[] = bus.stoppingPlaces || [];
	const firstPlace = places[0]?.place || "";
	const lastPlace = places[places.length - 1]?.place || "";
	const service = bus.typeOfService ? getComfortClassStyle(bus.typeOfService) : null;
	const serviceInfo = routeBusTypes.find(t => t.name === bus.typeOfService);
	const operatorColor = operatorTypes.find(o => o.name === bus.operator)?.themeColor || "#4B5563";
	const authorityInfo = transportAuthorityTypes.find(a => a.name === bus.transportAuthority);
	const themePhoto = getRouteBusThemePhotoUrl(bus.operator, bus.typeOfService);
	const themeUrl = themePhoto ? BASE_URL + "/route_buses/" + themePhoto : "";
	const rotationBusCount = (bus.rotationBuses || []).length;

	// Departures across every schedule and timetable of a journey.
	const journeySummary = (journey: any) => {
		const schedules = journey?.schedules || [];
		let departures = 0;
		schedules.forEach((schedule: any) =>
			(schedule.timetables || []).forEach((timetable: any) => { departures += (timetable.turns || []).length; }));
		return { schedules: schedules.length, departures, stops: (journey?.stoppings || []).length };
	};

	const openStops = (journey: any, journeyType: string) => {
		const start = journey?.stoppings?.[0];
		navigation.navigate("RouteBusJourneyStoppings", {
			id: bus.objectId,
			journeyType,
			...(start ? { latitude: start.latitude, longitude: start.longitude } : {}),
		});
	};

	const renderJourney = (
		from: string,
		to: string,
		journey: any,
		icon: string,
		onTimetablesPress: () => void,
		onStopsPress: () => void,
	) => {
		const summary = journeySummary(journey);
		return (
			<View style={styles.card}>
				<View style={styles.journeyHeader}>
					<View style={styles.journeyIcon}>
						<MaterialIcons name={icon as any} size={18} color={PRIMARY} />
					</View>
					<View style={{ flex: 1 }}>
						<RNText style={styles.journeyLabel}>{icon === "east" ? "Journey" : "Return journey"}</RNText>
						<View style={styles.journeyEnds}>
							<RNText style={styles.journeyPlace} numberOfLines={1}>{from || "—"}</RNText>
							<MaterialIcons name="arrow-forward" size={16} color="#A5B4FC" style={{ marginHorizontal: 6 }} />
							<RNText style={styles.journeyPlace} numberOfLines={1}>{to || "—"}</RNText>
						</View>
					</View>
				</View>

				<View style={styles.journeyStats}>
					<View style={styles.journeyStat}>
						<RNText style={styles.journeyStatValue}>{summary.departures}</RNText>
						<RNText style={styles.journeyStatLabel}>{summary.departures === 1 ? "Departure" : "Departures"}</RNText>
					</View>
					<View style={styles.journeyStatDivider} />
					<View style={styles.journeyStat}>
						<RNText style={styles.journeyStatValue}>{summary.schedules}</RNText>
						<RNText style={styles.journeyStatLabel}>{summary.schedules === 1 ? "Schedule" : "Schedules"}</RNText>
					</View>
					<View style={styles.journeyStatDivider} />
					<View style={styles.journeyStat}>
						<RNText style={styles.journeyStatValue}>{summary.stops}</RNText>
						<RNText style={styles.journeyStatLabel}>{summary.stops === 1 ? "Stop" : "Stops"}</RNText>
					</View>
				</View>

				<TouchableOpacity style={styles.linkRow} onPress={onTimetablesPress} activeOpacity={0.8} accessibilityRole="button" accessibilityLabel={`Timetables, ${from} to ${to}`}>
					<View style={[styles.linkIcon, { backgroundColor: "#ECFEFF" }]}>
						<MaterialIcons name="schedule" size={18} color="#0E7490" />
					</View>
					<RNText style={styles.linkText}>Timetables</RNText>
					<MaterialIcons name="chevron-right" size={22} color="#9CA3AF" />
				</TouchableOpacity>
				<TouchableOpacity style={styles.linkRow} onPress={onStopsPress} activeOpacity={0.8} accessibilityRole="button" accessibilityLabel={`Stops, ${from} to ${to}`}>
					<View style={[styles.linkIcon, { backgroundColor: "#ECFDF5" }]}>
						<MaterialIcons name="place" size={18} color="#047857" />
					</View>
					<RNText style={styles.linkText}>Stops</RNText>
					<MaterialIcons name="chevron-right" size={22} color="#9CA3AF" />
				</TouchableOpacity>
			</View>
		);
	};

	return (
		<ScrollView style={styles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps='handled'>

			{/* Route header */}
			<View style={styles.heroCard}>
				<View style={styles.heroTop}>
					<View style={styles.routeNoBadge}>
						<RNText style={styles.routeNoCaption}>ROUTE</RNText>
						<RNText style={styles.routeNoText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>{bus.routeNo || "—"}</RNText>
					</View>
					<View style={{ flex: 1 }}>
						<RNText style={styles.heroTitle} numberOfLines={3}>{bus.title || "Untitled route"}</RNText>
						{!!authorityInfo?.details && (
							<RNText style={styles.heroSubtitle} numberOfLines={1}>{authorityInfo.details}</RNText>
						)}
					</View>
				</View>

				<View style={styles.heroBottom}>
					<View style={styles.themeFrame}>
						{themeUrl && !themePhotoFailed ? (
							<Image contentFit="contain" source={themeUrl} style={styles.themeImage} transition={200} onError={() => setThemePhotoFailed(true)} />
						) : (
							<MaterialIcons name="directions-bus" size={40} color="#A5B4FC" />
						)}
					</View>
					<View style={styles.chipColumn}>
						{!!service && (
							<View style={[styles.chip, { backgroundColor: service.bg, borderColor: service.border }]}>
								<MaterialIcons name={service.icon} size={13} color={service.fg} />
								<RNText style={[styles.chipText, { color: service.fg }]}>{bus.typeOfService}</RNText>
								{serviceInfo?.ac && (
									<View style={styles.acBadge}>
										<MaterialIcons name="ac-unit" size={10} color="#0369A1" />
										<RNText style={styles.acBadgeText}>AC</RNText>
									</View>
								)}
							</View>
						)}
						{!!bus.operator && (
							<View style={[styles.chip, { backgroundColor: operatorColor + "12", borderColor: operatorColor + "40" }]}>
								<View style={[styles.chipDot, { backgroundColor: operatorColor }]} />
								<RNText style={[styles.chipText, { color: operatorColor }]}>{bus.operator}</RNText>
							</View>
						)}
						{!!bus.transportAuthority && (
							<View style={[styles.chip, styles.authorityChip]}>
								<MaterialIcons name="account-balance" size={12} color="#4B5563" />
								<RNText style={[styles.chipText, { color: "#4B5563" }]}>{bus.transportAuthority}</RNText>
							</View>
						)}
						{!!serviceInfo?.details && (
							<RNText style={styles.serviceDetails} numberOfLines={2}>{serviceInfo.details.replace(/\s*\/\s*/g, " / ")}</RNText>
						)}
					</View>
				</View>

				{/* Stops along the route */}
				{places.length > 0 && (
					<View style={styles.heroStops}>
						<View style={styles.heroStopsHeader}>
							<RNText style={styles.sectionTitle}>Route stops</RNText>
							<RNText style={styles.heroStopsCount}>{places.length}</RNText>
						</View>
						{places.map((stopping, i) => {
							const isEnd = i === 0 || i === places.length - 1;
							return (
								<View key={"stop_" + i} style={styles.stopRow}>
									<View style={styles.stopRail}>
										{i > 0 && <View style={styles.stopLineTop} />}
										{i < places.length - 1 && <View style={styles.stopLineBottom} />}
										<View style={[
											styles.stopDot,
											isEnd && styles.stopDotEnd,
											i === 0 && { backgroundColor: "#059669", borderColor: "#059669" },
											i === places.length - 1 && i > 0 && { backgroundColor: "#DC2626", borderColor: "#DC2626" },
										]} />
									</View>
									<RNText style={[styles.stopText, isEnd && styles.stopTextEnd]} numberOfLines={1}>{stopping.place}</RNText>
								</View>
							);
						})}
					</View>
				)}
			</View>

			{/* Key figures */}
			<View style={styles.statsCard}>
				<View style={styles.stat}>
					<MaterialIcons name="straighten" size={18} color={PRIMARY} />
					<RNText style={styles.statValue}>{bus.distance ? `${bus.distance} km` : "—"}</RNText>
					<RNText style={styles.statLabel}>Distance</RNText>
				</View>
				<View style={styles.statDivider} />
				<View style={styles.stat}>
					<MaterialIcons name="timer" size={18} color="#0E7490" />
					<RNText style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{bus.runningTime || "—"}</RNText>
					<RNText style={styles.statLabel}>Running time</RNText>
				</View>
				<View style={styles.statDivider} />
				<View style={styles.stat}>
					<MaterialIcons name="directions-bus" size={18} color="#B45309" />
					<RNText style={styles.statValue}>{rotationBusCount}</RNText>
					<RNText style={styles.statLabel}>{rotationBusCount === 1 ? "Bus" : "Buses"}</RNText>
				</View>
			</View>

			{renderJourney(firstPlace, lastPlace, bus.journey, "east",
				() => navigation.navigate("RouteBusJourneyTimetablesList", { id: bus.id, journeyType: "RouteBusJourney" }),
				() => openStops(bus.journey, "RouteBusJourney"))}

			{renderJourney(lastPlace, firstPlace, bus.returnJourney, "west",
				() => navigation.navigate("RouteBusJourneyTimetablesList", { id: bus.id, journeyType: "RouteBusReturnJourney" }),
				() => openStops(bus.returnJourney, "RouteBusReturnJourney"))}

			{/* Actions sheet, opened from the ⋮ menu */}
			<RBSheet draggable dragOnContent key="busActions" ref={refStandard} height={230} customStyles={{ container: styles.sheet }}>
				<View style={styles.sheetBody}>
					<RNText style={styles.sheetTitle}>Actions</RNText>
					<TouchableOpacity onPress={onEditPress} style={styles.sheetRow} activeOpacity={0.8} accessibilityRole="button">
						<View style={[styles.sheetIcon, { backgroundColor: "#EEF2FF" }]}>
							<MaterialIcons name="edit" size={18} color={PRIMARY} />
						</View>
						<RNText style={styles.sheetRowText}>Edit route</RNText>
						<MaterialIcons name="chevron-right" size={22} color="#9CA3AF" />
					</TouchableOpacity>
					<TouchableOpacity onPress={onDeletePress} style={styles.sheetRow} activeOpacity={0.8} accessibilityRole="button">
						<View style={[styles.sheetIcon, { backgroundColor: "#FEF2F2" }]}>
							<MaterialIcons name="delete-outline" size={18} color="#DC2626" />
						</View>
						<RNText style={[styles.sheetRowText, { color: "#DC2626" }]}>Delete route</RNText>
						<MaterialIcons name="chevron-right" size={22} color="#9CA3AF" />
					</TouchableOpacity>
				</View>

				<RBSheet draggable dragOnContent key="busDeleteConfirmation" ref={refStandardConfirmation} height={270} customStyles={{ container: styles.sheet }}>
					<View style={styles.sheetBody}>
						<View style={styles.confirmIcon}>
							<MaterialIcons name="warning-amber" size={28} color="#DC2626" />
						</View>
						<RNText style={styles.confirmTitle}>Delete route {bus.routeNo}?</RNText>
						<RNText style={styles.confirmText}>{bus.title || "This route"}, with its timetables and stops, will be removed permanently. This can't be undone.</RNText>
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
	);
});

const PRIMARY = "#4F46E5";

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

	// Header card
	heroCard: {
		backgroundColor: "#FFFFFF",
		borderRadius: 22,
		padding: 16,
		marginBottom: 12,
		shadowColor: "#312E81",
		shadowOffset: { width: 0, height: 8 },
		shadowOpacity: 0.1,
		shadowRadius: 16,
		elevation: 5,
	},
	heroTop: {
		flexDirection: "row",
		alignItems: "center",
	},
	routeNoBadge: {
		minWidth: 72,
		maxWidth: 120,
		paddingHorizontal: 10,
		paddingVertical: 8,
		borderRadius: 14,
		backgroundColor: "#1E1B4B",
		alignItems: "center",
		marginRight: 14,
	},
	routeNoCaption: {
		color: "#A5B4FC",
		fontSize: 9,
		fontWeight: "800",
		letterSpacing: 1.2,
	},
	routeNoText: {
		color: "#FDE047",
		fontSize: 24,
		fontWeight: "900",
		letterSpacing: 0.5,
	},
	heroTitle: {
		fontSize: 20,
		fontWeight: "800",
		color: "#111827",
	},
	heroSubtitle: {
		marginTop: 3,
		fontSize: 12,
		color: "#6B7280",
	},
	heroBottom: {
		flexDirection: "row",
		alignItems: "center",
		marginTop: 16,
		paddingTop: 16,
		borderTopWidth: 1,
		borderTopColor: "#EEF2FF",
	},
	themeFrame: {
		width: 104,
		height: 104,
		borderRadius: 16,
		backgroundColor: "#F5F7FF",
		borderWidth: 1,
		borderColor: "#E0E7FF",
		alignItems: "center",
		justifyContent: "center",
		overflow: "hidden",
		marginRight: 14,
	},
	themeImage: {
		width: 96,
		height: 96,
	},
	chipColumn: {
		flex: 1,
		alignItems: "flex-start",
	},
	chip: {
		flexDirection: "row",
		alignItems: "center",
		borderWidth: 1,
		borderRadius: 12,
		paddingVertical: 4,
		paddingHorizontal: 10,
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
	serviceDetails: {
		fontSize: 12,
		color: "#6B7280",
		marginTop: 2,
	},

	// Key figures
	statsCard: {
		flexDirection: "row",
		backgroundColor: "#FFFFFF",
		borderRadius: 18,
		paddingVertical: 14,
		marginBottom: 12,
		shadowColor: "#312E81",
		shadowOffset: { width: 0, height: 4 },
		shadowOpacity: 0.08,
		shadowRadius: 10,
		elevation: 3,
	},
	stat: {
		flex: 1,
		alignItems: "center",
		paddingHorizontal: 6,
	},
	statValue: {
		marginTop: 4,
		fontSize: 16,
		fontWeight: "800",
		color: "#111827",
	},
	statLabel: {
		marginTop: 1,
		fontSize: 11,
		fontWeight: "700",
		color: "#9CA3AF",
		textTransform: "uppercase",
		letterSpacing: 0.4,
	},
	statDivider: {
		width: 1,
		backgroundColor: "#EEF2FF",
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
	heroStops: {
		marginTop: 16,
		paddingTop: 14,
		borderTopWidth: 1,
		borderTopColor: "#EEF2FF",
	},
	heroStopsHeader: {
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "space-between",
	},
	heroStopsCount: {
		fontSize: 12,
		fontWeight: "800",
		color: PRIMARY,
		backgroundColor: "#EEF2FF",
		borderRadius: 10,
		paddingHorizontal: 8,
		paddingVertical: 2,
		overflow: "hidden",
		marginBottom: 8,
	},
	sectionTitle: {
		fontSize: 13,
		fontWeight: "800",
		color: "#6B7280",
		textTransform: "uppercase",
		letterSpacing: 0.6,
		marginBottom: 8,
	},

	// Stops list
	stopRow: {
		flexDirection: "row",
		alignItems: "center",
		minHeight: 32,
	},
	stopRail: {
		width: 18,
		alignSelf: "stretch",
		alignItems: "center",
		justifyContent: "center",
		marginRight: 10,
	},
	stopLineTop: {
		position: "absolute",
		top: 0,
		bottom: "50%",
		width: 2,
		backgroundColor: "#E0E7FF",
	},
	stopLineBottom: {
		position: "absolute",
		top: "50%",
		bottom: 0,
		width: 2,
		backgroundColor: "#E0E7FF",
	},
	stopDot: {
		width: 8,
		height: 8,
		borderRadius: 4,
		backgroundColor: "#FFFFFF",
		borderWidth: 2,
		borderColor: "#A5B4FC",
	},
	stopDotEnd: {
		width: 12,
		height: 12,
		borderRadius: 6,
	},
	stopText: {
		flex: 1,
		fontSize: 14,
		color: "#4B5563",
	},
	stopTextEnd: {
		fontSize: 15,
		fontWeight: "700",
		color: "#111827",
	},

	// Journeys
	journeyHeader: {
		flexDirection: "row",
		alignItems: "center",
	},
	journeyIcon: {
		width: 36,
		height: 36,
		borderRadius: 12,
		backgroundColor: "#EEF2FF",
		alignItems: "center",
		justifyContent: "center",
		marginRight: 12,
	},
	journeyLabel: {
		fontSize: 11,
		fontWeight: "800",
		color: "#9CA3AF",
		textTransform: "uppercase",
		letterSpacing: 0.6,
	},
	journeyEnds: {
		flexDirection: "row",
		alignItems: "center",
		marginTop: 2,
	},
	journeyPlace: {
		flexShrink: 1,
		fontSize: 16,
		fontWeight: "800",
		color: "#1E1B4B",
	},
	journeyStats: {
		flexDirection: "row",
		backgroundColor: "#F8FAFF",
		borderRadius: 14,
		paddingVertical: 10,
		marginTop: 14,
		marginBottom: 6,
	},
	journeyStat: {
		flex: 1,
		alignItems: "center",
	},
	journeyStatValue: {
		fontSize: 18,
		fontWeight: "800",
		color: "#111827",
	},
	journeyStatLabel: {
		fontSize: 11,
		fontWeight: "700",
		color: "#9CA3AF",
		marginTop: 1,
	},
	journeyStatDivider: {
		width: 1,
		backgroundColor: "#E5E7EB",
	},
	linkRow: {
		flexDirection: "row",
		alignItems: "center",
		paddingVertical: 10,
		borderTopWidth: 1,
		borderTopColor: "#F3F4F6",
	},
	linkIcon: {
		width: 34,
		height: 34,
		borderRadius: 10,
		alignItems: "center",
		justifyContent: "center",
		marginRight: 12,
	},
	linkText: {
		flex: 1,
		fontSize: 15,
		fontWeight: "700",
		color: "#1F2937",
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

export default observer(BusDetailsCard);