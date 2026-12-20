import { Select, TopNavigationAction, IndexPath,SelectItem } from "@ui-kitten/components";
import { Button, Card, CheckBox, List, Divider,Input } from "@ui-kitten/components";
import React,{useState,useEffect,useRef} from "react";
import { useRoute } from "@react-navigation/native"
import { StyleSheet, View , TextInput,Image, TouchableOpacity,Pressable, Text} from "react-native";
import { Stopping } from "./extra/data";
import AppStore from "../../../store/AppStore";
import { observer, inject} from "mobx-react";
import { useStore } from "mobx-store-provider";
import { toJS } from "mobx";

import { ScrollView } from 'react-native-virtualized-view';
import { DayPicker } from '@routeslk/react-native-picker-weekday'

import axios, { AxiosResponse, AxiosRequestConfig, RawAxiosRequestHeaders } from 'axios';

import {routeBusTimetableTypes, transportAuthorityTypes}  from "../../../app/routes-common";
import AntDesign from '@expo/vector-icons/AntDesign';
import { PlusOutlineIcon } from "../../../components/icons";
import DateTimePickerModal from "react-native-modal-datetime-picker";
import { format } from 'date-fns';

import RBSheet from 'react-native-raw-bottom-sheet';

import MaterialIcons from '@expo/vector-icons/MaterialIcons';

import MyInput from "../bus-allowed-buses-list/extra/custominput.component";
import { BASE_URL } from "../../../config";






//const RouteBusJourneyDetails = ({ navigation }): React.ReactElement => {
export default observer(React.forwardRef(({ navigation,addCallback, add },ref) => {

	const route = useRoute();

	const [data, setData] = useState([]);

	const [edit, setEdit] = useState(false);

	const [displaySelectedDays, setDisplaySelectedDays] = useState(false);

	const [runningDays, setRunningDays] = React.useState([2,3,4,5,6])
	
	const appStore = useStore(AppStore);

	const [regNo, setRegNo] = React.useState<string>("");
	const [regNoFocus, setRegNoFocus] = React.useState<boolean>(false);
	const regNoCustomStyle = regNoFocus ? styles.inputContainerFocus : styles.inputContainer;
	const [regNoErrorMessage, setRegNoErrorMessage] = React.useState<string>("");
	
	
	const [licenseNo, setLicenseNo] = React.useState<string>("");
	const [licenseNoFocus, setLicenseNoFocus] = React.useState<boolean>(false);
	const licenseNoCustomStyle = licenseNoFocus ? styles.inputContainerFocus : styles.inputContainer;
	const [licenseNoErrorMessage, setLicenseNoErrorMessage] = React.useState<string>("");
	
		
		

	//const [selectedDaysSelectedEdit, setSelectedDaysSelectedEdit] = React.useState(false);

	const [selectedTurn, setSelectedTurn] = React.useState<number>(-1);

	const [defaultDate, setDefaultDate] = React.useState<Date>(new Date());

	const [timetableIndex, setTimetableIndex] = React.useState<number>(-1);

	const refRBSheetActions = useRef();

	const refRBSheetDeleteConfirm = useRef();

	
	const [selectedIndex, setSelectedIndex] = useState(new IndexPath(0));
  	const displayValue = routeBusTimetableTypes[selectedIndex.row];

	const [selectedIndexEdit, setSelectedIndexEdit] = useState(new IndexPath(0));
  	const displayValueEdit = routeBusTimetableTypes[selectedIndexEdit.row];

	const [isDatePickerVisible, setDatePickerVisibility] = useState(false);

	const [isEditModeDatePickerVisible, setEditModeDatePickerVisibility] = useState(false);
	



	const client = axios.create({
		baseURL: BASE_URL
	});

	const onAddClosePress = (): void => {	
		
		addCallback(false);
		
	};

	
	const onTimetableDetailsPress = async (timetable,index) => {
		setTimetableIndex(index);
		refRBSheetActions.current.open();
	};

	const onDeleteTurn = (tIndex: number,index: number) => () =>  {
		appStore.routeBus.journey.deleteTurnByIndex(tIndex,index);
		setSelectedTurn(-1);
	}
	
	const onEditModeAddTurn = (tIndex: number) => () =>  {
       console.log("tIndex:"+tIndex+" selectedTurn:"+selectedTurn);
	   if(tIndex > -1){
			
			if(selectedTurn > -1){
				const [hours, minutes] = appStore.routeBus.journey.timetables[timetableIndex].turns[selectedTurn].startTime.split(':');
				console.log("hours>>"+hours);
				defaultDate.setHours(hours, minutes, 0, 0); 
			}else{
				var turnsSize=appStore.routeBus.journey.timetables[timetableIndex]?.turns.length;
				if(turnsSize>0){
					const [hours, minutes] = appStore.routeBus.journey.timetables[timetableIndex]?.turns[turnsSize-1].startTime.split(':');
					console.log("hours>>"+hours);
					defaultDate.setHours(hours, minutes, 0, 0); 
				}

			}
		}

	   setEditModeDatePickerVisibility(true);
	   setTimetableIndex(tIndex);
	   if(selectedTurn == -1 || timetableIndex != tIndex)
	   	 setSelectedTurn(appStore.routeBus.journey.timetables[tIndex].turns.length-1);
	   
    };

	
	const hideDatePicker = () => {
		setDatePickerVisibility(false);
	};

	const hideEditModeDatePicker = () => {
		setEditModeDatePickerVisibility(false);
	};

	

	const onTimetableAddPress1 = async() => {
		console.log("onTimetableAddPress");
		setTimetableIndex(-1);
		setSelectedTurn(-1);
		if(appStore.routeBusTimetable.type == ""){
			appStore.routeBusTimetable.setTimetableType(routeBusTimetableTypes[0]);
		}
		if(appStore.routeBusTimetable.type == "Selected Days"){
			if(appStore.routeBusTimetable.runningDays == ""){
			appStore.routeBusTimetable.setRunningDays(runningDays.toString());
			}
		}
		console.log(">>"+JSON.stringify(toJS(appStore.routeBusTimetable)));	
		console.log(">>>>"+JSON.stringify(toJS(appStore.routeBusTimetable.type+","+appStore.routeBusTimetable.runningDays.toString())));	
	   
		addCallback(false);
		console.log("Routebus:"+appStore.routeBus);
		console.log("::"+JSON.stringify(toJS(appStore.routeBus)));	
		setRunningDays([2,3,4,5,6]);
		setSelectedIndex(new IndexPath(0));
		setSelectedDaysSelected(false);
		appStore.routeBus.addTimetable(appStore.routeBusTimetable.type, appStore.routeBusTimetable.runningDays.toString());

	}

	const onTimetableAddPress = async() => {
		console.log("onTimetableAddPress");
		if(appStore.routeBusTimetable.type == ""){
			appStore.routeBusTimetable.setTimetableType(routeBusTimetableTypes[0]);
		}
		if(appStore.routeBusTimetable.type == "Selected Days"){
			if(appStore.routeBusTimetable.runningDays == ""){
			appStore.routeBusTimetable.setRunningDays(runningDays.toString());
			}
		}
		
		console.log(appStore.routeBusTimetable.type+"::"+appStore.routeBusTimetable.runningDays.toString());
		appStore.routeBus.addTimetable(appStore.routeBusTimetable.type, appStore.routeBusTimetable.runningDays.toString());
		console.log("*****");
		setDefaultDate(new Date());
		setSelectedTurn(-1);
		setTimetableIndex(-1);
		addCallback(false);
	}

	
	const onTimetableEditPress = (): void => {	
		const timetable = appStore.routeBus.journey.timetables[timetableIndex];
	
		timetable.setTimetableType(routeBusTimetableTypes[selectedIndexEdit-1]);
		if(timetable.type == "Selected Days"){
			timetable.setRunningDays(runningDays.toString());
		}
		setTimetableIndex(-1);
		setSelectedTurn(-1);
		setEdit(false);
	}

	

	const onDeletePress = (): void => {
		refRBSheetDeleteConfirm.current.open()
	};

	const onDeleteConfirmCancelPress = (): void => {
		refRBSheetDeleteConfirm.current.close()
	};

	const onDeleteConfirmPress = (): void => {
		refRBSheetDeleteConfirm.current.close()
	};

	

	const getIndexNumber = (timetableType): number => {	
		var myindex = 0;
		routeBusTimetableTypes.map(function(element, index){
			if(element == timetableType){
				myindex=index;
			}
		});
		return myindex;
	};
	
	const onEditPress = async() => {
		//addCallback();
		console.log(">"+appStore.routeBusTimetable.type);
		console.log("Timetable Index:"+getIndexNumber(appStore.routeBus.journey.timetables.at(timetableIndex)?.type));
		setSelectedIndex(new IndexPath(getIndexNumber(appStore.routeBus.journey.timetables.at(timetableIndex)?.type)));
		if(appStore.routeBus.journey.timetables.at(timetableIndex)?.type == "Selected Days"){
			setSelectedDaysSelected(true);
		}else{
			setSelectedDaysSelected(false);
		}
		var timetableRunningDays = appStore.routeBus.journey.timetables.at(timetableIndex)?.runningDays.split(',').map(function(item) {
			return parseInt(item, 10);
		});
		
		setRunningDays(timetableRunningDays);
		setEdit(true);
		
	};
	
	const setSelectedDaysRunningDays = (value) => {
		setRunningDays(value);
		appStore.routeBusTimetable.setRunningDays(value.toString());
	}

	const handleEditModeConfirm = (date) => {	
			hideEditModeDatePicker();  
			setSelectedTurn(selectedTurn+1); 
			console.warn("A date has been actualDate: ", date);
			console.warn("A date has been actualDate: ", format(date, 'p'));
			appStore.routeBus.journey.addTurnAfterIndex(timetableIndex,selectedTurn,"",format(date, 'HH:mm'),"",[],[]);
			//appStore.routeBusTimetable.addTurn("",format(date, 'HH:mm'),"",[],[]);	
	};

	


	const onRouteEditTimetableTypeSelect = async (index) => {
		console.log("#####");
		setSelectedIndexEdit(index);
		
		

	}

	const onEditClosePress = (): void => {	
		setSelectedIndex(new IndexPath(0));
		setSelectedDaysSelected(false);
		setRunningDays([2,3,4,5,6]);
		setEdit(false);
	};

	
	const onRouteTimetableTypeSelect = (index): void => {
		setSelectedIndex(index);
		if(routeBusTimetableTypes[index-1] == "Selected Days"){
			console.log(routeBusTimetableTypes[index-1]);
			setSelectedDaysSelected(true);
		}else{
			setSelectedDaysSelected(false);
		}
		appStore.routeBusTimetable.setTimetableType(routeBusTimetableTypes[index-1]);
	};

	

	
	return (
	
		<ScrollView>
		
			<View style={{ margin: 10, borderRadius:10, borderWidth: 1, borderColor: "#eee"}} >	
			    <View style={{  padding: 1, margin: 5 ,flexDirection: "row", justifyContent: "flex-end"}}>	
					<AntDesign style={{top: 4}} name="close" size={18} color="#444" onPress={onAddClosePress} />
				</View>
				
				<View style={{ margin: 10}}>
					<View style={styles.labelContainer}>
						<Text style={styles.label}>Reg. No</Text>
					</View>
					<View style={regNoCustomStyle}>
						<TextInput value={regNo} onChange={(e) => setRegNo(e.target.value)}/>
					</View>	
					{regNoErrorMessage!="" && (
						<Text style={styles.errorLabel}>{regNoErrorMessage}</Text>	
					)}
				</View>
				
				
				<View style={{ margin: 10}}>
					<View style={styles.labelContainer}>
						<Text style={styles.label}>License Number</Text>
					</View>
					<View style={licenseNoCustomStyle}>
						<TextInput style={styles.captionText} placeholder="12345" onChangeText={setLicenseNo} value={licenseNo} onFocus={() => setLicenseNoFocus(true)} onBlur={() => setLicenseNoFocus(false)} />
					</View>	
					{licenseNoErrorMessage!="" && (
						<Text style={styles.errorLabel}>{licenseNoErrorMessage}</Text>	
					)}
				</View>
				
				<View style={{flex: 1,flexDirection: "row", justifyContent: "space-between"}}>
					<Button style={{ flex: 1 , margin: 2, borderRadius:50, margin: 10 }} onPress={()=>onTimetableAddPress()} >Add Timetable</Button>
				</View>
			</View>
			
			

			

			<View>	
				{appStore.routeBus.journey.timetables.map((timetable,timetable_index) => (
					
					<Card key={timetable_index} 
					style={[
					timetableIndex == timetable_index? styles.item : styles.itemSelected
					]}
					//style={styles.itemSelected} 
					onPress={()=>onTimetableDetailsPress(timetable,timetable_index)}>
						<Text style={{ padding: 5, paddingLeft: 10}}>Timetable Type</Text>
						<View>
							<Select value={timetable.type}>
							</Select>
						</View>
						{timetable.runningDays && (
							
							<DayPicker
								weekdays={
									timetable.runningDays.split(',').map(function(item) {
										return parseInt(item, 10);
								})}
								setWeekdays={setSelectedDaysRunningDays}
								activeColor='#142169'
								textColor='white'
								inactiveColor='grey'
								itemStyles={{width: 35, height:35, color: "red", paddingHorizontal: 0, marginHorizontal: 5 ,marginVertical : 5}}
								dayTextStyle={{ fontSize: 10 }}
								wrapperStyles={{ marginVertical: 10, justifyContent: 'space-left' }}
							/>
						)}
						<Text style={{ padding: 5, paddingLeft: 10}}>Turns</Text>
					<View style={styles.inputContainer}>
						<View style={{flexDirection: "row", flexWrap: "wrap"}}>
							
						{timetable.turns.map(function(turn, index){
							
							if(index == selectedTurn && timetable_index == timetableIndex){
								return <Pressable 
								         style={{borderWidth: 1, padding: 2, margin: 2, borderColor: "#000"}}
										onPress={({ nativeEvent }) => {
												console.log('On Press action:', nativeEvent.event);
												}}
										onLongPress={({ nativeEvent }) => {
											   // setSelectedTurn(turn);
											   console.log("selectedTurn:"+selectedTurn);
												console.log("index:"+index);
												if(selectedTurn == index){
													setSelectedTurn(-1);
												}
												
												console.log('On Long Press action:', nativeEvent.event);
												}}
										delayLongPress={300} //  <TouchableOpacity style={{flexDirection: "row" ,borderWidth: 1, padding: 2, margin: 2, borderColor: "#bbb"}} onPress={onAddTurn(turn.startTime)}>
										>
											<View style={{flexDirection: "row", flexWrap: "wrap"}}>
											<Text style={{padding: 2,paddingHorizontal: 10}}>{turn.startTime}</Text>
											<AntDesign style={{top: 4}} name="close" size={18} color="red" onPress={onDeleteTurn(timetable_index,index)} />
											</View>
									</Pressable>
							}else{
								return <Pressable 
								        style={{borderWidth: 1, padding: 2, margin: 2, borderColor: "#bbb"}}
										onPress={({ nativeEvent }) => {
												console.log('On Press action:', nativeEvent.event);
												navigation && navigation.navigate("RouteBusJourneyTurnEdit",{ "timetableIndex": timetable_index, "turnIndex": index});
												}}
										onLongPress={({ nativeEvent }) => {
												setSelectedTurn(index);
												setTimetableIndex(timetable_index);
												console.log("##"+turn.startTime);
												console.log('On Long Press action:', nativeEvent.event);
												}}
										delayLongPress={300} //  <TouchableOpacity style={{flexDirection: "row" ,borderWidth: 1, padding: 2, margin: 2, borderColor: "#bbb"}} onPress={onAddTurn(turn.startTime)}>
										>
											<Text style={{padding: 2, paddingHorizontal: 10}}>{turn.startTime}</Text>
									</Pressable>
							}
							
						})}	
						
						
						<AntDesign style={{top: 0}} name="plus" size={30} color="black" onPress={onEditModeAddTurn(timetable_index)} />
						
						
					</View>
					</View>
					
					</Card>
				))}

				 

			
			</View>

	

			<DateTimePickerModal
							isVisible={isEditModeDatePickerVisible}
							mode="time"
							date={defaultDate} 
							timeZoneName={'Asia/Colombo'} 
							onConfirm={handleEditModeConfirm}
							onCancel={hideEditModeDatePicker}/>	


					
					<RBSheet ref={refRBSheetActions} draggable dragOnContent height={200}>
					<View style={styles.listContainer}>
						<View>
								<TouchableOpacity
								key="photo-camera"
								style={styles.listButton}
								onPress={() => onEditPress()}>
									<AntDesign name="edit" size={24} color="black" style={styles.listIconEdit}/>
								
								<Text style={styles.listLabel}>Update</Text>
							</TouchableOpacity>
							<TouchableOpacity
								key="upload"
								style={styles.listButton}
								onPress={() => onDeletePress()}>
								<MaterialIcons name="delete" size={24} color="red" style={styles.listIconDelete} />
								<Text style={styles.listLabel}>Delete</Text>
							</TouchableOpacity>
							</View>
						</View>
					<RBSheet draggable dragOnContent key="busTimetableDeleteConfirmActions" ref={refRBSheetDeleteConfirm} height={200}>
						<View>
							<Text style={{ fontSize: 15, padding: 15}} >Are you sure, you want to delete Timetable and content ?</Text>
							<View style={{flex: 1,flexDirection: "row", justifyContent: "space-between"}}>
								<Button size="giant" style={{ flex: 3 , margin: 5, backgroundColor: "#D69200" , borderRadius:50, margin: 10, borderColor: "#D69200" }} onPress={()=>onDeleteConfirmCancelPress()} >No</Button>
								<Button size="giant" style={{ flex: 3 , margin: 5, backgroundColor: "#B12048", borderRadius:50, margin: 10, borderColor: "#B12048"}} onPress={()=>onDeleteConfirmPress()}>Delete</Button>
							</View>
						</View>
					</RBSheet>
					

			</RBSheet>
		
		  
			
		</ScrollView>
		
		
		
	);
}));

const styles = StyleSheet.create({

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
	listContent: {
		paddingHorizontal: 32,
		paddingVertical: 8,
	},
	listContainer: {
		flex: 1,
		padding: 25,
	},
	button: {
		marginVertical: 8,
	},
	listButton: {
		flexDirection: 'row',
		alignItems: 'center',
		paddingVertical: 10,
	  },
	  listLabel: {
		fontSize: 16,
	  },
	listIconDelete: {
		fontSize: 26,
		color: '#710e07',
		width: 60,
	},
	listIconEdit: {
		fontSize: 26,
		color: '#6a5703',
		width: 60,
	},

	itemSelected: {
		marginVertical: 8,
		marginHorizontal: 10,
		borderWidth: 1,
		borderColor: "#aaa"
	},

	item: {
		marginVertical: 8,
		marginHorizontal: 10,
		borderWidth: 1,
		borderColor: "#000"
	},
	
	itemContent: {
		marginVertical: 8,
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
	
});

