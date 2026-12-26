import { Button, Card, Text,CheckBox,Select,SelectItem,IndexPath ,Layout, TabView, Tab} from "@ui-kitten/components";
import React,{useRef,useState,useEffect} from "react";
import { StyleSheet, View, TouchableOpacity, TextInput,ActivityIndicator,Dimensions, Text as RNText, Switch, Alert} from "react-native";
import { Image } from "expo-image";
import { getSeatLayoutCapacity } from "../../../app/seat-layout-capacity";
import AppStore from "../../../store/AppStore";
import { useFocusEffect } from '@react-navigation/native';
import { observer, inject} from "mobx-react";
import { useStore } from "mobx-store-provider";
import { toJS } from "mobx";
import AntDesign from '@expo/vector-icons/AntDesign';
import { useRoute } from "@react-navigation/native"

import axios, { AxiosResponse, AxiosRequestConfig, RawAxiosRequestHeaders } from 'axios';

import RBSheet from 'react-native-raw-bottom-sheet';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import DateTimePickerModal from "react-native-modal-datetime-picker";
import { format } from 'date-fns'
//import SeatsLayout from "../../../components/bus-seat";
import { autorun } from 'mobx';

import SeatsLayout from "../../../components/bus-seat";
import BottomSheet, { BottomSheetScrollView, BottomSheetVirtualizedList } from '@gorhom/bottom-sheet';
import { SafeAreaView } from "react-native-safe-area-context";
import { GestureHandlerRootView,ScrollView } from 'react-native-gesture-handler';
import { VehicleLayoutSuggestions}  from "./extra/vehicle-layout-auto-suggestions";
import VehiclePhotosAddCard from "../vehicle-seat-layout-vehicle-photos-add/extra/vehiclephotos-add-card.component";
import { BASE_URL } from "../../../config";


export default observer(React.forwardRef(({ navigation,addCallback, add },ref) => {

	const appStore = useStore(AppStore);
	const route = useRoute();

	const [vehicleSeatLayouts, setVehicleSeatLayouts] = useState([]);
	const [loading, setLoading] = useState(true);

	const [vehicleSeatLayoutIndex, setVehicleSeatLayoutIndex] = React.useState<string>("");

	const [edit, setEdit] = useState(false);

	const [noOfRowSelectedIndex, setNoOfRowSelectedIndex] = React.useState<IndexPath | IndexPath[]>(new IndexPath(0));
    const rows = Array.from({ length: 20 }, (_, i) => ({
		key: (i + 1).toString(),
		value: `${i + 1}`
	}));
	const renderOptionRows = (day): React.ReactElement => (
		<SelectItem key={day.key} title={evaProps => <View style={{ flexDirection: "row",  justifyContent: 'space-between'}}>
			<Text style={{ paddingHorizontal: 5}}>{day.value}</Text>
		</View>} />
	);


	const [noOfColumnsLeftSelectedIndex, setNoOfColumnsLeftSelectedIndex] = React.useState<IndexPath | IndexPath[]>(new IndexPath(0));
	const [noOfColumnsRightSelectedIndex, setNoOfColumnsRightSelectedIndex] = React.useState<IndexPath | IndexPath[]>(new IndexPath(0));
    const columns = Array.from({ length: 3 }, (_, i) => ({
		key: (i + 1).toString(),
		value: `${i + 1}`
	}));
	const renderOptionNoOfColumns = (column): React.ReactElement => (
		<SelectItem key={column.key} title={evaProps => <View style={{ flexDirection: "row",  justifyContent: 'space-between'}}>
			<Text style={{ paddingHorizontal: 5}}>{column.value}</Text>
		</View>} />
	);


	const [noOfFoldableSeatsSelectedIndex, setNoOfFoldableSeatsSelectedIndex] = React.useState<IndexPath>(new IndexPath(0));

	const foldableSeats = Array.from({ length: 10 }, (_, i) => ({
	key: i.toString(),
	value: i.toString(),
	}));

	const renderOptionFoldableSeats = (seat: {
		key: string;
		value: string;
		}): React.ReactElement => (
		<SelectItem
			key={seat.key}
			title={seat.value}
		/>
	);

	const doorSeats = Array.from({ length: 10 }, (_, i) => ((i+1).toString()));

	const [selectedDoorSeatsIndex, setSelectedDoorSeatsIndex] = useState<IndexPath[]>([]);

	 const doorSeatsDisplayValue = selectedDoorSeatsIndex
    .map((index) => doorSeats[index.row])
    .join(', ');

	const emptySeats = Array.from({ length: 10 }, (_, i) => ((i+1).toString()));

	const [selectedEmptySeatsIndex, setSelectedEmptySeatsIndex] = useState<IndexPath[]>([]);

	 const emptySeatsDisplayValue = selectedEmptySeatsIndex
    .map((index) => emptySeats[index.row])
    .join(', ');


	const { width, height } = Dimensions.get("window");

	const [title, setTitle] = React.useState<string>("");
	const [titleFocus, setTitleFocus] = React.useState<boolean>(false);
	const titleCustomStyle = titleFocus ? styles.inputContainerFocus : styles.inputContainer;
	const [titleErrorMessage, setTitleErrorMessage] = React.useState<string>("");

	
	
	const [licenseNo, setLicenseNo] = React.useState<string>("");
	const [licenseNoFocus, setLicenseNoFocus] = React.useState<boolean>(false);
	const licenseNoCustomStyle = licenseNoFocus ? styles.inputContainerFocus : styles.inputContainer;
	const [licenseNoErrorMessage, setLicenseNoErrorMessage] = React.useState<string>("");

	
	const [selectedIndex, setSelectedIndex] = useState(0);

	const [displayValue, setDisplayValue] = useState(null);

	const [selectedVehicleSeatLayoutId, setSelectedVehicleSeatLayoutId] = React.useState(null);

	const [selectedVehicleSeatLayoutIndex, setSlectedVehicleSeatLayoutIndex] = useState(-1);

	
	
	const refRBSheetActions = useRef();
	
	const refRBSheetDeleteConfirm = useRef();

	const bottomSheetViewSeatLayoutRef = useRef();
	

	const [enableStoppingBottom, setEnableStoppingBottom] = React.useState(false);


	const [photosErrorMessage, setPhotosErrorMessage] = React.useState<string>("");
	const [submitting, setSubmitting] = React.useState(false);
	// Layout ids whose photo failed to load; their cards show a bus icon.
	const [failedPhotos, setFailedPhotos] = React.useState<string[]>([]);
	
	
	const client = axios.create({
		baseURL: BASE_URL
	});

	const isValidValues = (): any => {
		
		var inputValid =true;

		if(!appStore.vehcleSeatLayout.title?.trim()){
			setTitleErrorMessage("Enter a title for this layout");
			inputValid =false;
		}

		return inputValid;
	}

	
	const onCreatePress = async() => {
		
		if(!isValidValues()) return;
		setSubmitting(true);
	
		const config: AxiosRequestConfig = {
			headers: {
				'Accept': 'application/json',
				'token': appStore.user.accessToken
			} as RawAxiosRequestHeaders,
		};

		try {
			console.log("##### "+JSON.stringify(toJS(appStore.vehcleSeatLayout)));	
			console.log("/vehcleSeatLayouts/create");
			const response: AxiosResponse = await client.post(`/vehicleSeatLayouts/create`,appStore.vehcleSeatLayout , config);
			if(response.status == 200){
				setLoading(true);
				loadVehicleSeatLayouts();
			}
			addCallback(false);
			
			
		} catch(err) {
			console.log(err);
			Alert.alert("Could not create layout", "Please check your connection and try again.");
		} finally {
			setSubmitting(false);
		}
	}

	const loadVehicleSeatLayouts = async() => {
		console.log("Load transport services...");
		const config: AxiosRequestConfig = {
			headers: {
				'Accept': 'application/json',
				'token': appStore.user.accessToken
			} as RawAxiosRequestHeaders,
			};
			try {	
				const response: AxiosResponse = await client.get(`/vehicleSeatLayouts/getNonTransportServiceAll` , config);
				setVehicleSeatLayouts(Array.isArray(response.data) ? response.data : []);  
			} catch(err) {
				console.log(err);
				
			}  
			setLoading(false);
		
	};

	useFocusEffect(
		React.useCallback(() => {
			loadVehicleSeatLayouts()
			return () => {
			// Do something when the screen is unfocused
			// Useful for cleanup functions
			};
		}, [])
	);

	const handleUpdate = (newValue) => {

    	//setTransportServices(newValue);
  	};

	const onAddClosePress = (): void => {		
		addCallback(false);
		//setRegNo("");
		setLicenseNo("");
	};

	const onEditClosePress = (): void => {		
		setEdit(false);
		//setRegNo("");
		setLicenseNo("");
	};

	const onVehicleSeatLayoutViewPress = async (vehicleSeatLayout,index) => {
		console.log("### view press ####");
		setSlectedVehicleSeatLayoutIndex(index);
		setSelectedVehicleSeatLayoutId(vehicleSeatLayout.id);
		appStore.vehcleSeatLayout.populate(vehicleSeatLayout);
		var indexPaths=[];
		appStore.vehcleSeatLayout.doorSeatNumbers.forEach(element => {
			indexPaths.push(new IndexPath(element));
		});
		setSelectedDoorSeatsIndex(indexPaths);

		var emptySpaceIndexPaths=[];
		appStore.vehcleSeatLayout.emptySeatNumbers.forEach(element => {
			emptySpaceIndexPaths.push(new IndexPath(element));
		});
		setSelectedEmptySeatsIndex(emptySpaceIndexPaths);

		setEnableStoppingBottom(true);
		bottomSheetViewSeatLayoutRef.current?.expand();
	}
	
	const onVehicleSeatLayoutPress = async (vehicleSeatLayout,index) => {
		setSlectedVehicleSeatLayoutIndex(index);
		setSelectedVehicleSeatLayoutId(vehicleSeatLayout.id);
		appStore.vehcleSeatLayout.populate(vehicleSeatLayout);

		var indexPaths=[];
		appStore.vehcleSeatLayout.doorSeatNumbers.forEach(element => {
			indexPaths.push(new IndexPath(element));
		});
		setSelectedDoorSeatsIndex(indexPaths);

		var emptySpaceIndexPaths=[];
		appStore.vehcleSeatLayout.emptySeatNumbers.forEach(element => {
			emptySpaceIndexPaths.push(new IndexPath(element));
		});
		setSelectedEmptySeatsIndex(emptySpaceIndexPaths);

		refRBSheetActions.current.open();
	};

	const onEditPress = async() => {
		setTitleErrorMessage("");
		setEdit(true);
		refRBSheetActions.current.close();
	};

	const onDeletePress = (): void => {
		refRBSheetDeleteConfirm.current.open()
	};

	

	const onUpdatePress = async() => {
		
		if(!isValidValues()) return;
		setSubmitting(true);
	
		const config: AxiosRequestConfig = {
			headers: {
				'Accept': 'application/json',
				'token': appStore.user.accessToken
			} as RawAxiosRequestHeaders,
		};


		try {
			
			const response: AxiosResponse = await client.put(`/vehicleSeatLayouts/`+selectedVehicleSeatLayoutId+`/edit`, appStore.vehcleSeatLayout, config);
			if(response.status == 200){
				setLoading(true);
				loadVehicleSeatLayouts();
				setEdit(false);
			}
			
			
		} catch(err) {
			console.log(err);
			Alert.alert("Could not save layout", "Please check your connection and try again.");
		} finally {
			setSubmitting(false);
		}

	}



	const onDeleteConfirmCancelPress = (): void => {
		refRBSheetDeleteConfirm.current.close()
	};

	
	const onDeleteConfirmPress = async() => {
		
		
		const config: AxiosRequestConfig = {
			headers: {
				'Accept': 'application/json',
				'token': appStore.user.accessToken
			} as RawAxiosRequestHeaders,
		};

		try {
			
			const response: AxiosResponse = await client.delete(`/vehicleSeatLayouts/`+selectedVehicleSeatLayoutId , config);
			if(response.status == 200){
				setLoading(true);
				loadVehicleSeatLayouts();
			}
			
			
		} catch(err) {
			console.log(err);
			Alert.alert("Could not delete layout", "Please check your connection and try again.");
		}
		refRBSheetDeleteConfirm.current?.close();
		refRBSheetActions.current?.close();
	}

	const onNoOfRowsSelect = (index): void => {
		console.log("Slected index:"+index);
		setNoOfRowSelectedIndex(index);
		appStore.vehcleSeatLayout.setNoOfRows(Number(rows[index-1].value));
	};

	const onNoOfColumnsLeftSelect = (index): void => {
		setNoOfColumnsLeftSelectedIndex(index);
		appStore.vehcleSeatLayout.setNoOfColumnsLeft(Number(columns[index-1].value));
	};

	const onNoOfColumnsRightSelect = (index): void => {
		setNoOfColumnsRightSelectedIndex(index);
		appStore.vehcleSeatLayout.setNoOfColumnsRight(Number(columns[index-1].value));
	};

	const onNoOfFoldableSeatsSelect = (index: IndexPath) => {
		setNoOfFoldableSeatsSelectedIndex(index);

		const selectedValue = foldableSeats[index.row].value;

		appStore.vehcleSeatLayout.setNoOfFoldableSeats(Number(selectedValue));
	};
/*
	 noOfRows: types.optional(types.number, 20),   // BOOKING, CONFIRMING, TRAVELLING, CANCELLED
	  columnOne: types.optional(types.number, 2),
	  columnTwo: types.optional(types.number, 2),
	  hasFrontRowPassengerSeat: types.optional(types.boolean, false),
	  noOfFoldableSeats: types.optional(types.number, 0),
	  doorSeatNumbers: types.array(types.number),
	  emptySeatNumbers: types.array(types.number)
	*/

	const getSeatAllocations = (): [] => {
		var selectedSeats=[];
		appStore.vehcleSeatLayout.doorSeatNumbers.forEach(seat => {
			console.log("door seat:"+seat);
			selectedSeats.push({seatNumber: seat, seatType: 'door'});
		});
		appStore.vehcleSeatLayout.emptySeatNumbers.forEach(seat => {
			console.log("empty seat:"+seat);
			selectedSeats.push({seatNumber: seat, seatType: 'emptySpace'});
		});

		return selectedSeats;
		
	};

	const onDoorSeatsSelect = (index: IndexPath) => {
		setSelectedDoorSeatsIndex(index as IndexPath[]);
		appStore.vehcleSeatLayout.setDoorSeatNumbers(index);
	};

	const onEmptySpaceSelect = (index: IndexPath) => {
		setSelectedEmptySeatsIndex(index as IndexPath[]);
		appStore.vehcleSeatLayout.setEmptySeatNumbers(index);
	};

	

	// }, [appStore.routeBus?.rotationPlans[route.params.rotationPlan_index]?.busAssigns?.length]); 

	if (loading) {
		return (
			<View style={styles.loadingBox}>
				<ActivityIndicator size="large" color={PRIMARY} />
				<RNText style={styles.loadingText}>Loading seat layouts…</RNText>
			</View>
		);
	}

	const onPhotosPress = (): void => {
		console.log("photos presses");
		setPhotosErrorMessage("");
	};

	function errorMessageHandler(value) {
		setPhotosErrorMessage(value);
	}

	
	const layout = appStore.vehcleSeatLayout;
	const capacity = getSeatLayoutCapacity(layout);
	const seatsLayoutKey = `${layout.noOfRows}-${layout.noOfColumnsLeft}-${layout.noOfColumnsRight}-${layout.noOfFoldableSeats}-${layout.doorSeatNumbers}-${layout.emptySeatNumbers}-${layout.hasFrontRowPassengerSeat}`;

	const renderSeatsLayout = () => (
		<SeatsLayout
			key={seatsLayoutKey}
			row={layout.noOfRows}
			hasFrontRowPassengerSeat={layout.hasFrontRowPassengerSeat}
			noOfFoldableSeats={layout.noOfFoldableSeats}
			layout={{ columnOne: layout.noOfColumnsLeft, columnTwo: layout.noOfColumnsRight}}
			selectedSeats={getSeatAllocations()}
			numberTextStyle={{ fontSize: 12 }}
			getBookedSeats={() => {}}/>
	);

	const renderSelectField = (label: string, children: React.ReactNode) => (
		<View style={styles.gridItem}>
			<RNText style={styles.fieldLabel}>{label}</RNText>
			{children}
		</View>
	);

	// One form for both adding and editing.
	const renderForm = (mode: "add" | "edit") => (
		<View style={styles.formCard}>
			<View style={styles.formHeader}>
				<View style={styles.formHeaderIcon}>
					<MaterialIcons name={mode === "add" ? "add" : "edit"} size={18} color={PRIMARY} />
				</View>
				<RNText style={styles.formTitle}>{mode === "add" ? "New seat layout" : "Edit seat layout"}</RNText>
				<TouchableOpacity
					style={styles.closeButton}
					onPress={mode === "add" ? onAddClosePress : onEditClosePress}
					hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
					accessibilityRole="button"
					accessibilityLabel="Close form">
					<MaterialIcons name="close" size={18} color={PRIMARY} />
				</TouchableOpacity>
			</View>

			{mode === "add" && (
				<View style={styles.field}>
					<RNText style={styles.fieldLabel}>Copy from an existing layout</RNText>
					<VehicleLayoutSuggestions updateParentSelectedDoorSeatsIndexState={setSelectedDoorSeatsIndex} updateParentSelectedEmptySeatsIndexState={setSelectedEmptySeatsIndex}/>
					<RNText style={styles.hintText}>Optional. Fills in the settings below.</RNText>
				</View>
			)}

			<View style={styles.field}>
				<RNText style={styles.fieldLabel}>Title <RNText style={styles.required}>*</RNText></RNText>
				<View style={[styles.inputWrap, titleFocus && styles.inputWrapFocused, !!titleErrorMessage && styles.inputWrapError]}>
					<MaterialIcons name="title" size={18} color={titleFocus ? PRIMARY : "#9CA3AF"} />
					<TextInput
						style={styles.input}
						placeholder="e.g. Rosa/Fuso bus, 29 seats"
						placeholderTextColor="#9CA3AF"
						selectionColor={PRIMARY}
						onFocus={() => setTitleFocus(true)}
						onBlur={() => setTitleFocus(false)}
						onChangeText={(text) => { layout.setTitle(text); if (titleErrorMessage) setTitleErrorMessage(""); }}
						value={layout.title}
						accessibilityLabel="Title"/>
				</View>
				{!!titleErrorMessage && <RNText style={styles.errorText}>{titleErrorMessage}</RNText>}
			</View>

			{mode === "edit" && (
				<View style={styles.field}>
					<RNText style={styles.fieldLabel}>Photos</RNText>
					<VehiclePhotosAddCard navigation={navigation} errorMessageHandler={errorMessageHandler} update={false} vehicleSeatLayoutId={selectedVehicleSeatLayoutId} loadVehicleSeatLayouts={loadVehicleSeatLayouts} />
					{!!photosErrorMessage && <RNText style={styles.errorText}>{photosErrorMessage}</RNText>}
				</View>
			)}

			<RNText style={styles.groupTitle}>Seating</RNText>
			<View style={styles.grid}>
				{renderSelectField("Rows",
					<Select
						value={layout.noOfRows}
						selectedIndex={noOfRowSelectedIndex}
						onSelect={(index: IndexPath) => onNoOfRowsSelect(index)}>
						{rows.map(renderOptionRows)}
					</Select>)}
				{renderSelectField("Foldable seats",
					<Select
						value={String(layout.noOfFoldableSeats)}
						selectedIndex={noOfFoldableSeatsSelectedIndex}
						onSelect={(index: IndexPath) => onNoOfFoldableSeatsSelect(index)}>
						{foldableSeats.map(renderOptionFoldableSeats)}
					</Select>)}
				{renderSelectField("Seats left of aisle",
					<Select
						value={layout.noOfColumnsLeft}
						selectedIndex={noOfColumnsLeftSelectedIndex}
						onSelect={(index: IndexPath) => onNoOfColumnsLeftSelect(index)}>
						{columns.map(renderOptionNoOfColumns)}
					</Select>)}
				{renderSelectField("Seats right of aisle",
					<Select
						value={layout.noOfColumnsRight}
						selectedIndex={noOfColumnsRightSelectedIndex}
						onSelect={(index: IndexPath) => onNoOfColumnsRightSelect(index)}>
						{columns.map(renderOptionNoOfColumns)}
					</Select>)}
			</View>

			<View style={styles.switchRow}>
				<View style={{ flex: 1 }}>
					<RNText style={styles.switchTitle}>Passenger seat next to driver</RNText>
					<RNText style={styles.hintText}>Front row seat beside the driver</RNText>
				</View>
				<Switch
					value={!!layout.hasFrontRowPassengerSeat}
					onValueChange={layout.setHasFrontRowPassengerSeat}
					trackColor={{ true: PRIMARY, false: "#E5E7EB" }}
					accessibilityLabel="Passenger seat next to driver"/>
			</View>

			<RNText style={styles.groupTitle}>Unavailable seats</RNText>
			<View style={styles.field}>
				<RNText style={styles.fieldLabel}>Door seat numbers</RNText>
				<Select
					multiSelect={true}
					placeholder="None"
					value={doorSeatsDisplayValue}
					selectedIndex={selectedDoorSeatsIndex}
					onSelect={(index) => onDoorSeatsSelect(index)}>
					{doorSeats.map((title, index) => (
						<SelectItem key={index} title={title} />
					))}
				</Select>
			</View>
			<View style={styles.field}>
				<RNText style={styles.fieldLabel}>Empty space seat numbers</RNText>
				<Select
					multiSelect={true}
					placeholder="None"
					value={emptySeatsDisplayValue}
					selectedIndex={selectedEmptySeatsIndex}
					onSelect={(index) => onEmptySpaceSelect(index)}>
					{emptySeats.map((title, index) => (
						<SelectItem key={index} title={title} />
					))}
				</Select>
			</View>

			<View style={styles.previewHeader}>
				<RNText style={styles.groupTitle}>Preview</RNText>
				<View style={styles.capacityPill}>
					<MaterialIcons name="event-seat" size={13} color="#047857" />
					<RNText style={styles.capacityPillText}>{capacity} bookable seats</RNText>
				</View>
			</View>
			<View style={styles.previewBox}>
				{renderSeatsLayout()}
			</View>

			<TouchableOpacity
				style={[styles.primaryButton, submitting && { opacity: 0.6 }]}
				onPress={mode === "add" ? onCreatePress : onUpdatePress}
				disabled={submitting}
				activeOpacity={0.85}
				accessibilityRole="button">
				{submitting ? (
					<ActivityIndicator size="small" color="#FFFFFF" />
				) : (
					<>
						<MaterialIcons name={mode === "add" ? "add" : "check"} size={20} color="#FFFFFF" />
						<RNText style={styles.primaryButtonText}>{mode === "add" ? "Create Layout" : "Save Changes"}</RNText>
					</>
				)}
			</TouchableOpacity>
		</View>
	);

	const renderLayoutCard = (item: any, index: number) => {
		const itemCapacity = getSeatLayoutCapacity(item);
		const left = Number(item.noOfColumnsLeft) || 0;
		const right = Number(item.noOfColumnsRight) || 0;
		const rowCount = Number(item.noOfRows) || 0;
		const foldable = Number(item.noOfFoldableSeats) || 0;
		const doors: number[] = item.doorSeatNumbers || [];
		const hasFront = String(item.hasFrontRowPassengerSeat).toLowerCase() === "true";
		const photoUrl = BASE_URL + "/vehicleSeatLayouts/" + item.id + "/photos";
		const showPhoto = !!item.id && !failedPhotos.includes(item.id);
		const selected = selectedVehicleSeatLayoutIndex === index;
		return (
			<TouchableOpacity
				key={item.id || index}
				style={[styles.card, selected && styles.cardSelected]}
				onPress={() => onVehicleSeatLayoutViewPress(item, index)}
				onLongPress={() => onVehicleSeatLayoutPress(item, index)}
				delayLongPress={300}
				activeOpacity={0.88}
				accessibilityRole="button"
				accessibilityLabel={`${item.title}, ${itemCapacity} seats. Tap to preview.`}>
				<View style={styles.thumb}>
					{showPhoto ? (
						<Image
							source={photoUrl}
							style={styles.thumbImage}
							contentFit="contain"
							transition={150}
							onError={() => setFailedPhotos(prev => prev.includes(item.id) ? prev : [...prev, item.id])}/>
					) : (
						<MaterialIcons name="directions-bus" size={30} color="#A5B4FC" />
					)}
				</View>
				<View style={styles.cardBody}>
					<RNText style={styles.cardTitle} numberOfLines={2}>{item.title || "Untitled layout"}</RNText>
					<View style={styles.metaRow}>
						<View style={styles.capacityPill}>
							<MaterialIcons name="event-seat" size={12} color="#047857" />
							<RNText style={styles.capacityPillText}>{itemCapacity} seats</RNText>
						</View>
						{rowCount > 0 && <RNText style={styles.metaText}>{left}+{right} · {rowCount} rows</RNText>}
					</View>
					{(hasFront || foldable > 0 || doors.length > 0) && (
						<View style={styles.tagRow}>
							{hasFront && <View style={styles.tag}><RNText style={styles.tagText}>Front seat</RNText></View>}
							{foldable > 0 && <View style={styles.tag}><RNText style={styles.tagText}>{foldable} foldable</RNText></View>}
							{doors.length > 0 && <View style={styles.tag}><RNText style={styles.tagText}>Door {doors.join(", ")}</RNText></View>}
						</View>
					)}
					{!!(item.id || item._id) && (
						<TouchableOpacity
							style={styles.vehiclesButton}
							onPress={() => navigation.navigate("SeatLayoutVehicles", { id: item.id || item._id, title: item.title || "Vehicles" })}
							hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
							activeOpacity={0.8}
							accessibilityRole="button"
							accessibilityLabel={`Vehicles with ${item.title || "this layout"}`}>
							<MaterialIcons name="airport-shuttle" size={14} color={PRIMARY} />
							<RNText style={styles.vehiclesButtonText}>Vehicles</RNText>
						</TouchableOpacity>
					)}
				</View>
				<TouchableOpacity
					style={styles.moreButton}
					onPress={() => onVehicleSeatLayoutPress(item, index)}
					hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
					accessibilityRole="button"
					accessibilityLabel={`More actions for ${item.title}`}>
					<MaterialIcons name="more-vert" size={22} color="#6B7280" />
				</TouchableOpacity>
			</TouchableOpacity>
		);
	};

	return (
		
		<GestureHandlerRootView style={styles.container}>
		<ScrollView style={styles.container} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">

			{add && !edit && renderForm("add")}
			{edit && renderForm("edit")}

			{!add && !edit && vehicleSeatLayouts?.length > 0 && (
				<View style={styles.listHeader}>
					<RNText style={styles.listHeaderText}>{vehicleSeatLayouts.length} {vehicleSeatLayouts.length === 1 ? "layout" : "layouts"}</RNText>
					<RNText style={styles.listHeaderHint}>Tap to preview · ⋮ for actions</RNText>
				</View>
			)}

			{vehicleSeatLayouts?.map(renderLayoutCard)}

			{!add && !edit && (!vehicleSeatLayouts || vehicleSeatLayouts.length === 0) && (
				<View style={styles.emptyState}>
					<View style={styles.emptyIcon}>
						<MaterialIcons name="event-seat" size={40} color={PRIMARY} />
					</View>
					<RNText style={styles.emptyTitle}>No seat layouts yet</RNText>
					<RNText style={styles.emptySubtitle}>Tap the + button above to create your first layout.</RNText>
				</View>
			)}

			<RBSheet ref={refRBSheetActions} draggable dragOnContent height={230} customStyles={{ container: styles.sheet }}>
				<View style={styles.sheetBody}>
					<RNText style={styles.sheetTitle} numberOfLines={1}>{layout.title || "Seat layout"}</RNText>
					<TouchableOpacity style={styles.sheetRow} onPress={() => onEditPress()} activeOpacity={0.8} accessibilityRole="button">
						<View style={[styles.sheetIcon, { backgroundColor: "#EEF2FF" }]}>
							<MaterialIcons name="edit" size={18} color={PRIMARY} />
						</View>
						<RNText style={styles.sheetRowText}>Edit layout</RNText>
						<MaterialIcons name="chevron-right" size={22} color="#9CA3AF" />
					</TouchableOpacity>
					<TouchableOpacity style={styles.sheetRow} onPress={() => onDeletePress()} activeOpacity={0.8} accessibilityRole="button">
						<View style={[styles.sheetIcon, { backgroundColor: "#FEF2F2" }]}>
							<MaterialIcons name="delete-outline" size={18} color="#DC2626" />
						</View>
						<RNText style={[styles.sheetRowText, { color: "#DC2626" }]}>Delete layout</RNText>
						<MaterialIcons name="chevron-right" size={22} color="#9CA3AF" />
					</TouchableOpacity>
				</View>
				<RBSheet draggable dragOnContent key="seatLayoutDeleteConfirm" ref={refRBSheetDeleteConfirm} height={290} customStyles={{ container: styles.sheet }}>
					<View style={styles.sheetBody}>
						<View style={styles.confirmIcon}>
							<MaterialIcons name="warning-amber" size={28} color="#DC2626" />
						</View>
						<RNText style={styles.confirmTitle}>Delete {layout.title || "this layout"}?</RNText>
						<RNText style={styles.confirmText}>This seat layout will be removed permanently. This can't be undone.</RNText>
						<View style={styles.confirmActions}>
							<TouchableOpacity style={styles.confirmCancel} onPress={() => onDeleteConfirmCancelPress()} activeOpacity={0.8} accessibilityRole="button">
								<RNText style={styles.confirmCancelText}>Cancel</RNText>
							</TouchableOpacity>
							<TouchableOpacity style={styles.confirmDelete} onPress={() => onDeleteConfirmPress()} activeOpacity={0.85} accessibilityRole="button">
								<MaterialIcons name="delete-outline" size={18} color="#FFFFFF" />
								<RNText style={styles.confirmDeleteText}>Delete</RNText>
							</TouchableOpacity>
						</View>
					</View>
				</RBSheet>
			</RBSheet>
			</ScrollView>

			{enableStoppingBottom && (
			<BottomSheet
					ref={bottomSheetViewSeatLayoutRef}
					enablePanDownToClose={true}
					maxDynamicContentSize={height*0.8}
					onClose={() => setEnableStoppingBottom(false)}
					backgroundStyle={styles.previewSheet}
					handleIndicatorStyle={{ backgroundColor: "#C7D2FE", width: 44 }}>
					<BottomSheetScrollView
					  contentContainerStyle={styles.contentContainerStyle}
					  enableFooterMarginAdjustment={true}>
						<RNText style={styles.previewSheetTitle} numberOfLines={2}>{layout.title}</RNText>
						<View style={styles.previewSheetMeta}>
							<View style={styles.capacityPill}>
								<MaterialIcons name="event-seat" size={13} color="#047857" />
								<RNText style={styles.capacityPillText}>{capacity} bookable seats</RNText>
							</View>
							<RNText style={styles.metaText}>{layout.noOfColumnsLeft}+{layout.noOfColumnsRight} · {layout.noOfRows} rows</RNText>
						</View>
						{renderSeatsLayout()}
					</BottomSheetScrollView>
				  </BottomSheet>
			)}
			
		</GestureHandlerRootView>
	);
}));

const PRIMARY = "#4F46E5";

const styles = StyleSheet.create({
	container: {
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
		backgroundColor: "#F5F7FF",
	},
	loadingText: {
		marginTop: 10,
		color: "#6B7280",
		fontSize: 14,
	},
	contentContainerStyle: {
		paddingTop: 4,
		paddingHorizontal: 20,
		paddingBottom: 32,
	},

	// List
	listHeader: {
		flexDirection: "row",
		alignItems: "baseline",
		justifyContent: "space-between",
		marginBottom: 2,
		marginHorizontal: 4,
	},
	listHeaderText: {
		fontSize: 12,
		fontWeight: "800",
		color: "#6B7280",
		textTransform: "uppercase",
		letterSpacing: 0.6,
	},
	listHeaderHint: {
		fontSize: 12,
		color: "#9CA3AF",
	},
	card: {
		flexDirection: "row",
		alignItems: "center",
		backgroundColor: "#FFFFFF",
		borderRadius: 18,
		borderWidth: 1,
		borderColor: "transparent",
		padding: 12,
		marginTop: 10,
		shadowColor: "#312E81",
		shadowOffset: { width: 0, height: 4 },
		shadowOpacity: 0.08,
		shadowRadius: 10,
		elevation: 3,
	},
	cardSelected: {
		borderColor: "#C7D2FE",
		backgroundColor: "#FAFBFF",
	},
	thumb: {
		width: 72,
		height: 72,
		borderRadius: 14,
		backgroundColor: "#F5F7FF",
		borderWidth: 1,
		borderColor: "#E0E7FF",
		alignItems: "center",
		justifyContent: "center",
		overflow: "hidden",
		marginRight: 12,
	},
	thumbImage: {
		width: 66,
		height: 66,
	},
	cardBody: {
		flex: 1,
	},
	cardTitle: {
		fontSize: 15,
		fontWeight: "800",
		color: "#111827",
	},
	metaRow: {
		flexDirection: "row",
		alignItems: "center",
		marginTop: 6,
	},
	metaText: {
		fontSize: 12,
		color: "#6B7280",
		marginLeft: 8,
	},
	capacityPill: {
		flexDirection: "row",
		alignItems: "center",
		backgroundColor: "#ECFDF5",
		borderColor: "#A7F3D0",
		borderWidth: 1,
		borderRadius: 10,
		paddingHorizontal: 7,
		paddingVertical: 2,
	},
	capacityPillText: {
		marginLeft: 3,
		fontSize: 11,
		fontWeight: "800",
		color: "#047857",
	},
	tagRow: {
		flexDirection: "row",
		flexWrap: "wrap",
		marginTop: 6,
	},
	vehiclesButton: {
		flexDirection: "row",
		alignItems: "center",
		alignSelf: "flex-start",
		gap: 4,
		marginTop: 8,
		paddingHorizontal: 10,
		paddingVertical: 5,
		borderRadius: 999,
		backgroundColor: "#EEF2FF",
		borderWidth: 1,
		borderColor: "#C7D2FE",
	},
	vehiclesButtonText: {
		fontSize: 12,
		fontWeight: "800",
		color: PRIMARY,
	},
	tag: {
		backgroundColor: "#F3F4F6",
		borderRadius: 8,
		paddingHorizontal: 7,
		paddingVertical: 2,
		marginRight: 5,
		marginBottom: 3,
	},
	tagText: {
		fontSize: 11,
		fontWeight: "600",
		color: "#4B5563",
	},
	moreButton: {
		width: 36,
		height: 36,
		borderRadius: 18,
		alignItems: "center",
		justifyContent: "center",
	},

	// Form
	formCard: {
		backgroundColor: "#FFFFFF",
		borderRadius: 20,
		padding: 16,
		marginBottom: 16,
		shadowColor: "#312E81",
		shadowOffset: { width: 0, height: 6 },
		shadowOpacity: 0.1,
		shadowRadius: 14,
		elevation: 5,
	},
	formHeader: {
		flexDirection: "row",
		alignItems: "center",
		marginBottom: 6,
	},
	formHeaderIcon: {
		width: 32,
		height: 32,
		borderRadius: 10,
		backgroundColor: "#EEF2FF",
		alignItems: "center",
		justifyContent: "center",
		marginRight: 10,
	},
	formTitle: {
		flex: 1,
		fontSize: 17,
		fontWeight: "800",
		color: "#1E1B4B",
	},
	closeButton: {
		width: 30,
		height: 30,
		borderRadius: 15,
		backgroundColor: "#EEF2FF",
		alignItems: "center",
		justifyContent: "center",
	},
	groupTitle: {
		fontSize: 12,
		fontWeight: "800",
		color: "#6B7280",
		textTransform: "uppercase",
		letterSpacing: 0.6,
		marginTop: 16,
		marginBottom: 4,
	},
	field: {
		marginTop: 10,
	},
	fieldLabel: {
		fontSize: 13,
		fontWeight: "700",
		color: "#374151",
		marginBottom: 6,
	},
	required: {
		color: "#DC2626",
	},
	hintText: {
		fontSize: 12,
		color: "#9CA3AF",
		marginTop: 3,
	},
	errorText: {
		fontSize: 12,
		fontWeight: "600",
		color: "#B91C1C",
		marginTop: 4,
	},
	inputWrap: {
		flexDirection: "row",
		alignItems: "center",
		borderWidth: 1,
		borderColor: "#E5E7EB",
		borderRadius: 12,
		backgroundColor: "#F9FAFB",
		paddingHorizontal: 12,
		minHeight: 48,
	},
	inputWrapFocused: {
		borderColor: PRIMARY,
		backgroundColor: "#FFFFFF",
	},
	inputWrapError: {
		borderColor: "#FCA5A5",
		backgroundColor: "#FEF2F2",
	},
	input: {
		flex: 1,
		fontSize: 16,
		color: "#111827",
		marginLeft: 8,
		paddingVertical: 10,
	},
	grid: {
		flexDirection: "row",
		flexWrap: "wrap",
		marginHorizontal: -5,
	},
	gridItem: {
		width: "50%",
		paddingHorizontal: 5,
		marginTop: 10,
	},
	switchRow: {
		flexDirection: "row",
		alignItems: "center",
		marginTop: 14,
		padding: 12,
		borderRadius: 12,
		backgroundColor: "#F8FAFF",
	},
	switchTitle: {
		fontSize: 14,
		fontWeight: "700",
		color: "#1F2937",
	},
	previewHeader: {
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "space-between",
		marginTop: 6,
	},
	previewBox: {
		marginTop: 8,
		borderRadius: 14,
		borderWidth: 1,
		borderColor: "#EEF2FF",
		backgroundColor: "#FAFBFF",
		paddingVertical: 8,
	},
	primaryButton: {
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "center",
		minHeight: 50,
		borderRadius: 14,
		backgroundColor: PRIMARY,
		marginTop: 16,
	},
	primaryButtonText: {
		color: "#FFFFFF",
		fontSize: 16,
		fontWeight: "700",
		marginLeft: 8,
	},

	// Empty
	emptyState: {
		alignItems: "center",
		paddingVertical: 50,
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

	// Preview bottom sheet
	previewSheet: {
		borderTopLeftRadius: 22,
		borderTopRightRadius: 22,
	},
	previewSheetTitle: {
		fontSize: 18,
		fontWeight: "800",
		color: "#111827",
		textAlign: "center",
	},
	previewSheetMeta: {
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "center",
		marginTop: 8,
		marginBottom: 6,
	},

	// Action sheets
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
		marginBottom: 12,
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
