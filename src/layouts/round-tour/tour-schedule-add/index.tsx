import { Button, Card, Text, Select, IndexPath, SelectItem, Input } from "@ui-kitten/components";
import React,{useEffect, useState, useRef} from "react";
import { StyleSheet, View, Pressable, TextInput,ScrollView, ActivityIndicator, TouchableOpacity} from "react-native";
import { useFocusEffect, useRoute } from '@react-navigation/native';
import AppStore from "../../../store/AppStore";
import { observer, inject} from "mobx-react";
import { useStore } from "mobx-store-provider";
import { toJS } from "mobx";
import {
	MaterialIcons as MDIcon,
	Entypo as Entypo,
} from '@expo/vector-icons';
import FontAwesome5 from '@expo/vector-icons/FontAwesome5';

import DateTimePickerModal from "react-native-modal-datetime-picker";

import axios, { AxiosResponse, AxiosRequestConfig, RawAxiosRequestHeaders } from 'axios';

import {routeTypes, routeBusTypes, vehcileTypes, getVehicleColor, tourTags}  from "../../../app/routes-common";


import { VehicleLayoutSuggestions}  from "./extra/vehicle-layout-auto-suggestions";
import { format } from "date-fns/format";


const TourScheduleAdd = ({ navigation }): React.ReactElement => {

	const refAutoComplete = useRef(null);

	const GOOGLE_GEO_API_KEY="AIzaSyDmFlx79dIq9lzTupQGttpE8m8eQ5ZS5yA"

	const appStore = useStore(AppStore);

	const [loading, setLoading] = useState(true);

	const [startDate, setStartDate] = useState();
	const [scheduleDate, setScheduleDate] = React.useState<string>("");

	const route = useRoute();

	const client = axios.create({
		baseURL: 'https://routes.lk:7007'
	});

	const [remarksFocus, setRemarksFocus] = React.useState<boolean>(false);
	const remarksCustomStyle = remarksFocus ? styles.inputContainerFocus : styles.inputContainer;


	
	const [descriptionFocus, setDescriptionFocus] = React.useState<boolean>(false);
	const descriptionCustomStyle = descriptionFocus ? styles.inputContainerFocus : styles.inputContainer;

	const [noOfSeatsFocus, setNoOfSeatsFocus] = React.useState<boolean>(false);
	
	const [isDatePickerVisible, setDatePickerVisibility] = useState(false);

	const [selectedIndex, setSelectedIndex] = React.useState<IndexPath | IndexPath[]>(new IndexPath(0));
	const vehcileType = vehcileTypes[selectedIndex.row];

	
	const [selectedIndexBusType, setSelectedIndexBusType] = React.useState<IndexPath | IndexPath[]>(new IndexPath(0));
	const routeType = routeBusTypes[selectedIndexBusType.row];


	const [selectedStopping, setSelectedStopping] = React.useState<string>("");

	const days = Array.from({ length: 10 }, (_, i) => ({
		key: (i + 1).toString(),
		value: `${i + 1}`
	}));

	const [selectedDaysIndex, setSelectedDaysIndex] = React.useState<IndexPath | IndexPath[]>(new IndexPath(0));
	const selectedDays = days[selectedDaysIndex.row];

	const [remarks, setRemarks] = React.useState<string>("");



	const vehicleSeatLayoutDropdownControllerRef = useRef(null);
	
	const [selectedTagsIndex, setSelectedTagsIndex] = useState<IndexPath[]>([]);
	
	const tagsDisplayValue = selectedTagsIndex
	.map((index) => tourTags[index.row].value)
	.join(', ');

	const hideDatePicker = () => {
		setDatePickerVisibility(false);
	};

	const onRemarksChange = (value): void => {
		appStore.tour.setTitle(value);
	};

	const [defaultDate, setDefaultDate] = React.useState<Date>(new Date());

	const [isStartTimePickerVisible, setStartTimePickerVisibility] = useState(false);


	
	

	const onNoOfDaysSelect = (index): void => {
		console.log("Slected index:"+index);
		setSelectedDaysIndex(index);
		
		appStore.tourSchedule.setNoOfDays(days[index-1].value);
	};

	const loadTransportServices = async() => {
			console.log("Load transport services...");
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
				if(response.data !=null && response.data.length > 0 ) {
					setTransportServices(response.data);  
					console.log("Name::"+response.data[0].name);
					console.log("Id::"+response.data[0]._id);
					appStore.bus.setTransportServiceId(response.data[0]._id);
					appStore.bus.setTransportServiceName(response.data[0].name);
					appStore.bus.setTransportServiceThemeColor(response.data[0].themeColor);
				}else{
					setTransportServiceErrorMessage("Please create Transport Service first.");
				}
			  } catch(err) {
				console.log(err);
				setLoading(false);
			  }  
			
		};

	

	const onVehicleTypeSelect = (index): void => {
		console.log("Slected index:"+index);
		setSelectedIndex(index);
		
		appStore.tour.setVehicleType(vehcileTypes[index-1].name);
	};


	/*
	useFocusEffect(
		React.useCallback(() => {
		
			if(route.params?.reload){
				loadTransportServices();
				setLoading(false);
			}
			
		  return () => {
			
		  };
		}, [route.params?.reload])
	);
		*/
	
	
	const onTransportServiceCreatePress = () => {
		appStore.transportService.addOwner(appStore.user.name, appStore.user.mobileNumber);
		navigation && navigation.navigate("TransportServiceAdd");
	}

	const isValidValues = (): any => {
		
		var inputValid =true;

		if(appStore.tour.photos && appStore.tour.photos.length == 0){
			setPhotosErrorMessage("At least one photo should be there");
			inputValid =false;	
		}

		return inputValid;
		
	};

	

	

	const onCreatePress1 = async() => {
		appStore.tourSchedule.setTourId(appStore.tour.id);
		console.log(JSON.stringify(toJS(appStore.tour)));	
		console.log(JSON.stringify(toJS(appStore.tourSchedule)));	
	}

	const onCreatePress = async() => {
		appStore.tourSchedule.setTourId(appStore.tour.id);
		console.log(JSON.stringify(toJS(appStore.tourSchedule)));	


		const config: AxiosRequestConfig = {
			headers: {
			  'Accept': 'application/json',
			  'token': appStore.user.accessToken
			} as RawAxiosRequestHeaders,
		  };
		  try {
			  
			  if(isValidValues()){
				const response: AxiosResponse = await client.post(`/tourSchedules/create`, appStore.tourSchedule , config);
				console.log(response.status);
				console.log(response.data.json); 
				appStore.bus.reset();
				navigation && navigation.navigate("TourSchedules", {reload: true});
			  }
			  
		  } catch(err) {
			console.log(err);
		  }  
	}

	const renderOption = (vehcileType): React.ReactElement => (
		<SelectItem key={vehcileType.name} title={evaProps => <View style={{ flexDirection: "row",  justifyContent: 'space-between'}}>
			<FontAwesome5 name="bus" size={24} color={getVehicleColor(vehcileType.name)}  />
			<Text style={{ paddingHorizontal: 5}}>{vehcileType.name}</Text>
		</View>} />
	);

	const renderOptionDays = (day): React.ReactElement => (
		<SelectItem key={day.key} title={evaProps => <View style={{ flexDirection: "row",  justifyContent: 'space-between'}}>
			<Text style={{ paddingHorizontal: 5}}>{day.value}</Text>
		</View>} />
	);

	
	
	const onAddStopping = (stopping: string) => () =>  {
       console.log(stopping);
	   setSelectedStopping(stopping);
       // setUploadPhotos(prevState => !prevState);
    };

	const onDeleteStopping = (stopping: string) => () =>  {
		appStore.tour.deleteStoppingPlace(stopping);
	};

	

	const onTagsSelect = (index: IndexPath) => {
		setSelectedTagsIndex(index as IndexPath[]);
		//appStore.vehcleSeatLayout.setDoorSeatNumbers(index);
	};

	const renderTagsOption = (column): React.ReactElement => (
		<SelectItem key={column.key} title={evaProps => <View style={{ flexDirection: "row",  justifyContent: 'space-between'}}>
			<Text style={{ paddingHorizontal: 5}}>{column.value}</Text>
		</View>} />
	);

	const onAddPress = (): void => {
		setDatePickerVisibility(true);
	};


	const handleConfirm = (date) => {
				//console.warn("A date has been picked: ", date);
				//setTime(date);
			//	var newdate  = new TZDate("2024-09-12T00:00:00Z", "Asia/Singapore");
		
				hideDatePicker();  
				//const timeZoneOffsetInMinutes = date.getTimezoneOffset();
				//console.log(">>"+timeZoneOffsetInMinutes);
				//const utcTime = date.getTime() - (timeZoneOffsetInMinutes * 60000);
				//const actualDate = new Date(utcTime); //setting the actual date on dateTimePicker renders the correct date on calendar.
				console.warn("A date has been actualDate: ", date);
				console.warn("A date has been actualDate: ", format(date, 'yyyy-MM-dd'));
	
				//console.warn("A date has been actualDate +2 : ", add(date, { days: 2 }));
	
				//appStore.tour.addSchedule("","",format(date, 'yyyy-MM-dd'), format(date, 'yyyy-MM-dd'),format(date, 'yyyy-MM-dd'),format(date, 'yyyy-MM-dd'),"",[]);
				
				appStore.tourSchedule.setStartDate(format(date, 'yyyy-MM-dd'));
	
				setScheduleDate(format(date, 'yyyy-MM-dd'));
				
			};

	const handleStartTimeConfirm = (date) => {	
			setStartTimePickerVisibility(false);
			
			console.warn("A date has been actualDate: ", date);
			console.warn("A date has been actualDate: ", format(date, 'p'));
			
			appStore.tourSchedule.setStartTime(format(date, 'HH:mm'));
	};

	const updateTagsSelected = async() => {
		appStore.tourSchedule.setTags([]);
		selectedTagsIndex.forEach((index) => {
			appStore.tourSchedule.addTag(tourTags[index.row].value);
		});
		console.log("Tags:"+JSON.stringify(toJS(appStore.tour.tags)));

		
		const tagsDisplayValue = appStore.tourSchedule.tags
			.map((tag) => tag)
			.join(', ');
		setTagsDisplayValue(tagsDisplayValue);

	};

	const onBusTypeSelect = (index): void => {
		setSelectedIndexBusType(index);
		appStore.routeBus.setTypeOfService(routeBusTypes[index-1].name);
	};

	const renderOptionBusTypes = (routeType): React.ReactElement => (
		<SelectItem key={routeType.name} title={evaProps => <View style={{ flexDirection: "row",  justifyContent: 'space-between'}}>
			<Text style={{ paddingHorizontal: 5}}>{routeType.name}</Text>
		</View>} />
	);
	
	
	
	return (
		
		<ScrollView keyboardShouldPersistTaps='handled'>
			

			<View style={{ margin: 10, borderRadius:10, borderWidth: 1, borderColor: "#eee"}}>	
				<View style={{ flexDirection: "column",  justifyContent: 'space-between'}}>
					<Text style={{ padding: 5, paddingLeft: 10}}>Date</Text>
					<View style={{backgroundColor: "#F1F1F1"}}>
						<Pressable onPress={() => onAddPress()}>
						<View pointerEvents="none">
							
							<Input placeholder="Start Date..." value={scheduleDate}/>
						</View>
					</Pressable>
					
					</View>
					
				</View>
			</View>

			<View style={{ margin: 10, borderRadius:10, borderWidth: 1, borderColor: "#eee"}}>	
				<View style={{ flexDirection: "column",  justifyContent: 'space-between'}}>
					<Text style={{ padding: 5, paddingLeft: 10}}>Time</Text>
					<View style={{backgroundColor: "#F1F1F1"}}>
						<Pressable onPress={() => setStartTimePickerVisibility(true)}>
						<View pointerEvents="none">
							
							<Input placeholder="Start Time..." value={appStore.tourSchedule.startTime}/>
						</View>
					</Pressable>
					
					</View>
					
				</View>
			</View>
			
			<View style={{ margin: 10, borderRadius:10, borderWidth: 1, borderColor: "#eee"}}>	
				<View style={{ flexDirection: "column",  justifyContent: 'space-between'}}>
					<Text style={{ padding: 5, paddingLeft: 10}}>No Of Days</Text>
					<View style={{ margin: 10}}>
					<Select
						placeholder='Default'
						value={appStore.tourSchedule.noOfDays}
						selectedIndex={selectedIndex}
						onSelect={(index: IndexPath) => onNoOfDaysSelect(index)}>
						{days.map(renderOptionDays)}
					</Select>
				</View>
				</View>
			</View>

			<View style={{ margin: 10, borderRadius:10, borderWidth: 1, borderColor: "#eee"}}>	
				<View style={{ flexDirection: "column",  justifyContent: 'space-between'}}>
					<Text style={{ padding: 5, paddingLeft: 10}}>Seat Layout</Text>
					<View style={{ margin: 10}}>
					<VehicleLayoutSuggestions vehicleSeatLayoutDropdownControllerRef={vehicleSeatLayoutDropdownControllerRef}/>
				</View>
				</View>
			</View>

			<View style={{ margin: 10, borderRadius:10, borderWidth: 1, borderColor: "#eee"}}>	
				<View style={{ flexDirection: "column",  justifyContent: 'space-between'}}>
					<Text style={{ padding: 5, paddingLeft: 10}}>Service Type</Text>
					<View style={{ margin: 10}}>
						<Select
							placeholder='Default'
							value={routeType.name}
							selectedIndex={selectedIndexBusType}
							onSelect={(index: IndexPath) => onBusTypeSelect(index)}>
							{routeBusTypes.map(renderOptionBusTypes)}
						</Select>
					</View>
				</View>
			</View>

			<View style={{ margin: 10, borderRadius:10, borderWidth: 1, borderColor: "#eee"}}>	
				<View style={{ flexDirection: "column",  justifyContent: 'space-between'}}>
					<Text style={{ padding: 5, paddingLeft: 10}}>Tags</Text>
					<View style={{ margin: 10}}>
					<Select
						multiSelect={true}
						placeholder='Select options...'
						value={tagsDisplayValue}
						selectedIndex={selectedTagsIndex}
						onBlur={() => updateTagsSelected()}
						// Typings allow IndexPath | IndexPath[] here
						// onSelect={(index) => setSelectedDoorSeatsIndex(index as IndexPath[])}
						onSelect={(index) => onTagsSelect(index)}
					>
						{tourTags.map(renderTagsOption)}
					</Select>
					
				</View>
				</View>
			</View>

			<View style={{ margin: 10}}>
				<View style={styles.labelContainer}>
					<Text style={styles.label}>Remarks</Text>
				</View>
				<View style={remarksCustomStyle}>
					<TextInput style={styles.captionText} placeholder="Morning Bus" onChangeText={appStore.tourSchedule.setRemarks} value={appStore.tourSchedule.remarks} onFocus={() => setRemarksFocus(true)} onBlur={() => setRemarksFocus(false)} />
				</View>	
				
			</View>
			
			
			<View>	
				
			</View>

			
			

			

           
			
			<View style={{flexDirection: "row", justifyContent: "space-between"}}>
				<Button size="giant" style={{ flex: 3 , margin: 5, borderRadius:50, margin: 10}} onPress={()=>onCreatePress()}>Create</Button>
			</View>

			<DateTimePickerModal
				isVisible= {isDatePickerVisible}
				date={startDate}
				pickerComponentStyleIOS={{ height: 300 }}
				mode="date"
				display="inline"
				onConfirm={handleConfirm}
				onCancel={hideDatePicker}/>	

			<DateTimePickerModal
				isVisible={isStartTimePickerVisible}
				mode="time"
				date={defaultDate} 
				timeZoneName={'Asia/Colombo'} 
				onConfirm={handleStartTimeConfirm}
				onCancel={() => setStartTimePickerVisibility(false)}/>	
			
		</ScrollView>
		
		
		
	);
};

const styles = StyleSheet.create({
	datepicker: {
		width: 200,
	},
	errorLabel: {
		color: "#8B0000", 
		fontSize:12,
		padding: 10
	},
	captionText: {
		fontFamily: 'opensans-regular',
		color: '#333',
		flex: 1 
	},
	label: {
		color:"#142169"
	},
	labelContainer: {
        backgroundColor: "white", // Same color as background
        alignSelf: "flex-start", // Have View be same width as Text inside
        paddingHorizontal: 3, // Amount of spacing between border and first/last letter
        marginStart: 10, // How far right do you want the label to start
        zIndex: 1, // Label must overlap border
        elevation: 1, // Needed for android
        shadowColor: "white", // Same as background color because elevation: 1 creates a shadow that we don't want
        position: "absolute", // Needed to be able to precisely overlap label with border
        top: -12, // Vertical position of label. Eyeball it to see where label intersects border.
    },
	descriptionInputContainer: {
		flex: 1,
		flexDirection: "column", 
		justifyContent: "space-between",
		borderColor: "#ddd",
        borderWidth: 1, // Create border
        borderRadius: 8, // Not needed. Just make it look nicer.
        padding: 8, // Also used to make it look nicer
        zIndex: 0, // Ensure border has z-index of 0
    },
    inputContainer: {
		flex: 1,
		flexDirection: "row", 
		justifyContent: "space-between",
		borderColor: "#ddd",
        borderWidth: 1, // Create border
        borderRadius: 8, // Not needed. Just make it look nicer.
        padding: 8, // Also used to make it look nicer
        zIndex: 0, // Ensure border has z-index of 0
    },
	inputContainerFocus: {
		flex: 1,
		flexDirection: "row", 
		justifyContent: "space-between",
		borderColor: "#142169",
        borderWidth: 1, // Create border
        borderRadius: 8, // Not needed. Just make it look nicer.
        padding: 8, // Also used to make it look nicer
        zIndex: 0, // Ensure border has z-index of 0
    },
	disbaleText: {
		fontSize: 16,
		color: '#b1b0abff',
	},
	item: {
		marginVertical: 8,
		padding: 0,
	},
	itemContentIcon: {
		fontSize: 20,
		color: '#666',
	}
	
});

export default observer(TourScheduleAdd);

