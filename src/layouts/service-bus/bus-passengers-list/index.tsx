import { TopNavigation, TopNavigationAction } from "@ui-kitten/components";
import React, { useCallback, useEffect, useState, useRef } from "react";
import { useFocusEffect, useRoute } from "@react-navigation/native";
import { StyleSheet, View, ScrollView, RefreshControl, Platform, Text as RNText, TouchableOpacity, TextInput, Linking } from "react-native";
import AppStore from "../../../store/AppStore";
import { observer } from "mobx-react";
import { useStore } from "mobx-store-provider";
import RBSheet from 'react-native-raw-bottom-sheet';
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { PlusOutlineIcon } from "../../../components/icons";
//Dont update  "* as Contacts" to "Contacts"
import * as Contacts from 'expo-contacts';
import axios from "axios";
import { BackButton } from "../../../components/back-button.component";
import { PersonAvatar } from "../../../components/person-avatar.component";

import { toJS } from "mobx";
const PRIMARY = "#4F46E5";
const client = axios.create({ baseURL: "https://routes.lk:7007", timeout: 15000 });

// Running days are stored as "2,3,4,5,6" with 1 = Sunday.
const WEEKDAY_LETTERS = ["S", "M", "T", "W", "T", "F", "S"];
const WEEKDAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const parseDays = (value?: string): number[] =>
	(value || "").split(",").map(d => parseInt(d, 10)).filter(d => d >= 1 && d <= 7);

// The passenger's answer to being added to the bus.
const STATUS_BADGES: Record<string, { text: string; icon: keyof typeof MaterialIcons.glyphMap; color: string; background: string }> = {
	PENDING: { text: "Pending", icon: "schedule", color: "#B45309", background: "#FEF3C7" },
	ACCEPTED: { text: "Accepted", icon: "check-circle", color: "#047857", background: "#D1FAE5" },
	REJECTED: { text: "Rejected", icon: "cancel", color: "#DC2626", background: "#FEE2E2" },
	UNSUBSCRIBE: { text: "Unsubscribed", icon: "remove-circle", color: "#4B5563", background: "#F3F4F6" },
};

const BusPassengersList = ({ navigation }): React.ReactElement => {

	const route = useRoute<any>();
	const readOnly = !!route.params?.readOnly;

	const refRBSheetAdd = useRef<any>();
	// One sheet with two steps. Two sheets closing together, or one closing under the contact picker,
	// can leave an invisible layer on iOS that blocks every touch.
	const [addStep, setAddStep] = useState<"choose" | "manual">("choose");
	const pickContactNext = useRef(false);

	const [name, setName] = useState('');
	const [mobileNumber, setMobileNumber] = useState('');
	const [query, setQuery] = useState('');

	const appStore = useStore(AppStore);

	const [nameErrorMessage, setNameErrorMessage] = React.useState<string>("");
	const [mobileNumberErrorMessage, setMobileNumberErrorMessage] = React.useState<string>("");

	const [refreshing, setRefreshing] = useState(false);

	// Passengers answer on their own phones, so ask the server for the current statuses.
	const loadStatuses = useCallback(async () => {
		const busId = appStore.bus.objectId;
		// A bus that is still being created isn't on the server.
		if (!busId) return;
		try {
			const { data } = await client.get(`/buses/${busId}`, {
				headers: { Accept: "application/json", token: appStore.user.accessToken },
			});
			// The store may hold another bus by now.
			if (Array.isArray(data?.passengers) && appStore.bus.objectId === busId) appStore.bus.updatePassengerStatuses(data.passengers);
		} catch (err) {
			console.log("Could not load passenger statuses", err);
		}
	}, []);

	useFocusEffect(useCallback(() => {
		loadStatuses();
	}, [loadStatuses]));

	const onRefresh = async () => {
		setRefreshing(true);
		await loadStatuses();
		setRefreshing(false);
	};

	const resetValues = (): void => {
		setName("");
		setMobileNumber("");
		setNameErrorMessage("");
		setMobileNumberErrorMessage("");
	};

	async function openContactPicker() {
		const { status } = await Contacts.requestPermissionsAsync();

		if (status === 'granted') {
			const contact = await Contacts.presentContactPickerAsync();
			if (contact) {
				var phNo = contact.phoneNumbers?.[0]?.number?.replace(/[^+\d]+/g, "").replace(/^0+/, '') || "";
				if(!phNo){
					return;
				}
				if(!phNo.startsWith("+")){
					phNo = appStore.bus.countryCode+""+phNo;
				}
				let fullName = contact.name;

				// Fallback when 'name' is missing
				if (!fullName) {
					const first = contact.firstName || '';
					const middle = contact.middleName ? ` ${contact.middleName}` : '';
					const last = contact.lastName || '';
					fullName = `${first}${middle} ${last}`.trim().replace(/\s+/g, ' ');
				}
				appStore.bus.addPassenger(fullName,phNo);
			}
		}
	}

	// The contact picker opens once the sheet is gone; see onAddSheetGone.
	const onAddContactListShowPress = () => {
		pickContactNext.current = true;
		refRBSheetAdd.current?.close();
	};

	const onAddSheetGone = () => {
		if (!pickContactNext.current) return;
		pickContactNext.current = false;
		openContactPicker();
	};

	const onAddSheetClosed = () => {
		setAddStep("choose");
		// iOS is still removing the sheet here and reports the end through the modal's onDismiss.
		if (Platform.OS !== "ios") onAddSheetGone();
	};

	const onAddManuallyPress = () => {
		resetValues();
		setAddStep("manual");
	};

	// Opening an open sheet again grows it to its new height.
	useEffect(() => {
		if (addStep === "manual") refRBSheetAdd.current?.open();
	}, [addStep]);

	const renderBackAction = (): React.ReactElement => (
		<BackButton onPress={navigation.goBack} />
	);

	const onAddPress = (): void => {
		refRBSheetAdd.current?.open();
	};

	const renderAddAction = (): React.ReactElement => (
		<TopNavigationAction icon={PlusOutlineIcon} onPress={onAddPress} />
	);

	const onAddButtonPress = (): void => {
		if(isValidValues()){
			appStore.bus.addPassenger1(name.trim(), mobileNumber.trim());
			console.log("########")
			console.log(JSON.stringify(toJS(appStore.bus.passengers)));	
			resetValues();
			refRBSheetAdd.current?.close();
		}
	};

	const onActionsPress = (info): void => {
		appStore.wipPassenger.addPassenger(info.name, info.mobileNumber, info.journeyStart, info.journeyStartLatitude, info.journeyStartLongitude,info.journeyEnd,info.journeyEndLatitude, info.journeyEndLongitude,info.returnJourneyStart, info.returnJourneyStartLatitude, info.returnJourneyStartLongitude,info.returnJourneyEnd,info.returnJourneyEndLatitude, info.returnJourneyEndLongitude,info.journeyWeekdays,info.returnJourneyWeekdays,info.watchers,info.status);
		if(readOnly){
			navigation && navigation.navigate("BusPassenger", {id: "passenger-edit", mobileNumber: info.mobileNumber});
		}else{
			navigation && navigation.navigate("BusPassengerEditScreen", {id: "passenger-edit", mobileNumber: info.mobileNumber});
		}
	};

	const onCallPress = (number: string) => {
		Linking.openURL("tel:" + number).catch(() => {});
	};

	const isValidValues = (): boolean => {
		let inputValid = true;
		if(!name.trim()){
			setNameErrorMessage("Enter the passenger's name");
			inputValid = false;
		} else {
			setNameErrorMessage("");
		}
		if(!mobileNumber.trim()){
			setMobileNumberErrorMessage("Enter a mobile number");
			inputValid = false;
		} else if(appStore.bus.passengers.some((p: any) => p.mobileNumber === mobileNumber.trim())){
			setMobileNumberErrorMessage("This number is already a passenger");
			inputValid = false;
		} else {
			setMobileNumberErrorMessage("");
		}
		return inputValid;
	};

	const passengers: any[] = appStore.bus.passengers.slice();
	const q = query.trim().toLowerCase();
	const shown = q
		? passengers.filter(p =>
			(p.name || "").toLowerCase().includes(q) ||
			(p.mobileNumber || "").includes(q) ||
			(p.journeyStart || "").toLowerCase().includes(q) ||
			(p.journeyEnd || "").toLowerCase().includes(q))
		: passengers;

	const renderLeg = (icon: string, label: string, from: string, to: string, days: string) => {
		if (!from && !to) return null;
		const dayNumbers = parseDays(days);
		return (
			<View style={styles.leg}>
				<View style={styles.legHeader}>
					<MaterialIcons name={icon as any} size={13} color="#6B7280" />
					<RNText style={styles.legLabel}>{label}</RNText>
					<View style={styles.legDays} accessible accessibilityLabel={`Travels ${WEEKDAY_NAMES.filter((_, i) => dayNumbers.includes(i + 1)).join(", ") || "no days"}`}>
						{WEEKDAY_LETTERS.map((letter, i) => {
							const active = dayNumbers.includes(i + 1);
							return (
								<View key={label + i} style={[styles.dayDot, active && styles.dayDotActive]}>
									<RNText style={[styles.dayDotText, active && styles.dayDotTextActive]}>{letter}</RNText>
								</View>
							);
						})}
					</View>
				</View>
				<View style={styles.legRoute}>
					<View style={[styles.legPin, { backgroundColor: "#059669" }]} />
					<RNText style={styles.legPlace} numberOfLines={1}>{from || "—"}</RNText>
					<MaterialIcons name="arrow-forward" size={14} color="#A5B4FC" style={{ marginHorizontal: 6 }} />
					<View style={[styles.legPin, { backgroundColor: "#DC2626" }]} />
					<RNText style={styles.legPlace} numberOfLines={1}>{to || "—"}</RNText>
				</View>
			</View>
		);
	};

	const renderItem = (info: any) => {
		const watcherCount = (info.watchers || []).length;
		const status = STATUS_BADGES[info.status];
		const hasLegs = !!(info.journeyStart || info.journeyEnd || info.returnJourneyStart || info.returnJourneyEnd);
		return (
			<TouchableOpacity
				key={info.mobileNumber}
				style={styles.card}
				onPress={() => onActionsPress(info)}
				activeOpacity={0.88}
				accessibilityRole="button"
				accessibilityLabel={`${info.name}, ${info.mobileNumber}${status ? `, ${status.text}` : ""}`}>
				<View style={styles.cardTop}>
					<View style={styles.avatarWrap}>
						<PersonAvatar name={info.name} mobileNumber={info.mobileNumber} />
					</View>
					<View style={{ flex: 1 }}>
						<RNText style={styles.name} numberOfLines={1}>{info.name || "Unnamed passenger"}</RNText>
						<RNText style={styles.phone}>{info.mobileNumber}</RNText>
						{status ? (
							<View style={[styles.statusBadge, { backgroundColor: status.background }]}>
								<MaterialIcons name={status.icon} size={12} color={status.color} />
								<RNText style={[styles.statusText, { color: status.color }]}>{status.text}</RNText>
							</View>
						) : null}
					</View>
					{watcherCount > 0 && (
						<View style={styles.watcherChip} accessibilityLabel={`${watcherCount} watching`}>
							<MaterialIcons name="visibility" size={12} color="#6D28D9" />
							<RNText style={styles.watcherChipText}>{watcherCount}</RNText>
						</View>
					)}
					{!!info.mobileNumber && (
						<TouchableOpacity
							style={styles.callButton}
							onPress={() => onCallPress(info.mobileNumber)}
							hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
							accessibilityRole="button"
							accessibilityLabel={`Call ${info.name}`}>
							<MaterialIcons name="call" size={18} color="#047857" />
						</TouchableOpacity>
					)}
				</View>

				{hasLegs ? (
					<View style={styles.legs}>
						{renderLeg("east", "Journey", info.journeyStart, info.journeyEnd, info.journeyWeekdays)}
						{renderLeg("west", "Return", info.returnJourneyStart, info.returnJourneyEnd, info.returnJourneyWeekdays)}
					</View>
				) : (
					<View style={styles.noLegs}>
						<MaterialIcons name="info-outline" size={14} color="#B45309" />
						<RNText style={styles.noLegsText}>Pickup and drop-off not set yet</RNText>
					</View>
				)}
			</TouchableOpacity>
		);
	};

	return (
		<View style={styles.screen}>
			<TopNavigation
				title={props => (
					<RNText {...props} style={{fontWeight: "500", fontSize: 18}}>Passengers</RNText>
				)}
				accessoryLeft={renderBackAction}
				accessoryRight={readOnly ? undefined : renderAddAction} />

			<ScrollView style={styles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled"
				refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={PRIMARY} />}>
				{/* Summary */}
				<View style={styles.summary}>
					<View style={styles.summaryIcon}>
						<MaterialIcons name="groups" size={22} color={PRIMARY} />
					</View>
					<View style={{ flex: 1 }}>
						<RNText style={styles.summaryValue}>{passengers.length} {passengers.length === 1 ? "passenger" : "passengers"}</RNText>
						{!!appStore.bus.title && <RNText style={styles.summaryLabel} numberOfLines={1}>{appStore.bus.title}</RNText>}
					</View>
					{!readOnly && (
						<TouchableOpacity style={styles.addButton} onPress={onAddPress} activeOpacity={0.85} accessibilityRole="button" accessibilityLabel="Add passenger">
							<MaterialIcons name="person-add-alt-1" size={18} color="#FFFFFF" />
							<RNText style={styles.addButtonText}>Add</RNText>
						</TouchableOpacity>
					)}
				</View>

				{passengers.length > 3 && (
					<View style={styles.searchBox}>
						<MaterialIcons name="search" size={20} color="#9CA3AF" />
						<TextInput
							style={styles.searchInput}
							value={query}
							onChangeText={setQuery}
							placeholder="Search name, number or place"
							placeholderTextColor="#9CA3AF"
							autoCorrect={false}
							autoCapitalize="none"
							accessibilityLabel="Search passengers"
						/>
						{!!query && (
							<TouchableOpacity onPress={() => setQuery("")} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} accessibilityLabel="Clear search">
								<MaterialIcons name="cancel" size={18} color="#9CA3AF" />
							</TouchableOpacity>
						)}
					</View>
				)}

				{shown.map(renderItem)}

				{passengers.length === 0 && (
					<View style={styles.emptyState}>
						<View style={styles.emptyIcon}>
							<MaterialIcons name="groups" size={40} color={PRIMARY} />
						</View>
						<RNText style={styles.emptyTitle}>No passengers yet</RNText>
						<RNText style={styles.emptySubtitle}>
							{readOnly ? "Passengers added to this bus will show here." : "Tap Add to pick from your phone book or enter one manually."}
						</RNText>
					</View>
				)}

				{passengers.length > 0 && shown.length === 0 && (
					<View style={styles.emptyState}>
						<RNText style={styles.emptyTitle}>No matches</RNText>
						<RNText style={styles.emptySubtitle}>No passenger matches “{query}”.</RNText>
					</View>
				)}
			</ScrollView>

			{/* Add passenger: choose how, then the manual form */}
			<RBSheet draggable dragOnContent key="busPassengerAdd" ref={refRBSheetAdd} height={addStep === "manual" ? 360 : 250} customStyles={{ container: styles.sheet }}
				onClose={onAddSheetClosed} customModalProps={{ onDismiss: onAddSheetGone }}>
				{addStep === "choose" ? (
				<View style={styles.sheetBody}>
					<RNText style={styles.sheetTitle}>Add Passenger</RNText>
					<TouchableOpacity onPress={onAddContactListShowPress} style={styles.sheetRow} activeOpacity={0.8} accessibilityRole="button">
						<View style={[styles.sheetIcon, { backgroundColor: "#EEF2FF" }]}>
							<MaterialIcons name="contacts" size={18} color={PRIMARY} />
						</View>
						<View style={{ flex: 1 }}>
							<RNText style={styles.sheetRowText}>From phone book</RNText>
							<RNText style={styles.sheetRowHint}>Pick a contact</RNText>
						</View>
						<MaterialIcons name="chevron-right" size={22} color="#9CA3AF" />
					</TouchableOpacity>
					<TouchableOpacity onPress={onAddManuallyPress} style={styles.sheetRow} activeOpacity={0.8} accessibilityRole="button">
						<View style={[styles.sheetIcon, { backgroundColor: "#ECFDF5" }]}>
							<MaterialIcons name="edit" size={18} color="#047857" />
						</View>
						<View style={{ flex: 1 }}>
							<RNText style={styles.sheetRowText}>Enter manually</RNText>
							<RNText style={styles.sheetRowHint}>Type a name and number</RNText>
						</View>
						<MaterialIcons name="chevron-right" size={22} color="#9CA3AF" />
					</TouchableOpacity>
				</View>
				) : (
					<View style={styles.sheetBody}>
						<RNText style={styles.sheetTitle}>Enter Passenger</RNText>

						<RNText style={styles.inputLabel}>Name</RNText>
						<TextInput
							style={[styles.input, !!nameErrorMessage && styles.inputError]}
							placeholder="Passenger name"
							placeholderTextColor="#9CA3AF"
							selectionColor={PRIMARY}
							autoCapitalize="words"
							onChangeText={(value) => { setName(value); if (nameErrorMessage) setNameErrorMessage(""); }}
							value={name}/>
						{!!nameErrorMessage && <RNText style={styles.errorText}>{nameErrorMessage}</RNText>}

						<RNText style={styles.inputLabel}>Mobile number</RNText>
						<TextInput
							style={[styles.input, !!mobileNumberErrorMessage && styles.inputError]}
							placeholder="+94XXXXXXXXX"
							placeholderTextColor="#9CA3AF"
							selectionColor={PRIMARY}
							keyboardType="phone-pad"
							onChangeText={(value) => { setMobileNumber(value); if (mobileNumberErrorMessage) setMobileNumberErrorMessage(""); }}
							value={mobileNumber}/>
						{!!mobileNumberErrorMessage && <RNText style={styles.errorText}>{mobileNumberErrorMessage}</RNText>}

						<TouchableOpacity style={styles.primaryButton} onPress={onAddButtonPress} activeOpacity={0.85} accessibilityRole="button">
							<MaterialIcons name="person-add-alt-1" size={18} color="#FFFFFF" />
							<RNText style={styles.primaryButtonText}>Add Passenger</RNText>
						</TouchableOpacity>
					</View>
				)}
			</RBSheet>
		</View>
	);
};

const styles = StyleSheet.create({
	screen: {
		flex: 1,
		backgroundColor: "#F5F7FF",
	},
	content: {
		padding: 14,
		paddingBottom: 32,
	},

	// Summary
	summary: {
		flexDirection: "row",
		alignItems: "center",
		backgroundColor: "#FFFFFF",
		borderRadius: 18,
		padding: 14,
		marginBottom: 12,
		shadowColor: "#312E81",
		shadowOffset: { width: 0, height: 4 },
		shadowOpacity: 0.08,
		shadowRadius: 10,
		elevation: 3,
	},
	summaryIcon: {
		width: 44,
		height: 44,
		borderRadius: 14,
		backgroundColor: "#EEF2FF",
		alignItems: "center",
		justifyContent: "center",
		marginRight: 12,
	},
	summaryValue: {
		fontSize: 17,
		fontWeight: "800",
		color: "#1E1B4B",
	},
	summaryLabel: {
		fontSize: 13,
		color: "#6B7280",
		marginTop: 1,
	},
	addButton: {
		flexDirection: "row",
		alignItems: "center",
		backgroundColor: PRIMARY,
		paddingVertical: 9,
		paddingHorizontal: 14,
		borderRadius: 12,
	},
	addButtonText: {
		color: "#FFFFFF",
		fontSize: 14,
		fontWeight: "700",
		marginLeft: 6,
	},

	// Search
	searchBox: {
		flexDirection: "row",
		alignItems: "center",
		backgroundColor: "#FFFFFF",
		borderRadius: 14,
		borderWidth: 1,
		borderColor: "#E4E9F2",
		paddingHorizontal: 12,
		minHeight: 44,
		marginBottom: 4,
	},
	searchInput: {
		flex: 1,
		fontSize: 15,
		color: "#111827",
		marginLeft: 8,
		paddingVertical: 8,
	},

	// Passenger card
	card: {
		backgroundColor: "#FFFFFF",
		borderRadius: 18,
		padding: 14,
		marginTop: 10,
		shadowColor: "#312E81",
		shadowOffset: { width: 0, height: 4 },
		shadowOpacity: 0.08,
		shadowRadius: 10,
		elevation: 3,
	},
	cardTop: {
		flexDirection: "row",
		alignItems: "center",
	},
	avatarWrap: {
		marginRight: 12,
	},
	name: {
		fontSize: 16,
		fontWeight: "800",
		color: "#111827",
	},
	phone: {
		fontSize: 13,
		color: "#6B7280",
		marginTop: 2,
		letterSpacing: 0.3,
	},
	statusBadge: {
		flexDirection: "row",
		alignItems: "center",
		alignSelf: "flex-start",
		gap: 4,
		marginTop: 5,
		borderRadius: 999,
		paddingVertical: 2,
		paddingHorizontal: 8,
	},
	statusText: {
		fontSize: 11,
		fontWeight: "700",
	},
	watcherChip: {
		flexDirection: "row",
		alignItems: "center",
		backgroundColor: "#F5F3FF",
		borderColor: "#DDD6FE",
		borderWidth: 1,
		borderRadius: 12,
		paddingVertical: 3,
		paddingHorizontal: 8,
		marginRight: 8,
	},
	watcherChipText: {
		marginLeft: 4,
		fontSize: 12,
		fontWeight: "800",
		color: "#6D28D9",
	},
	callButton: {
		width: 36,
		height: 36,
		borderRadius: 18,
		backgroundColor: "#ECFDF5",
		borderWidth: 1,
		borderColor: "#A7F3D0",
		alignItems: "center",
		justifyContent: "center",
	},
	legs: {
		marginTop: 12,
		paddingTop: 10,
		borderTopWidth: 1,
		borderTopColor: "#EEF2FF",
	},
	leg: {
		marginBottom: 8,
	},
	legHeader: {
		flexDirection: "row",
		alignItems: "center",
		marginBottom: 5,
	},
	legLabel: {
		flex: 1,
		marginLeft: 4,
		fontSize: 11,
		fontWeight: "800",
		color: "#6B7280",
		textTransform: "uppercase",
		letterSpacing: 0.5,
	},
	legDays: {
		flexDirection: "row",
	},
	dayDot: {
		width: 18,
		height: 18,
		borderRadius: 9,
		backgroundColor: "#F3F4F6",
		alignItems: "center",
		justifyContent: "center",
		marginLeft: 3,
	},
	dayDotActive: {
		backgroundColor: PRIMARY,
	},
	dayDotText: {
		fontSize: 9,
		fontWeight: "800",
		color: "#9CA3AF",
	},
	dayDotTextActive: {
		color: "#FFFFFF",
	},
	legRoute: {
		flexDirection: "row",
		alignItems: "center",
		backgroundColor: "#F8FAFF",
		borderRadius: 10,
		paddingVertical: 8,
		paddingHorizontal: 10,
	},
	legPin: {
		width: 8,
		height: 8,
		borderRadius: 4,
		marginRight: 6,
	},
	legPlace: {
		flexShrink: 1,
		fontSize: 14,
		fontWeight: "600",
		color: "#1F2937",
	},
	noLegs: {
		flexDirection: "row",
		alignItems: "center",
		marginTop: 12,
		paddingVertical: 8,
		paddingHorizontal: 10,
		borderRadius: 10,
		backgroundColor: "#FFFBEB",
	},
	noLegsText: {
		marginLeft: 6,
		fontSize: 13,
		fontWeight: "600",
		color: "#B45309",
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
		width: 36,
		height: 36,
		borderRadius: 10,
		alignItems: "center",
		justifyContent: "center",
		marginRight: 12,
	},
	sheetRowText: {
		fontSize: 15,
		fontWeight: "700",
		color: "#1F2937",
	},
	sheetRowHint: {
		fontSize: 12,
		color: "#6B7280",
		marginTop: 1,
	},
	inputLabel: {
		fontSize: 12,
		fontWeight: "700",
		color: "#6B7280",
		marginTop: 6,
		marginBottom: 6,
	},
	input: {
		borderWidth: 1,
		borderColor: "#E5E7EB",
		borderRadius: 12,
		paddingHorizontal: 14,
		paddingVertical: 12,
		fontSize: 16,
		color: "#111827",
		backgroundColor: "#F9FAFB",
	},
	inputError: {
		borderColor: "#FCA5A5",
		backgroundColor: "#FEF2F2",
	},
	errorText: {
		color: "#B91C1C",
		fontSize: 12,
		marginTop: 4,
	},
	primaryButton: {
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "center",
		minHeight: 50,
		borderRadius: 14,
		backgroundColor: PRIMARY,
		marginTop: 18,
	},
	primaryButtonText: {
		color: "#FFFFFF",
		fontSize: 16,
		fontWeight: "700",
		marginLeft: 8,
	},
});

export default observer(BusPassengersList);
