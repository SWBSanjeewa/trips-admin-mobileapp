import { Button, Card, Text, Select, IndexPath, SelectItem, Input } from "@ui-kitten/components";
import React,{useEffect, useState, useRef} from "react";
import { StyleSheet, View, Pressable, TextInput,ScrollView, ActivityIndicator, TouchableOpacity, Alert, Text as RNText} from "react-native";
import { useFocusEffect, useRoute } from '@react-navigation/native';
import AppStore from "../../../store/AppStore";
import { observer, inject} from "mobx-react";
import { useStore } from "mobx-store-provider";
import { runInAction, toJS } from "mobx";
import {
	MaterialIcons as MDIcon,
	Entypo as Entypo,
} from '@expo/vector-icons';
import FontAwesome5 from '@expo/vector-icons/FontAwesome5';

import DateTimePickerModal from "react-native-modal-datetime-picker";

import axios, { AxiosResponse, AxiosRequestConfig, RawAxiosRequestHeaders } from 'axios';

import {routeTypes, routeBusTypes, vehcileTypes, getVehicleColor, tourTags}  from "../../../app/routes-common";


import { VehicleLayoutSuggestions}  from "./extra/vehicle-layout-auto-suggestions";
import { SeatSlider } from "./extra/seat-slider";
import { ScheduleDeadline, SchedulePart, useScheduleAutosave } from "./extra/use-schedule-autosave";
import { getSeatLayoutCapacity } from "../../../app/seat-layout-capacity";
import { scheduleTimesProblem } from "../../../app/schedule-format";
import { format } from "date-fns/format";
import { addDays } from "date-fns/addDays";
import { parseISO } from "date-fns/parseISO";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BASE_URL } from "../../../config";


const TourScheduleAdd = ({ navigation }): React.ReactElement => {

	const refAutoComplete = useRef(null);

	const GOOGLE_GEO_API_KEY="AIzaSyDmFlx79dIq9lzTupQGttpE8m8eQ5ZS5yA"

	const appStore = useStore(AppStore);
	const insets = useSafeAreaInsets();

	const [loading, setLoading] = useState(true);

	// The form is prefilled from the store; in edit mode the schedule was loaded into it before navigating here.
	const scheduleDate: string = appStore.tourSchedule.startDate || "";

	const route = useRoute<any>();
	const editingId: string = route.params?.id || "";
	const isEdit = !!editingId;

	const client = axios.create({
		baseURL: BASE_URL
	});

	const [remarksFocus, setRemarksFocus] = React.useState<boolean>(false);


	
	const [descriptionFocus, setDescriptionFocus] = React.useState<boolean>(false);

	const [noOfSeatsFocus, setNoOfSeatsFocus] = React.useState<boolean>(false);
	
	const [isDatePickerVisible, setDatePickerVisibility] = useState(false);

	const [selectedIndex, setSelectedIndex] = React.useState<IndexPath | IndexPath[]>(new IndexPath(0));
	const vehcileType = vehcileTypes[selectedIndex.row];

	


	const [selectedStopping, setSelectedStopping] = React.useState<string>("");

	const days = Array.from({ length: 10 }, (_, i) => ({
		key: (i + 1).toString(),
		value: `${i + 1}`
	}));

	const [selectedDaysIndex, setSelectedDaysIndex] = React.useState<IndexPath | IndexPath[]>(new IndexPath(0));
	const selectedDays = days[selectedDaysIndex.row];

	const [remarks, setRemarks] = React.useState<string>("");

	const [submitting, setSubmitting] = React.useState<boolean>(false);

	const [priceFocus, setPriceFocus] = React.useState<boolean>(false);
	const [priceText, setPriceText] = React.useState<string>(appStore.tourSchedule.price ? String(appStore.tourSchedule.price) : "");

	// Seat count of the selected vehicle seat layout; 0 until a layout is chosen.
	const [seatCapacity, setSeatCapacity] = React.useState<number>(0);

	// Edit mode: load the schedule's seat layout so the picker and seat limits are prefilled.
	const [initialLayout, setInitialLayout] = React.useState<any>(null);
	const [layoutReady, setLayoutReady] = React.useState<boolean>(!isEdit);

	// Edit mode: every change saves as it is made. The saved layout comes back when a new one is refused.
	const savedLayout = useRef<any>(null);
	const chosenLayout = useRef<any>(null);
	const [layoutPickerResets, setLayoutPickerResets] = React.useState<number>(0);
	const showSavedLayout = () => {
		chosenLayout.current = null;
		setInitialLayout(savedLayout.current);
		setSeatCapacity(getSeatLayoutCapacity(savedLayout.current));
		setLayoutPickerResets((n) => n + 1);
	};
	const { states: saveStates, save: savePart } = useScheduleAutosave(editingId, {
		onSaved: (part) => {
			if (part !== "seats" || !chosenLayout.current) return;
			savedLayout.current = chosenLayout.current;
			chosenLayout.current = null;
		},
		onReverted: (part) => { if (part === "seats") showSavedLayout(); },
	});
	// The layout and its seat limits change together. Clearing the field only starts a new search:
	// a schedule always keeps a layout, so nothing changes until another one is chosen.
	const onLayoutChange = (id: string, layout: any): void => {
		if (!id) return;
		const capacity = getSeatLayoutCapacity(layout);
		if (!capacity) {
			Alert.alert("Could not load this seat layout", "Please check your connection and choose it again.");
			showSavedLayout();
			return;
		}
		chosenLayout.current = layout;
		setSeatCapacity(capacity);
		runInAction(() => {
			appStore.tourSchedule.setVehicleSeatLayoutId(id);
			appStore.tourSchedule.setMinimumSeats(Math.min(appStore.tourSchedule.minimumSeats, capacity));
			appStore.tourSchedule.setMaximumSeats(capacity);
		});
	};
	// Seats already booked can't be taken off sale.
	const bookedSeats: number = isEdit
		? appStore.tourSchedules.tourSchedules.find((s: any) => s.id === editingId)?.bookedSeats || 0
		: 0;
	useEffect(() => {
		if (!isEdit) return;
		const layoutId = appStore.tourSchedule.vehicleSeatLayoutId;
		if (!layoutId) { setLayoutReady(true); return; }
		const config: AxiosRequestConfig = {
			headers: { 'Accept': 'application/json', 'token': appStore.user.accessToken } as RawAxiosRequestHeaders,
		};
		// Servers without GET /vehicleSeatLayouts/:id answer 404, so fall back to the full list and pick it out.
		const fetchLayout = async (): Promise<any> => {
			try {
				const response: AxiosResponse = await client.get(`/vehicleSeatLayouts/` + layoutId, config);
				if (response.data && response.data.id) return response.data;
			} catch (err) {
				console.log(err);
			}
			try {
				const response: AxiosResponse = await client.get(`/vehicleSeatLayouts/getAll`, config);
				if (Array.isArray(response.data)) {
					return response.data.find((layout: any) => layout && layout.id === layoutId) || null;
				}
			} catch (err) {
				console.log(err);
			}
			return null;
		};
		const loadLayout = async () => {
			const layout = await fetchLayout();
			savedLayout.current = layout || { id: layoutId, title: "Current seat layout" };
			if (layout) {
				setInitialLayout(layout);
				setSeatCapacity(getSeatLayoutCapacity(layout));
			} else {
				// Keep the saved id so saving doesn't drop it, and show something in the picker.
				setInitialLayout({ id: layoutId, title: "Current seat layout" });
			}
			setLayoutReady(true);
		};
		loadLayout();
	}, []);

	const formatAmount = (amount: number): string => {
		const [whole, cents] = amount.toFixed(2).split(".");
		return whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",") + "." + cents;
	};
	const totalPrice = appStore.tourSchedule.price;
	const minSeats = appStore.tourSchedule.minimumSeats;
	const maxSeats = appStore.tourSchedule.maximumSeats;



	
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

	const onPriceChange = (value: string): void => {
		// Digits and a single decimal point only.
		const cleaned = value.replace(/[^0-9.]/g, "").replace(/(\..*)\./g, "$1");
		setPriceText(cleaned);
		appStore.tourSchedule.setPrice(cleaned);
	};

	const onSeatCapacityChange = React.useCallback((capacity: number): void => {
		setSeatCapacity(capacity);
		appStore.tourSchedule.setMinimumSeats(0);
		appStore.tourSchedule.setMaximumSeats(capacity);
	}, []);

	// Keep minimum <= maximum: moving one slider past the other pushes it along.
	const onMinimumSeatsChange = (value: number): void => {
		appStore.tourSchedule.setMinimumSeats(value);
		if (value > appStore.tourSchedule.maximumSeats) appStore.tourSchedule.setMaximumSeats(value);
	};

	const onMaximumSeatsChange = (value: number): void => {
		appStore.tourSchedule.setMaximumSeats(value);
		if (value < appStore.tourSchedule.minimumSeats) appStore.tourSchedule.setMinimumSeats(value);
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
		
		const missing: string[] = [];
		if(!appStore.tourSchedule.startDate) missing.push("date");
		if(!appStore.tourSchedule.startTime) missing.push("time");
		if(!appStore.tourSchedule.vehicleSeatLayoutId) missing.push("seat layout");
		if(missing.length > 0){
			Alert.alert("Missing details", "Please select the " + missing.join(", ") + ".");
			return false;
		}

		const unfinished = deadlines.find(({ field }) => unfinishedDeadlines[field]);
		if(unfinished){
			Alert.alert("Missing details", `Please select both the date and the time of "${unfinished.label}", or clear it.`);
			return false;
		}

		// Worked out again: time has passed since the page was drawn.
		const problem = scheduleTimesProblem(appStore.tourSchedule, { future: ["bookingStartTime", "bookingConfirmStartTime", "tourConfirmEndTime", "departure"] });
		if(problem){
			Alert.alert("Check the times", problem);
			return false;
		}

		if(appStore.tourSchedule.minimumSeats > appStore.tourSchedule.maximumSeats){
			Alert.alert("Invalid seats", "Minimum seats cannot be more than maximum seats.");
			return false;
		}

		if(appStore.tour.photos && appStore.tour.photos.length == 0){
			Alert.alert("Missing photos", "Add at least one photo to the tour before scheduling it.");
			return false;
		}

		return true;
		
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
		  setSubmitting(true);
		  try {
			  
			  if(isValidValues()){
				const response: AxiosResponse = await client.post(`/tourSchedules/create`, appStore.tourSchedule , config);
				console.log(response.status);
				appStore.bus.reset();
				appStore.tourSchedule.reset();
				// Back to the schedules screen; it reloads its list when it regains focus.
				if (navigation.canGoBack()) {
					navigation.goBack();
				} else {
					navigation.navigate("TourSchedules", {id: appStore.tour.id});
				}
			  }
			  
		  } catch(err: any) {
			console.log(err);
			Alert.alert("Could not create schedule", err?.response?.data?.message || "Please check your connection and try again.");
		  } finally {
			setSubmitting(false);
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
	
				
			};

	const handleStartTimeConfirm = (date) => {	
			setStartTimePickerVisibility(false);
			
			console.warn("A date has been actualDate: ", date);
			console.warn("A date has been actualDate: ", format(date, 'p'));
			
			appStore.tourSchedule.setStartTime(format(date, 'HH:mm'));
	};

	// Booking and confirmation times: a date and time each, all optional.
	const [pickingDeadline, setPickingDeadline] = useState<{ field: ScheduleDeadline; kind: "date" | "time" } | null>(null);
	// A date or time chosen while the other is still missing. The store only gets the two together.
	const [unfinishedDeadlines, setUnfinishedDeadlines] = useState<Partial<Record<ScheduleDeadline, { date: string; time: string }>>>({});
	const deadlineParts = (field: ScheduleDeadline): { date: string; time: string } => {
		const [date = "", time = ""] = (appStore.tourSchedule[field] || "").split("T");
		return unfinishedDeadlines[field] || { date, time };
	};
	const setDeadline = (field: ScheduleDeadline, date: string, time: string): void => {
		const unfinished = !date !== !time;
		setUnfinishedDeadlines((prev) => ({ ...prev, [field]: unfinished ? { date, time } : undefined }));
		if (unfinished) return;
		const value = date ? `${date}T${time}` : "";
		if (field === "bookingStartTime") appStore.tourSchedule.setBookingStartTime(value);
		else if (field === "bookingConfirmStartTime") appStore.tourSchedule.setBookingConfirmStartTime(value);
		else appStore.tourSchedule.setTourConfirmEndTime(value);
	};
	const onDeadlineConfirm = (picked: Date): void => {
		if (!pickingDeadline) return;
		const { field, kind } = pickingDeadline;
		const { date, time } = deadlineParts(field);
		setPickingDeadline(null);
		if (kind === "date") setDeadline(field, format(picked, "yyyy-MM-dd"), time);
		else setDeadline(field, date, format(picked, "HH:mm"));
	};
	// Where the picker opens: at what was chosen before, otherwise now.
	const deadlinePickerDate = (): Date => {
		if (!pickingDeadline) return defaultDate;
		const { date, time } = deadlineParts(pickingDeadline.field);
		if (pickingDeadline.kind === "date") return date ? parseISO(date) : defaultDate;
		return time ? parseISO(`${format(defaultDate, "yyyy-MM-dd")}T${time}`) : defaultDate;
	};
	const deadlines: { field: ScheduleDeadline; label: string; helper: string; value: string }[] = [
		{ field: "bookingStartTime", label: "Booking starts", helper: "Booking opens by itself at this time.", value: appStore.tourSchedule.bookingStartTime },
		{ field: "bookingConfirmStartTime", label: "Booking confirmation starts", helper: "When bookings start being confirmed.", value: appStore.tourSchedule.bookingConfirmStartTime },
		{ field: "tourConfirmEndTime", label: "Tour confirmation ends", helper: "The last moment to confirm that the tour will run.", value: appStore.tourSchedule.tourConfirmEndTime },
	];
	// Edit Schedule may hold times that have passed since; a new schedule can't.
	const timesProblem: string = scheduleTimesProblem(appStore.tourSchedule, isEdit ? {} : {
		future: ["bookingStartTime", "bookingConfirmStartTime", "tourConfirmEndTime", "departure"],
	});

	const updateTagsSelected = async() => {
		appStore.tourSchedule.setTags([]);
		selectedTagsIndex.forEach((index) => {
			appStore.tourSchedule.addTag(tourTags[index.row].value);
		});
		console.log("Tags:"+JSON.stringify(toJS(appStore.tour.tags)));

		

	};

	const onComfortClassSelect = (name: string): void => {
		appStore.tourSchedule.setComfortClass(appStore.tourSchedule.comfortClass === name ? "" : name);
	};
	
	
	
	const scheduleTags: string[] = appStore.tourSchedule.tags.slice();

	const onTagToggle = (tag: string): void => {
		if (scheduleTags.includes(tag)) {
			appStore.tourSchedule.setTags(scheduleTags.filter(t => t !== tag));
		} else {
			appStore.tourSchedule.addTag(tag);
		}
	};

	const MAX_DAYS = days.length;
	const durationDays = Math.min(Math.max(Number(appStore.tourSchedule.noOfDays) || 1, 1), MAX_DAYS);
	const onDurationChange = (next: number): void => {
		const value = Math.min(Math.max(next, 1), MAX_DAYS);
		appStore.tourSchedule.setNoOfDays(String(value));
		setSelectedDaysIndex(new IndexPath(value - 1));
	};
	const tripEndDate = (): string => {
		if (!scheduleDate) return "";
		const [y, m, d] = scheduleDate.split("-").map(Number);
		return format(addDays(new Date(y, m - 1, d), durationDays - 1), "EEE, d MMM");
	};

	const formatDisplayDate = (value: string): string => {
		if (!value) return "";
		const [y, m, d] = value.split("-").map(Number);
		return format(new Date(y, m - 1, d), "EEE, d MMM yyyy");
	};

	const formatDisplayTime = (value: string): string => {
		if (!value) return "";
		const [h, min] = value.split(":").map(Number);
		const date = new Date();
		date.setHours(h, min, 0, 0);
		return format(date, "h:mm a");
	};

	const SectionHeader = ({ icon, title, subtitle }: { icon: any; title: string; subtitle?: string }) => (
		<View style={styles.sectionHeader}>
			<View style={styles.sectionIcon}>
				<MDIcon name={icon} size={18} color={PRIMARY} />
			</View>
			<View style={{ flex: 1 }}>
				<RNText style={styles.sectionTitle}>{title}</RNText>
				{!!subtitle && <RNText style={styles.sectionSubtitle}>{subtitle}</RNText>}
			</View>
		</View>
	);

	const renderSaveState = (part?: SchedulePart) => {
		const state = part && saveStates[part];
		if (state === "saving") return <ActivityIndicator size="small" color={PRIMARY} style={styles.savingIcon} />;
		if (state === "saved") return (
			<View style={styles.savedBadge}>
				<MDIcon name="check" size={12} color="#047857" />
				<RNText style={styles.savedText}>Saved</RNText>
			</View>
		);
		if (state === "failed") return (
			<TouchableOpacity style={styles.retryBadge} onPress={() => savePart(part!)} hitSlop={10} accessibilityRole="button">
				<MDIcon name="refresh" size={12} color="#DC2626" />
				<RNText style={styles.retryText}>Not saved. Retry</RNText>
			</TouchableOpacity>
		);
		return null;
	};

	const FieldLabel = ({ children, required, part }: { children: string; required?: boolean; part?: SchedulePart }) => (
		<View style={styles.labelRow}>
			<RNText style={styles.fieldLabel}>
				{children}{required && <RNText style={styles.required}> *</RNText>}
			</RNText>
			{renderSaveState(part)}
		</View>
	);

	const PickerField = ({ icon, value, placeholder, onPress }: { icon: any; value: string; placeholder: string; onPress: () => void }) => (
		<TouchableOpacity style={styles.pickerField} onPress={onPress} activeOpacity={0.7}>
			<MDIcon name={icon} size={20} color={value ? PRIMARY : MUTED} />
			<RNText style={[styles.pickerText, !value && styles.placeholderText]} numberOfLines={1}>
				{value || placeholder}
			</RNText>
			<MDIcon name="keyboard-arrow-down" size={20} color={MUTED} />
		</TouchableOpacity>
	);

	return (
		<View style={styles.screen}>
		<ScrollView keyboardShouldPersistTaps='handled' contentContainerStyle={[styles.scrollContent, isEdit && { paddingBottom: 32 + insets.bottom }]}>

			{isEdit ? (
				<View style={styles.autosave}>
					<MDIcon name="cloud-done" size={14} color="#6B7280" />
					<RNText style={styles.autosaveText}>Changes save as you make them</RNText>
				</View>
			) : null}

			<View style={styles.card}>
				<SectionHeader icon="event" title="Departure" subtitle="When does this tour start?" />

				<View style={styles.row}>
					<View style={[styles.field, styles.rowItem]}>
						<FieldLabel required part="startDate">Date</FieldLabel>
						<PickerField icon="calendar-today" value={formatDisplayDate(scheduleDate)} placeholder="Select date" onPress={onAddPress} />
					</View>
					<View style={[styles.field, styles.rowItem]}>
						<FieldLabel required part="startTime">Time</FieldLabel>
						<PickerField icon="schedule" value={formatDisplayTime(appStore.tourSchedule.startTime)} placeholder="Select time" onPress={() => setStartTimePickerVisibility(true)} />
					</View>
				</View>

				<View style={[styles.field, styles.lastField]}>
					<FieldLabel part="noOfDays">Duration</FieldLabel>
					<View style={styles.durationCard}>
						<TouchableOpacity
							style={[styles.stepButton, durationDays <= 1 && styles.stepButtonDisabled]}
							onPress={() => onDurationChange(durationDays - 1)}
							disabled={durationDays <= 1}
							activeOpacity={0.7}
							accessibilityRole="button"
							accessibilityLabel="Decrease duration">
							<MDIcon name="remove" size={22} color={durationDays <= 1 ? "#C7CBD4" : PRIMARY} />
						</TouchableOpacity>

						<View style={styles.durationValueWrap} accessible accessibilityLabel={`${durationDays} ${durationDays === 1 ? "day" : "days"}`}>
							<RNText style={styles.durationValue}>{durationDays}</RNText>
							<RNText style={styles.durationUnit}>{durationDays === 1 ? "day" : "days"}</RNText>
						</View>

						<TouchableOpacity
							style={[styles.stepButton, durationDays >= MAX_DAYS && styles.stepButtonDisabled]}
							onPress={() => onDurationChange(durationDays + 1)}
							disabled={durationDays >= MAX_DAYS}
							activeOpacity={0.7}
							accessibilityRole="button"
							accessibilityLabel="Increase duration">
							<MDIcon name="add" size={22} color={durationDays >= MAX_DAYS ? "#C7CBD4" : PRIMARY} />
						</TouchableOpacity>
					</View>

					<View style={styles.tripSummary}>
						<View style={styles.tripPoint}>
							<RNText style={styles.tripPointLabel}>Starts</RNText>
							<RNText style={styles.tripPointValue}>{scheduleDate ? formatDisplayDate(scheduleDate).replace(/ \d{4}$/, "") : "—"}</RNText>
						</View>
						<View style={styles.tripConnector}>
							<View style={styles.tripLine} />
							<View style={styles.nightsPill}>
								<MDIcon name="nights-stay" size={12} color="#6D28D9" />
								<RNText style={styles.nightsText}>
									{durationDays - 1 === 0 ? "Day trip" : `${durationDays - 1} ${durationDays - 1 === 1 ? "night" : "nights"}`}
								</RNText>
							</View>
							<View style={styles.tripLine} />
						</View>
						<View style={[styles.tripPoint, { alignItems: "flex-end" }]}>
							<RNText style={styles.tripPointLabel}>Ends</RNText>
							<RNText style={styles.tripPointValue}>{tripEndDate() || "—"}</RNText>
						</View>
					</View>
				</View>
			</View>

			{isEdit ? (() => {
				const plan: any[] = appStore.tourSchedules.tourSchedules.find((s: any) => s.id === editingId)?.tourPlan || [];
				const kinds = [...new Set(plan.map((item) => item.kind))];
				return (
					<TouchableOpacity style={[styles.card, styles.planButton]} activeOpacity={0.8}
						onPress={() => navigation.navigate("TourPlanByDay", { id: editingId })} accessibilityRole="button" accessibilityLabel="Tour Plan">
						<View style={styles.sectionIcon}>
							<MDIcon name="map" size={18} color={PRIMARY} />
						</View>
						<View style={{ flex: 1 }}>
							<RNText style={styles.sectionTitle}>Tour Plan</RNText>
							<RNText style={styles.sectionSubtitle} numberOfLines={2}>
								{plan.length ? `${plan.length} ${plan.length === 1 ? "item" : "items"} · ${kinds.slice(0, 4).join(", ")}${kinds.length > 4 ? "…" : ""}` : "Start time and place, meals, night stays and more"}
							</RNText>
						</View>
						<MDIcon name="chevron-right" size={22} color={MUTED} />
					</TouchableOpacity>
				);
			})() : null}

			<View style={styles.card}>
				<SectionHeader icon="event-note" title="Booking & Confirmation" subtitle="Optional, in this order, before departure" />
				{deadlines.map(({ field, label, helper }) => {
					const { date, time } = deadlineParts(field);
					return (
						<View key={field} style={styles.field}>
							<View style={styles.deadlineHeader}>
								<RNText style={styles.deadlineTitle}>{label}</RNText>
								{renderSaveState(field)}
								<View style={{ flex: 1 }} />
								{date || time ? (
									<TouchableOpacity onPress={() => setDeadline(field, "", "")} hitSlop={10} accessibilityRole="button" accessibilityLabel={`Clear ${label.toLowerCase()}`}>
										<RNText style={styles.clearText}>Clear</RNText>
									</TouchableOpacity>
								) : null}
							</View>
							<View style={styles.row}>
								<View style={styles.rowItem}>
									<FieldLabel>Date</FieldLabel>
									<PickerField icon="calendar-today" value={formatDisplayDate(date)} placeholder="Select date" onPress={() => setPickingDeadline({ field, kind: "date" })} />
								</View>
								<View style={styles.rowItem}>
									<FieldLabel>Time</FieldLabel>
									<PickerField icon="schedule" value={formatDisplayTime(time)} placeholder="Select time" onPress={() => setPickingDeadline({ field, kind: "time" })} />
								</View>
							</View>
							{unfinishedDeadlines[field] ? (
								<RNText style={[styles.helperText, styles.unfinishedText]}>Select the {date ? "time" : "date"} too, or it won't be saved.</RNText>
							) : (
								<RNText style={styles.helperText}>{helper}</RNText>
							)}
						</View>
					);
				})}
				{timesProblem ? (
					<View style={styles.warning}>
						<MDIcon name="error-outline" size={16} color="#DC2626" />
						<RNText style={styles.warningText}>{timesProblem}</RNText>
					</View>
				) : null}
			</View>

			<View style={[styles.card, { zIndex: 10 }]}>
				<SectionHeader icon="airline-seat-recline-normal" title="Vehicle & Seats" subtitle="Seat layout and booking limits" />

				<View style={[styles.field, { zIndex: 10 }]}>
					<FieldLabel required part="seats">Seat Layout</FieldLabel>
					{layoutReady && bookedSeats > 0 ? (
						// Booked seats belong to this layout; the server refuses another one too.
						<View style={[styles.textField, styles.lockedField]}>
							<RNText style={[styles.pickerText, { marginLeft: 0 }]} numberOfLines={1}>{initialLayout?.title || "Current seat layout"}</RNText>
							<MDIcon name="lock-outline" size={18} color={MUTED} />
						</View>
					) : layoutReady ? (
						<VehicleLayoutSuggestions
							key={layoutPickerResets}
							initialLayout={initialLayout}
							{...(isEdit
								? { onLayoutChange, selectedLayoutId: appStore.tourSchedule.vehicleSeatLayoutId }
								: { onSeatCapacityChange })}/>
					) : (
						<View style={[styles.textField, { justifyContent: "center" }]}>
							<ActivityIndicator size="small" color={PRIMARY} />
						</View>
					)}
					{seatCapacity > 0 ? (
						<View style={styles.capacityPill}>
							<MDIcon name="event-seat" size={14} color="#047857" />
							<RNText style={styles.capacityText}>{seatCapacity} bookable seats</RNText>
						</View>
					) : (
						<RNText style={styles.helperText}>Choose a layout to set seat limits.</RNText>
					)}
					{bookedSeats > 0 && (
						<RNText style={styles.helperText}>
							Can't be changed: {bookedSeats} {bookedSeats === 1 ? "seat is" : "seats are"} already booked.
						</RNText>
					)}
				</View>

				<View style={styles.lastField}>
					<SeatSlider
						label="Minimum seats to run the tour"
						value={minSeats}
						minimumValue={0}
						maximumValue={Math.max(seatCapacity, 1)}
						onValueChange={onMinimumSeatsChange}
						disabled={!seatCapacity}
					/>
					<SeatSlider
						label="Maximum seats to sell"
						value={maxSeats}
						minimumValue={Math.min(Math.max(bookedSeats, 1), Math.max(seatCapacity, 1))}
						maximumValue={Math.max(seatCapacity, 1)}
						onValueChange={onMaximumSeatsChange}
						disabled={!seatCapacity}
					/>
				</View>
			</View>

			<View style={styles.card}>
				<SectionHeader icon="sell" title="Pricing & Details" subtitle="What travellers will see" />

				<View style={styles.field}>
					<FieldLabel part="price">Total price</FieldLabel>
					<View style={[styles.textField, priceFocus && styles.textFieldFocus]}>
						<View style={styles.currencyBadge}>
							<RNText style={styles.currencyText}>LKR</RNText>
						</View>
						<TextInput
							style={styles.textInput}
							keyboardType='decimal-pad'
							placeholder="0.00"
							placeholderTextColor={MUTED}
							onChangeText={onPriceChange}
							value={priceText}
							onFocus={() => setPriceFocus(true)}
							onBlur={() => { setPriceFocus(false); savePart("price"); }} />
					</View>
					<RNText style={styles.helperText}>Full price of the tour, shared between the travellers.</RNText>

					<View style={styles.perSeatCard}>
						<View style={styles.perSeatItem}>
							<RNText style={styles.perSeatLabel}>Per seat at minimum</RNText>
							<RNText style={styles.perSeatValue}>
								{totalPrice > 0 && minSeats > 0 ? `LKR ${formatAmount(totalPrice / minSeats)}` : "—"}
							</RNText>
							<RNText style={styles.perSeatHint}>
								{minSeats > 0 ? `${minSeats} ${minSeats === 1 ? "seat" : "seats"}` : "Set minimum seats"}
							</RNText>
						</View>
						<View style={styles.perSeatDivider} />
						<View style={styles.perSeatItem}>
							<RNText style={styles.perSeatLabel}>Per seat when full</RNText>
							<RNText style={[styles.perSeatValue, { color: "#047857" }]}>
								{totalPrice > 0 && maxSeats > 0 ? `LKR ${formatAmount(totalPrice / maxSeats)}` : "—"}
							</RNText>
							<RNText style={styles.perSeatHint}>
								{maxSeats > 0 ? `${maxSeats} ${maxSeats === 1 ? "seat" : "seats"}` : "Select a seat layout"}
							</RNText>
						</View>
					</View>
				</View>

				<View style={styles.field}>
					<FieldLabel part="comfortClass">Comfort Class</FieldLabel>
					{routeBusTypes.map(option => {
						const selected = appStore.tourSchedule.comfortClass === option.name;
						return (
							<TouchableOpacity
								key={option.name}
								style={[styles.classOption, selected && styles.classOptionSelected]}
								onPress={() => onComfortClassSelect(option.name)}
								activeOpacity={0.7}
								accessibilityRole="radio"
								accessibilityState={{ selected }}>
								<View style={[styles.radio, selected && styles.radioSelected]}>
									{selected && <View style={styles.radioDot} />}
								</View>
								<View style={{ flex: 1 }}>
									<View style={{ flexDirection: "row", alignItems: "center" }}>
										<RNText style={[styles.className, selected && { color: PRIMARY }]}>{option.name}</RNText>
										{option.ac && (
											<View style={styles.classAcBadge}>
												<MDIcon name="ac-unit" size={11} color="#0369A1" />
												<RNText style={styles.classAcText}>AC</RNText>
											</View>
										)}
									</View>
									<RNText style={styles.classDetails}>{option.details.replace(/\s*\/\s*/g, " / ")}</RNText>
								</View>
								<MDIcon name="directions-bus" size={22} color={selected ? PRIMARY : "#D1D5DB"} />
							</TouchableOpacity>
						);
					})}
				</View>

				<View style={styles.field}>
					<FieldLabel part="tags">Tags</FieldLabel>
					<View style={styles.tagWrap}>
						{tourTags.map(tag => {
							const selected = scheduleTags.includes(tag.value);
							return (
								<TouchableOpacity
									key={tag.key}
									style={[styles.tagChip, selected && styles.tagChipSelected]}
									onPress={() => onTagToggle(tag.value)}
									activeOpacity={0.7}
									accessibilityRole="checkbox"
									accessibilityState={{ checked: selected }}>
									{selected && <MDIcon name="check" size={14} color="#FFFFFF" style={{ marginRight: 4 }} />}
									<RNText style={[styles.tagChipText, selected && styles.tagChipTextSelected]}>{tag.value}</RNText>
								</TouchableOpacity>
							);
						})}
					</View>
				</View>

				<View style={[styles.field, styles.lastField]}>
					<FieldLabel part="remarks">Remarks</FieldLabel>
					<View style={[styles.textField, styles.textArea, remarksFocus && styles.textFieldFocus]}>
						<TextInput
							style={[styles.textInput, { minHeight: 64, textAlignVertical: "top" }]}
							multiline
							placeholder="e.g. Morning departure, pickup at the main gate"
							placeholderTextColor={MUTED}
							onChangeText={appStore.tourSchedule.setRemarks}
							value={appStore.tourSchedule.remarks}
							onFocus={() => setRemarksFocus(true)}
							onBlur={() => { setRemarksFocus(false); savePart("remarks"); }} />
					</View>
				</View>
			</View>

		</ScrollView>

		{!isEdit ? (
		<View style={styles.footer}>
			<TouchableOpacity
				style={[styles.primaryButton, submitting && { opacity: 0.7 }]}
				onPress={() => onCreatePress()}
				disabled={submitting}
				activeOpacity={0.85}
				accessibilityRole="button">
				{submitting ? (
					<ActivityIndicator color="#FFFFFF" />
				) : (
					<>
						<MDIcon name="check-circle" size={20} color="#FFFFFF" />
						<RNText style={styles.primaryButtonText}>Create Schedule</RNText>
					</>
				)}
			</TouchableOpacity>
		</View>
		) : null}

			<DateTimePickerModal
				isVisible= {isDatePickerVisible}
				date={scheduleDate ? parseISO(scheduleDate) : undefined}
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

			<DateTimePickerModal
				isVisible={pickingDeadline?.kind === "date"}
				date={deadlinePickerDate()}
				pickerComponentStyleIOS={{ height: 300 }}
				mode="date"
				display="inline"
				onConfirm={onDeadlineConfirm}
				onCancel={() => setPickingDeadline(null)}/>

			<DateTimePickerModal
				isVisible={pickingDeadline?.kind === "time"}
				mode="time"
				date={deadlinePickerDate()}
				onConfirm={onDeadlineConfirm}
				onCancel={() => setPickingDeadline(null)}/>

		</View>
	);
};

const PRIMARY = "#4F46E5";
const MUTED = "#9CA3AF";

const styles = StyleSheet.create({
	screen: {
		flex: 1,
		backgroundColor: "#F5F7FB",
	},
	scrollContent: {
		padding: 16,
		paddingBottom: 32,
	},
	card: {
		backgroundColor: "#FFFFFF",
		borderRadius: 16,
		padding: 16,
		marginBottom: 16,
		borderWidth: 1,
		borderColor: "#EEF0F5",
		shadowColor: "#1E1B4B",
		shadowOffset: { width: 0, height: 2 },
		shadowOpacity: 0.05,
		shadowRadius: 8,
		elevation: 2,
	},
	sectionHeader: {
		flexDirection: "row",
		alignItems: "center",
		marginBottom: 16,
	},
	planButton: { flexDirection: "row", alignItems: "center" },
	sectionIcon: {
		width: 34,
		height: 34,
		borderRadius: 10,
		backgroundColor: "#EEF2FF",
		alignItems: "center",
		justifyContent: "center",
		marginRight: 12,
	},
	sectionTitle: {
		fontSize: 16,
		fontWeight: "700",
		color: "#111827",
	},
	sectionSubtitle: {
		fontSize: 12,
		color: "#6B7280",
		marginTop: 1,
	},
	field: {
		marginBottom: 14,
	},
	lastField: {
		marginBottom: 0,
	},
	row: {
		flexDirection: "row",
		marginHorizontal: -6,
	},
	rowItem: {
		flex: 1,
		marginHorizontal: 6,
	},
	deadlineHeader: { flexDirection: "row", alignItems: "center", minHeight: 22, marginBottom: 2 },
	deadlineTitle: { fontSize: 14, fontWeight: "700", color: "#111827" },
	clearText: { fontSize: 12, fontWeight: "700", color: PRIMARY },
	unfinishedText: { color: "#B45309" },
	warning: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: "#FEE2E2", borderRadius: 10, padding: 10 },
	warningText: { flex: 1, fontSize: 12, color: "#DC2626", fontWeight: "600" },
	autosave: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, marginBottom: 14 },
	autosaveText: { fontSize: 12, color: "#6B7280" },
	labelRow: { flexDirection: "row", alignItems: "center", minHeight: 20, marginBottom: 4 },
	savingIcon: { marginLeft: 8, height: 16, transform: [{ scale: 0.8 }] },
	savedBadge: { flexDirection: "row", alignItems: "center", gap: 3, marginLeft: 8, backgroundColor: "#D1FAE5", borderRadius: 999, paddingHorizontal: 7, paddingVertical: 1 },
	savedText: { fontSize: 11, fontWeight: "700", color: "#047857" },
	retryBadge: { flexDirection: "row", alignItems: "center", gap: 3, marginLeft: 8, backgroundColor: "#FEE2E2", borderRadius: 999, paddingHorizontal: 7, paddingVertical: 1 },
	retryText: { fontSize: 11, fontWeight: "700", color: "#DC2626" },
	fieldLabel: {
		fontSize: 12,
		fontWeight: "600",
		color: "#374151",
		letterSpacing: 0.3,
	},
	required: {
		color: "#DC2626",
	},
	helperText: {
		fontSize: 12,
		color: "#6B7280",
		marginTop: 6,
	},
	select: {
		borderRadius: 10,
	},
	pickerField: {
		flexDirection: "row",
		alignItems: "center",
		minHeight: 44,
		paddingHorizontal: 12,
		borderRadius: 10,
		borderWidth: 1,
		borderColor: "#E4E9F2",
		backgroundColor: "#F7F9FC",
	},
	pickerText: {
		flex: 1,
		fontSize: 14,
		color: "#111827",
		marginHorizontal: 8,
	},
	placeholderText: {
		color: MUTED,
	},
	textField: {
		flexDirection: "row",
		alignItems: "center",
		minHeight: 44,
		paddingHorizontal: 12,
		borderRadius: 10,
		borderWidth: 1,
		borderColor: "#E4E9F2",
		backgroundColor: "#F7F9FC",
	},
	lockedField: {
		backgroundColor: "#EEF0F5",
	},
	textFieldFocus: {
		borderColor: PRIMARY,
		backgroundColor: "#FFFFFF",
	},
	textArea: {
		alignItems: "flex-start",
		paddingVertical: 8,
	},
	textInput: {
		flex: 1,
		fontSize: 14,
		color: "#111827",
		paddingVertical: 8,
	},
	currencyBadge: {
		backgroundColor: "#EEF2FF",
		borderRadius: 6,
		paddingHorizontal: 8,
		paddingVertical: 4,
		marginRight: 10,
	},
	currencyText: {
		fontSize: 12,
		fontWeight: "700",
		color: PRIMARY,
	},
	classOption: {
		flexDirection: "row",
		alignItems: "center",
		borderWidth: 1,
		borderColor: "#E4E9F2",
		borderRadius: 12,
		backgroundColor: "#FFFFFF",
		paddingVertical: 12,
		paddingHorizontal: 12,
		marginBottom: 8,
	},
	classOptionSelected: {
		borderColor: PRIMARY,
		backgroundColor: "#F5F7FF",
	},
	radio: {
		width: 20,
		height: 20,
		borderRadius: 10,
		borderWidth: 2,
		borderColor: "#CBD5E1",
		alignItems: "center",
		justifyContent: "center",
		marginRight: 12,
	},
	radioSelected: {
		borderColor: PRIMARY,
	},
	radioDot: {
		width: 10,
		height: 10,
		borderRadius: 5,
		backgroundColor: PRIMARY,
	},
	className: {
		fontSize: 14,
		fontWeight: "700",
		color: "#111827",
	},
	classDetails: {
		fontSize: 12,
		color: "#6B7280",
		marginTop: 2,
	},
	classAcBadge: {
		flexDirection: "row",
		alignItems: "center",
		backgroundColor: "#E0F2FE",
		borderRadius: 8,
		paddingHorizontal: 6,
		paddingVertical: 1,
		marginLeft: 8,
	},
	classAcText: {
		fontSize: 10,
		fontWeight: "800",
		color: "#0369A1",
		marginLeft: 2,
	},
	durationCard: {
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "space-between",
		borderRadius: 12,
		borderWidth: 1,
		borderColor: "#E4E9F2",
		backgroundColor: "#F7F9FC",
		padding: 6,
	},
	stepButton: {
		width: 44,
		height: 44,
		borderRadius: 10,
		backgroundColor: "#FFFFFF",
		borderWidth: 1,
		borderColor: "#E0E7FF",
		alignItems: "center",
		justifyContent: "center",
		shadowColor: "#1E1B4B",
		shadowOffset: { width: 0, height: 1 },
		shadowOpacity: 0.06,
		shadowRadius: 2,
		elevation: 1,
	},
	stepButtonDisabled: {
		backgroundColor: "#F3F4F6",
		borderColor: "#EEF0F5",
		shadowOpacity: 0,
		elevation: 0,
	},
	durationValueWrap: {
		flexDirection: "row",
		alignItems: "baseline",
	},
	durationValue: {
		fontSize: 28,
		fontWeight: "800",
		color: "#111827",
	},
	durationUnit: {
		fontSize: 14,
		fontWeight: "600",
		color: "#6B7280",
		marginLeft: 6,
	},
	tripSummary: {
		flexDirection: "row",
		alignItems: "center",
		marginTop: 12,
	},
	tripPoint: {
		minWidth: 80,
	},
	tripPointLabel: {
		fontSize: 11,
		fontWeight: "600",
		color: "#9CA3AF",
		textTransform: "uppercase",
		letterSpacing: 0.4,
	},
	tripPointValue: {
		fontSize: 13,
		fontWeight: "700",
		color: "#111827",
		marginTop: 2,
	},
	tripConnector: {
		flex: 1,
		flexDirection: "row",
		alignItems: "center",
		marginHorizontal: 8,
	},
	tripLine: {
		flex: 1,
		height: 1,
		backgroundColor: "#E5E7EB",
	},
	nightsPill: {
		flexDirection: "row",
		alignItems: "center",
		backgroundColor: "#F5F3FF",
		borderRadius: 10,
		paddingHorizontal: 8,
		paddingVertical: 3,
		marginHorizontal: 6,
	},
	nightsText: {
		fontSize: 11,
		fontWeight: "700",
		color: "#6D28D9",
		marginLeft: 4,
	},
	perSeatCard: {
		flexDirection: "row",
		marginTop: 12,
		borderRadius: 12,
		backgroundColor: "#F9FAFB",
		borderWidth: 1,
		borderColor: "#EEF0F5",
		paddingVertical: 12,
	},
	perSeatItem: {
		flex: 1,
		alignItems: "center",
		paddingHorizontal: 8,
	},
	perSeatDivider: {
		width: 1,
		backgroundColor: "#E5E7EB",
	},
	perSeatLabel: {
		fontSize: 11,
		fontWeight: "600",
		color: "#6B7280",
		textTransform: "uppercase",
		letterSpacing: 0.4,
	},
	perSeatValue: {
		fontSize: 17,
		fontWeight: "800",
		color: PRIMARY,
		marginTop: 4,
	},
	perSeatHint: {
		fontSize: 11,
		color: "#9CA3AF",
		marginTop: 2,
	},
	capacityPill: {
		flexDirection: "row",
		alignItems: "center",
		alignSelf: "flex-start",
		backgroundColor: "#ECFDF5",
		borderRadius: 12,
		paddingHorizontal: 10,
		paddingVertical: 4,
		marginTop: 8,
	},
	capacityText: {
		fontSize: 12,
		fontWeight: "600",
		color: "#047857",
		marginLeft: 4,
	},
	tagWrap: {
		flexDirection: "row",
		flexWrap: "wrap",
		marginTop: 2,
	},
	tagChip: {
		flexDirection: "row",
		alignItems: "center",
		paddingHorizontal: 14,
		paddingVertical: 8,
		borderRadius: 20,
		borderWidth: 1,
		borderColor: "#E4E9F2",
		backgroundColor: "#FFFFFF",
		marginRight: 8,
		marginBottom: 8,
	},
	tagChipSelected: {
		backgroundColor: PRIMARY,
		borderColor: PRIMARY,
	},
	tagChipText: {
		fontSize: 13,
		fontWeight: "600",
		color: "#374151",
	},
	tagChipTextSelected: {
		color: "#FFFFFF",
	},
	footer: {
		paddingHorizontal: 16,
		paddingTop: 12,
		paddingBottom: 24,
		backgroundColor: "#FFFFFF",
		borderTopWidth: 1,
		borderTopColor: "#EEF0F5",
	},
	primaryButton: {
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "center",
		backgroundColor: PRIMARY,
		borderRadius: 14,
		minHeight: 52,
		shadowColor: PRIMARY,
		shadowOffset: { width: 0, height: 4 },
		shadowOpacity: 0.25,
		shadowRadius: 8,
		elevation: 4,
	},
	primaryButtonText: {
		color: "#FFFFFF",
		fontSize: 16,
		fontWeight: "700",
		marginLeft: 8,
		letterSpacing: 0.3,
	},
});

export default observer(TourScheduleAdd);
