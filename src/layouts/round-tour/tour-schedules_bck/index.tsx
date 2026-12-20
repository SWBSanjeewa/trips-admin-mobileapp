import { Layout, TabBar, Tab, Card, List, Button, SelectItem, Text,Avatar, TopNavigation, TopNavigationAction, Input } from "@ui-kitten/components";
import React,{useState,useEffect,useRef} from "react";
import { useRoute } from "@react-navigation/native"
import { StyleSheet, View , Text as RNText, ScrollView, Platform, ListRenderItemInfo, Dimensions} from "react-native";
import { TourSchedule } from "./extra/data";
import AppStore from "../../../store/AppStore";
import { observer, inject} from "mobx-react";
import { useStore } from "mobx-store-provider";
import { CachedImage } from '@georstat/react-native-image-cache';
import { toJS } from "mobx";
import { SafeAreaLayout } from "../../../components/safe-area-layout.component";
import RBSheet from 'react-native-raw-bottom-sheet';
import { ArrowIosBackIcon } from "../../../components/icons";
import { Image } from 'expo-image';
import { PlusOutlineIcon } from "../../../components/icons";
import DateTimePickerModal from "react-native-modal-datetime-picker";
import { useFocusEffect } from '@react-navigation/native';

import ImageLoad from "../../service-bus/image-load/index";
import { Datepicker, RangeDatepicker } from '@ui-kitten/components';

import { format ,add} from 'date-fns'
import { BASE_URL } from '../../../config';

const TourSchedulesList = ({ navigation }): React.ReactElement => {

	const route = useRoute();

	const SCREEN_WIDTH = Dimensions.get('window').width;

	const refRBSheetAdd = useRef();

	const [selectedIndex, setSelectedIndex] = useState(0);

	const refRBSheetAddManually = useRef();

	const refRBSheetEdit = useRef();

	const [startDate, setStartDate] = useState();

	const [isDatePickerVisible, setDatePickerVisibility] = useState(false);

	const appStore = useStore(AppStore);

	const hideDatePicker = () => {
		setDatePickerVisibility(false);
	};

	useEffect(() => {
		console.log("useEffect");	
		console.log("schedules:::"+appStore.tour.schedules.length);
		console.log(JSON.stringify(toJS(appStore.tour)));	
	});

	useFocusEffect(
		    
			React.useCallback(() => {
				console.log("useFocusEffect");
				
				//console.log("reload::::"+route.params?.reload);
				
				console.log("schedules:::"+appStore.tour.schedules.length);
				
			  return () => {
				
			  };
			}, [true])
	);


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

			console.warn("A date has been actualDate +2 : ", add(date, { days: 2 }));

			appStore.tour.addSchedule("","",format(date, 'yyyy-MM-dd'), format(date, 'yyyy-MM-dd'),format(date, 'yyyy-MM-dd'),format(date, 'yyyy-MM-dd'),"",[]);
			//appStore.tour.addSc.setTime(format(date, 'hh:mm a'));

			//setStartDate(date);
			
		};
	
	
	const resetValues = (): void => {
		//setName("");
		//setMobileNumber("");
	};

	const isValidValues = (): any => {
		
		var inputValid =true;

		

		return inputValid;
	}



	
	const onDatesSelected = (startDate) => {
		setStartDate(startDate);
		console.log("## "+startDate);
		appStore.tour.addSchedule("","",startDate, startDate,startDate,startDate,"",[]);
		//refRBSheetAdd.current.close();
		//setRange(null);
		//navigation.navigate("ContactList", { "action": "add-owner"});
		//getPhoneNumber();
	};

	const onAddManuallyPress = async () => {
		// refRBSheetOwnerAdd.current.close();
		refRBSheetAddManually.current.open();
	};


	const renderBackAction = (): React.ReactElement => (
		<TopNavigationAction icon={ArrowIosBackIcon} onPress={navigation.goBack} />
	);

	const onAddPress = (): void => {
		setDatePickerVisibility(true);
	};

	const renderAddAction = (): React.ReactElement => (
		<TopNavigationAction icon={PlusOutlineIcon} onPress={onAddPress} />
	);

	/*
	const renderAddAction = (): React.ReactElement => (
		<TopNavigationAction icon={props => (
			<Button style={{ borderRadius:20, backgroundColor: "green"}} size="small" onPress={onAddOwnerPress}> + Add </Button>
		)}  />
	);
	*/

	
	const onActionsPress = (schedule,index): void => {	
		console.log(">> TourSchedule");
		navigation && navigation.navigate("TourSchedule", {index: index});
	};

	const onScheduleFocus = (schedule): void => {	
		console.log()
		//navigation && navigation.navigate("TourSchedule", {id: schedule.id});
	};

	const onAddButtonPress = (): void => {
		if(isValidValues()){
			appStore.transportService.addOwner(name, mobileNumber);
			resetValues();
			refRBSheetAddManually.current.close();
		}
	};

	
	const loadingCompo = () => {
		return <Text>Test</Text>;
	};

	const renderItemBck = (schedule,index): React.ReactElement => (
		<Card  key={index} style={styles.item} onPress={()=>onActionsPress(schedule,index)} onFocus={()=>onScheduleFocus(schedule)}>
			<View style={{ flexDirection: "row",  justifyContent: 'flex-start', margin: 2}}>
				<View style={{ padding: 5, height: 45}}>
					<View style={{ padding: 2}}>
						{Number(appStore.tour.noOfDays) > 1 && 
							<Text>{schedule.tourStartDate} - {format(add(new Date(schedule.tourStartDate), { days: Number(appStore.tour.noOfDays)-1}),'yyyy-MM-dd')}</Text>
						}
						{Number(appStore.tour.noOfDays) == 1 && 
							<Text>{schedule.tourStartDate}</Text>
						}	
					</View>
				</View>
			</View>
		</Card>
	);

	const renderItem = (info: ListRenderItemInfo<TourSchedule>): React.ReactElement => (
			<Card key={"driver_"+info.index} style={styles.item}>
				<View style={{ margin: 2}}>
						<Image 
								contentFit="contain"
								source={BASE_URL + "/vehicleSeatLayouts/"+info.item.vehicleSeatLayoutId+"/photos"}
								style={{ width: 200, height: 200, marginRight: 8 }} 
							  />
						<View style={{ padding: 5}}>
							<Text>{info.item.startDate}</Text>
							<Text>{info.item.startTime}</Text>
							
						</View>
					</View>
			</Card>
		);

	const renderTabContent = () => {
	   
		if(selectedIndex === 0) {
			return (
			<Layout style={{ flex: 1, padding: 2 , margin: 2}}>
				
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

	


	return (
		
		<SafeAreaLayout style={styles.container} insets="top">
			<TopNavigation title={props => (
				<RNText {...props} style={{fontWeight: "500", fontSize: 18}}>
				Schedules
				</RNText>)} accessoryLeft={renderBackAction} accessoryRight={renderAddAction} />
			
				{appStore.tour.schedules.length == 0 && 
					<Text style={{paddingLeft: 18}}>No schedules yet</Text>
				}
				
				<View style={{ paddingHorizontal: 10 }}>
				{appStore.tour.schedules.map(function(schedule, index){
					
					return renderItem(schedule,index);		
				})}	
				</View>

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
				
				<DateTimePickerModal
							isVisible= {isDatePickerVisible}
							date={startDate}
							pickerComponentStyleIOS={{ height: 300 }}
							mode="date"
							display="inline"
							onConfirm={handleConfirm}
							onCancel={hideDatePicker}/>	
		</SafeAreaLayout>	
		
	);
};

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
	container: {
		flex: 1,
	},
	listContent: {
		paddingHorizontal: 32,
		paddingVertical: 8,
	},
	button: {
		marginVertical: 8,
	},
	addButton: {
		marginVertical: 8,
		alignSelf: "flex-end"
	},

	item: {
		marginVertical: 8,
		padding: 0,

	},
	
	itemContent: {
		marginVertical: 8,
	},
	itemContentIcon: {
		fontSize: 20,
		color: '#666',
	}
	
});

export default observer(TourSchedulesList);
