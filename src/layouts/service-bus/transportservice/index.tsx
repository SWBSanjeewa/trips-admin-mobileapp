import React,{useState,useEffect,useRef} from "react";
import { StyleSheet, View, Modal, TextInput, ScrollView, ActivityIndicator, Text as RNText, TouchableOpacity, Alert, Linking } from "react-native";
import AppStore from "../../../store/AppStore";
import { observer } from "mobx-react";
import { useStore } from "mobx-store-provider";
import { toJS } from "mobx";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";

import ColorPicker, { Panel1, Swatches, Preview, HueSlider } from 'reanimated-color-picker';

import axios, { AxiosResponse, AxiosRequestConfig, RawAxiosRequestHeaders } from 'axios';
import { useRoute } from "@react-navigation/native";

import RBSheet from 'react-native-raw-bottom-sheet';
import { BASE_URL } from '../../../config';

const PRIMARY = "#4F46E5";

const initials = (name: string): string =>
	(name || "?").trim().split(/\s+/).slice(0, 2).map(part => part[0]?.toUpperCase() || "").join("") || "?";

const TransportService = ({ navigation }): React.ReactElement => {

	const appStore = useStore(AppStore);

	const route = useRoute<any>();

	const [loading, setLoading] = useState(true);
	const [saving, setSaving] = useState(false);
	const [deleting, setDeleting] = useState(false);
	// Edits stay on the phone until Save changes is pressed.
	const [dirty, setDirty] = useState(false);
	// Owners, drivers and vehicles are edited on their own screens; compare against what was loaded.
	const peopleBaseline = useRef<string | null>(null);

	const refRBSheetDeleteConfirm = useRef<any>();
	const refRBSheetNameEdit = useRef<any>();
	const refRBSheetAddressEdit = useRef<any>();
	const refRBSheetOfficeNumberEdit = useRef<any>();

	const [nameErrorMessage, setNameErrorMessage] = React.useState<string>("");
	const [ownersErrorMessage, setOwnersErrorMessage] = React.useState<string>("");

	const client = axios.create({
		baseURL: BASE_URL
	});

	const [showColorModal, setShowColorModal] = useState(false);

	const config = (): AxiosRequestConfig => ({
		headers: {
		  'Accept': 'application/json',
		  'token': appStore.user.accessToken
		} as RawAxiosRequestHeaders,
	});

	const isValidValues = (): boolean => {
		let inputValid = true;
		if(!appStore.transportService.name?.trim()){
			setNameErrorMessage("Name is required");
			inputValid = false;
		}
		if(appStore.transportService.owners && appStore.transportService.owners.length < 1){
			setOwnersErrorMessage("Add at least one owner");
			inputValid = false;
		}
		return inputValid;
	};

	const onSelectColor = ({ hex }) => {
		appStore.transportService.setThemeColor(hex);
		setDirty(true);
	};

	const onUpdatePress = async() => {
		if(!isValidValues()){
			Alert.alert("Can't save yet", "Fix the highlighted items first.");
			return;
		}
		setSaving(true);
		try {
			await client.post(`/transportServices/update/`, appStore.transportService , config());
			// Opened from Add Bus: go back there with a vehicle added now, so it can be chosen.
			const added = (appStore.transportService.vehicles || []).map((v: any) => String(v.regNumber || ""))
				.find((reg: string) => reg && !regsAtLoad.current.includes(reg));
			appStore.transportService.reset();
			if (route.params?.returnTo === "BusAdd") {
				navigation.popTo("BusAdd", { newVehicleRegNumber: added || "", returnedAt: Date.now() }, { merge: true });
			} else {
				navigation && navigation.navigate("TransportServiceList");
			}
		} catch(err) {
			console.log(err);
			Alert.alert("Could not save", "Please check your connection and try again.");
		} finally {
			setSaving(false);
		}
	};

	const onDeletePress = async() => {
		setDeleting(true);
		try {
			await client.delete(`/transportServices/`+appStore.transportService.id , config());
			refRBSheetDeleteConfirm.current?.close();
			appStore.transportService.reset();
			navigation && navigation.navigate("TransportServiceList");
		} catch(err) {
			console.log(err);
			Alert.alert("Could not delete", "Please check your connection and try again.");
		} finally {
			setDeleting(false);
		}
	};

	const loadTransportService = async() => {
		try {
			const response: AxiosResponse = await client.get(`/transportServices/`+route.params?.id , config());
			appStore.transportService.populate(response.data);
		} catch(err) {
			console.log(err);
		}
	};

	const onOwnersPress = () => {
		setOwnersErrorMessage("");
		navigation.navigate("TransportserviceOwners");
	};

	const onRouteTurnBusesPress = () => {
		navigation.navigate("RouteTurnBusList");
	};

	const onBusesByTypePress = (routeType: string) => {
		appStore.bus.setRouteType(routeType);
		navigation.navigate("BusList", {reload: true, routeType});
	};

	const onVehiclesPress = () => {
		navigation.navigate("TransportServiceVehicles");
	};

	const onCallOfficePress = () => {
		const number = appStore.transportService.officeNumber;
		if (number) Linking.openURL("tel:" + number).catch(() => {});
	};

	const peopleSignature = () => JSON.stringify([
		(appStore.transportService.owners || []).map((p: any) => [p.name, p.mobileNumber]),
		(appStore.transportService.drivers || []).map((p: any) => [p.name, p.mobileNumber]),
		(appStore.transportService.vehicles || []).map((v: any) => [v.id, v.title, v.regNumber, v.vehicleType, v.vehicleSeatLayoutId]),
	]);

	// Registration numbers as loaded, to tell which vehicle was added.
	const regsAtLoad = useRef<string[]>([]);
	useEffect(() => {
		const fetch = async ()=>{
			await loadTransportService();
			peopleBaseline.current = peopleSignature();
			regsAtLoad.current = (appStore.transportService.vehicles || []).map((v: any) => String(v.regNumber || ""));
			setLoading(false);
			// Opened from Add Bus to add a vehicle: straight to the vehicles, with the add form open.
			if (route.params?.openVehicles) navigation.navigate("TransportServiceVehicles", { addRequest: Date.now() });
		};
		fetch();
	}, []);

	// A service area picked on the map page comes back in the params.
	const pickedArea = route.params?.serviceArea;
	useEffect(() => {
		if (!pickedArea?.at) return;
		const added = appStore.transportService.addServiceArea(pickedArea.place, Number(pickedArea.latitude), Number(pickedArea.longitude));
		if (added) setDirty(true);
		else Alert.alert("Already added", `${pickedArea.place || "That place"} is already a preferred service area.`);
	}, [pickedArea?.at]);

	const onAddServiceAreaPress = () => {
		const areas = appStore.transportService.preferredServiceAreas;
		const last = areas.length ? areas[areas.length - 1] : undefined;
		navigation.navigate("LocationAdd", {
			id: "service-area",
			returnroute: "TransportService",
			...(last ? { latitude: last.latitude, longitude: last.longitude } : {}),
		});
	};

	// A parking location picked on the map page comes back in the params.
	const pickedParking = route.params?.parkingLocation;
	useEffect(() => {
		if (!pickedParking?.at) return;
		const added = appStore.transportService.addParkingLocation(pickedParking.location_name, Number(pickedParking.latitude), Number(pickedParking.longitude));
		if (added) setDirty(true);
		else Alert.alert("Already added", `${pickedParking.location_name || "That place"} is already a parking location.`);
	}, [pickedParking?.at]);

	const onAddParkingLocationPress = () => {
		const locations = appStore.transportService.parkingLocations;
		const last = locations.length ? locations[locations.length - 1] : undefined;
		navigation.navigate("LocationAdd", {
			id: "parking-location",
			returnroute: "TransportService",
			...(last ? { latitude: last.latitude, longitude: last.longitude } : {}),
		});
	};

	// The map page, with all the parking locations, opened on this one. Unsaved ones show too.
	const onParkingLocationPress = (location: { id: string }) => {
		const service = appStore.transportService;
		navigation.navigate("ParkingLocationMap", {
			serviceName: service.name || "Parking Locations",
			selectedId: location.id,
			locations: service.parkingLocations.map((l) => ({ id: l.id, location_name: l.location_name, latitude: l.latitude, longitude: l.longitude, isDefault: l.isDefault })),
		});
	};

	const onDefaultParkingLocationPress = (id: string) => {
		const location = appStore.transportService.parkingLocations.find((l) => l.id === id);
		if (!location || location.isDefault) return;
		appStore.transportService.setDefaultParkingLocation(id);
		setDirty(true);
	};

	const onRemoveParkingLocationPress = (id: string) => {
		appStore.transportService.removeParkingLocation(id);
		setDirty(true);
	};

	const onRemoveServiceAreaPress = (id: string) => {
		appStore.transportService.removeServiceArea(id);
		setDirty(true);
	};

	if (loading) {
		return (
			<View style={styles.loadingBox}>
				<ActivityIndicator size="large" color={PRIMARY} />
				<RNText style={styles.loadingText}>Loading transport service…</RNText>
			</View>
		);
	}

	const service = appStore.transportService;
	const themeColor = service.themeColor || "#142169";
	const ownerCount = (service.owners || []).length;
	const driverCount = (service.drivers || []).length;
	const vehicleCount = (service.vehicles || []).length;
	const serviceAreas = service.preferredServiceAreas || [];
	const parkingLocations = service.parkingLocations || [];
	const hasChanges = dirty || (peopleBaseline.current !== null && peopleSignature() !== peopleBaseline.current);

	const renderRow = (
		icon: string,
		iconColor: string,
		iconBg: string,
		title: string,
		onPress: () => void,
		options: { subtitle?: string; count?: number; error?: string; last?: boolean } = {},
	) => (
		<TouchableOpacity
			style={[styles.row, !options.last && styles.rowDivider]}
			onPress={onPress}
			activeOpacity={0.75}
			accessibilityRole="button"
			accessibilityLabel={options.count !== undefined ? `${title}, ${options.count}` : title}>
			<View style={[styles.rowIcon, { backgroundColor: iconBg }]}>
				<MaterialIcons name={icon as any} size={19} color={iconColor} />
			</View>
			<View style={{ flex: 1 }}>
				<RNText style={styles.rowTitle}>{title}</RNText>
				{!!options.subtitle && <RNText style={styles.rowSubtitle} numberOfLines={1}>{options.subtitle}</RNText>}
				{!!options.error && <RNText style={styles.rowError}>{options.error}</RNText>}
			</View>
			{options.count !== undefined && (
				<View style={styles.countPill}>
					<RNText style={styles.countPillText}>{options.count}</RNText>
				</View>
			)}
			<MaterialIcons name="chevron-right" size={22} color="#9CA3AF" />
		</TouchableOpacity>
	);

	const renderEditSheet = (
		ref: any,
		key: string,
		title: string,
		value: string,
		onChange: (text: string) => void,
		inputProps: any = {},
		extra?: React.ReactNode,
	) => (
		<RBSheet draggable dragOnContent key={key} ref={ref} height={extra ? 330 : 260} customStyles={{ container: styles.sheet }}>
			<View style={styles.sheetBody}>
				<RNText style={styles.sheetTitle}>{title}</RNText>
				<TextInput
					style={styles.input}
					value={value}
					onChangeText={(text) => { onChange(text); setDirty(true); }}
					selectionColor={PRIMARY}
					placeholderTextColor="#9CA3AF"
					{...inputProps}
				/>
				{extra}
				<TouchableOpacity style={styles.primaryButton} onPress={() => ref.current?.close()} activeOpacity={0.85} accessibilityRole="button">
					<RNText style={styles.primaryButtonText}>Done</RNText>
				</TouchableOpacity>
			</View>
		</RBSheet>
	);

	return (
		<View style={styles.screen}>
		<ScrollView style={styles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">

			{route.params?.returnTo === "BusAdd" ? (
				<View style={styles.returnNote}>
					<MaterialIcons name="info-outline" size={18} color="#3730A3" />
					<RNText style={styles.returnNoteText}>Add the vehicle under Vehicles, then tap Save Changes to go back to Add Bus with it chosen.</RNText>
				</View>
			) : null}

			{/* Header */}
			<View style={styles.heroCard}>
				<View style={[styles.heroBand, { backgroundColor: themeColor }]} />
				<View style={styles.heroBody}>
					<View style={[styles.logo, { backgroundColor: themeColor }]}>
						<RNText style={styles.logoText}>{initials(service.name)}</RNText>
					</View>
					<RNText style={styles.heroName} numberOfLines={2}>{service.name || "Unnamed service"}</RNText>
					{!!service.address && (
						<View style={styles.heroLine}>
							<MaterialIcons name="place" size={15} color="#6B7280" />
							<RNText style={styles.heroLineText} numberOfLines={2}>{service.address}</RNText>
						</View>
					)}
					{!!service.officeNumber && (
						<TouchableOpacity style={styles.heroLine} onPress={onCallOfficePress} accessibilityRole="button" accessibilityLabel={`Call office ${service.officeNumber}`}>
							<MaterialIcons name="call" size={15} color="#047857" />
							<RNText style={[styles.heroLineText, { color: "#047857", fontWeight: "700" }]}>{service.officeNumber}</RNText>
						</TouchableOpacity>
					)}

					<View style={styles.heroStats}>
						<View style={styles.heroStat}>
							<RNText style={styles.heroStatValue}>{vehicleCount}</RNText>
							<RNText style={styles.heroStatLabel}>{vehicleCount === 1 ? "Vehicle" : "Vehicles"}</RNText>
						</View>
						<View style={styles.heroStatDivider} />
						<View style={styles.heroStat}>
							<RNText style={styles.heroStatValue}>{driverCount}</RNText>
							<RNText style={styles.heroStatLabel}>{driverCount === 1 ? "Driver" : "Drivers"}</RNText>
						</View>
						<View style={styles.heroStatDivider} />
						<View style={styles.heroStat}>
							<RNText style={styles.heroStatValue}>{ownerCount}</RNText>
							<RNText style={styles.heroStatLabel}>{ownerCount === 1 ? "Owner" : "Owners"}</RNText>
						</View>
					</View>
				</View>
			</View>

			{/* Details */}
			<RNText style={styles.sectionTitle}>Details</RNText>
			<View style={styles.card}>
				{renderRow("business", PRIMARY, "#EEF2FF", "Name", () => { setNameErrorMessage(""); refRBSheetNameEdit.current?.open(); },
					{ subtitle: service.name || "Not set", error: nameErrorMessage })}
				{renderRow("place", "#047857", "#ECFDF5", "Address", () => refRBSheetAddressEdit.current?.open(),
					{ subtitle: service.address || "Not set" })}
				{renderRow("call", "#0E7490", "#ECFEFF", "Office number", () => refRBSheetOfficeNumberEdit.current?.open(),
					{ subtitle: service.officeNumber || "Not set" })}
				<TouchableOpacity style={styles.row} onPress={() => setShowColorModal(true)} activeOpacity={0.75} accessibilityRole="button" accessibilityLabel="Theme colour">
					<View style={[styles.rowIcon, { backgroundColor: "#F5F3FF" }]}>
						<MaterialIcons name="palette" size={19} color="#6D28D9" />
					</View>
					<View style={{ flex: 1 }}>
						<RNText style={styles.rowTitle}>Theme colour</RNText>
						<RNText style={styles.rowSubtitle}>{themeColor.toUpperCase()}</RNText>
					</View>
					<View style={[styles.swatch, { backgroundColor: themeColor }]} />
					<MaterialIcons name="chevron-right" size={22} color="#9CA3AF" />
				</TouchableOpacity>
			</View>

			{/* Preferred service area */}
			<RNText style={styles.sectionTitle}>Preferred Service Area</RNText>
			<View style={styles.card}>
				{serviceAreas.length === 0 && (
					<RNText style={styles.areaEmpty}>No areas yet. Add the towns or places this service would rather work in.</RNText>
				)}
				{serviceAreas.map((area) => (
					<View key={area.id} style={[styles.row, styles.rowDivider]}>
						<View style={[styles.rowIcon, { backgroundColor: "#ECFDF5" }]}>
							<MaterialIcons name="place" size={19} color="#047857" />
						</View>
						<RNText style={[styles.rowTitle, { flex: 1 }]} numberOfLines={2}>{area.place}</RNText>
						<TouchableOpacity
							style={styles.areaRemove}
							onPress={() => onRemoveServiceAreaPress(area.id)}
							hitSlop={8}
							accessibilityRole="button"
							accessibilityLabel={`Remove ${area.place}`}>
							<MaterialIcons name="close" size={18} color="#6B7280" />
						</TouchableOpacity>
					</View>
				))}
				<TouchableOpacity style={styles.row} onPress={onAddServiceAreaPress} activeOpacity={0.75} accessibilityRole="button" accessibilityLabel="Add service area">
					<View style={[styles.rowIcon, { backgroundColor: "#EEF2FF" }]}>
						<MaterialIcons name="add-location-alt" size={19} color={PRIMARY} />
					</View>
					<RNText style={[styles.rowTitle, { flex: 1, color: PRIMARY }]}>Add service area</RNText>
					<MaterialIcons name="chevron-right" size={22} color="#9CA3AF" />
				</TouchableOpacity>
			</View>

			{/* Parking locations */}
			<RNText style={styles.sectionTitle}>Parking Locations</RNText>
			<View style={styles.card}>
				{parkingLocations.length === 0 && (
					<RNText style={styles.areaEmpty}>No parking locations yet. Add the places where this service keeps its vehicles.</RNText>
				)}
				{parkingLocations.map((location) => (
					<View key={location.id} style={[styles.row, styles.rowDivider]}>
						<TouchableOpacity style={styles.parkingOpen} onPress={() => onParkingLocationPress(location)} activeOpacity={0.75}
							accessibilityRole="button" accessibilityLabel={`${location.location_name}. Show on the map.`}>
							<View style={[styles.rowIcon, { backgroundColor: "#EFF6FF" }]}>
								<MaterialIcons name="local-parking" size={19} color="#1D4ED8" />
							</View>
							<View style={{ flex: 1 }}>
								<RNText style={styles.rowTitle} numberOfLines={2}>{location.location_name}</RNText>
								{location.isDefault && (
									<View style={styles.defaultBadge}>
										<MaterialIcons name="star" size={11} color="#B45309" />
										<RNText style={styles.defaultBadgeText}>DEFAULT</RNText>
									</View>
								)}
								<View style={styles.parkingMapHint}>
									<MaterialIcons name="map" size={13} color="#1D4ED8" />
									<RNText style={styles.parkingMapText}>Show on map</RNText>
								</View>
							</View>
						</TouchableOpacity>
						<TouchableOpacity
							style={[styles.areaRemove, location.isDefault && styles.defaultOn]}
							onPress={() => onDefaultParkingLocationPress(location.id)}
							hitSlop={8}
							accessibilityRole="button"
							accessibilityState={{ selected: location.isDefault }}
							accessibilityLabel={location.isDefault ? `${location.location_name} is the default parking location` : `Make ${location.location_name} the default parking location`}>
							<MaterialIcons name={location.isDefault ? "star" : "star-outline"} size={19} color={location.isDefault ? "#D97706" : "#9CA3AF"} />
						</TouchableOpacity>
						<TouchableOpacity
							style={styles.areaRemove}
							onPress={() => onRemoveParkingLocationPress(location.id)}
							hitSlop={8}
							accessibilityRole="button"
							accessibilityLabel={`Remove ${location.location_name}`}>
							<MaterialIcons name="close" size={18} color="#6B7280" />
						</TouchableOpacity>
					</View>
				))}
				<TouchableOpacity style={styles.row} onPress={onAddParkingLocationPress} activeOpacity={0.75} accessibilityRole="button" accessibilityLabel="Add parking location">
					<View style={[styles.rowIcon, { backgroundColor: "#EEF2FF" }]}>
						<MaterialIcons name="add-location-alt" size={19} color={PRIMARY} />
					</View>
					<RNText style={[styles.rowTitle, { flex: 1, color: PRIMARY }]}>Add parking location</RNText>
					<MaterialIcons name="chevron-right" size={22} color="#9CA3AF" />
				</TouchableOpacity>
			</View>

			{/* Fleet */}
			<RNText style={styles.sectionTitle}>Fleet</RNText>
			<View style={styles.card}>
				{renderRow("alt-route", PRIMARY, "#EEF2FF", "Route buses", onRouteTurnBusesPress)}
				{renderRow("work", "#B45309", "#FEF3C7", "Staff buses", () => onBusesByTypePress("staff-service"))}
				{renderRow("school", "#0E7490", "#ECFEFF", "School buses", () => onBusesByTypePress("school-service"))}
				{renderRow("airport-shuttle", "#047857", "#ECFDF5", "Vehicles", onVehiclesPress, { count: vehicleCount })}
				{renderRow("event-seat", "#6D28D9", "#F5F3FF", "Vehicle seat layouts", () => navigation.navigate("TransportServiceVehicleSeatLayoutsList"), { last: true })}
			</View>

			{/* People */}
			<RNText style={styles.sectionTitle}>People</RNText>
			<View style={styles.card}>
				{renderRow("admin-panel-settings", PRIMARY, "#EEF2FF", "Owners", onOwnersPress, { count: ownerCount, error: ownersErrorMessage })}
				{renderRow("badge", "#B45309", "#FEF3C7", "Drivers", () => navigation.navigate("TransportServiceDrivers"), { count: driverCount, last: true })}
			</View>

			<TouchableOpacity
				style={styles.deleteLink}
				onPress={() => refRBSheetDeleteConfirm.current?.open()}
				activeOpacity={0.7}
				accessibilityRole="button">
				<MaterialIcons name="delete-outline" size={18} color="#DC2626" />
				<RNText style={styles.deleteLinkText}>Delete transport service</RNText>
			</TouchableOpacity>
		</ScrollView>

		{/* Save */}
		<View style={styles.footer}>
			{hasChanges && (
				<View style={styles.unsavedRow}>
					<View style={styles.unsavedDot} />
					<RNText style={styles.unsavedText}>Unsaved changes</RNText>
				</View>
			)}
			<TouchableOpacity
				style={[styles.saveButton, (saving || deleting) && { opacity: 0.6 }]}
				onPress={onUpdatePress}
				disabled={saving || deleting}
				activeOpacity={0.85}
				accessibilityRole="button"
				accessibilityLabel="Save changes">
				{saving ? (
					<ActivityIndicator size="small" color="#FFFFFF" />
				) : (
					<>
						<MaterialIcons name="check" size={20} color="#FFFFFF" />
						<RNText style={styles.saveButtonText}>Save Changes</RNText>
					</>
				)}
			</TouchableOpacity>
		</View>

		{renderEditSheet(refRBSheetNameEdit, "nameEdit", "Name", service.name, (text) => service.setName(text),
			{ placeholder: "Transport service name", autoCapitalize: "words" })}

		{renderEditSheet(refRBSheetAddressEdit, "addressEdit", "Address", service.address, (text) => service.setAddress(text),
			{ placeholder: "Office address", multiline: true })}

		{renderEditSheet(refRBSheetOfficeNumberEdit, "officeNumberEdit", "Office number", service.officeNumber, (text) => service.setOfficeNumber(text),
			{ placeholder: "+94XXXXXXXXX", keyboardType: "phone-pad" })}

		<Modal visible={showColorModal} animationType="slide" transparent onRequestClose={() => setShowColorModal(false)}>
			<View style={styles.modalBackdrop}>
				<View style={styles.colorSheet}>
					<RNText style={styles.sheetTitle}>Theme colour</RNText>
					<ColorPicker style={{ width: "100%" }} value={themeColor} onComplete={onSelectColor}>
						<Preview style={{ marginBottom: 12 }} />
						<Panel1 style={{ borderRadius: 12 }} />
						<HueSlider style={{ marginTop: 12, borderRadius: 10 }} />
						<Swatches style={{ marginTop: 14 }} />
					</ColorPicker>
					<TouchableOpacity style={styles.primaryButton} onPress={() => setShowColorModal(false)} activeOpacity={0.85} accessibilityRole="button">
						<RNText style={styles.primaryButtonText}>Use this colour</RNText>
					</TouchableOpacity>
				</View>
			</View>
		</Modal>

		<RBSheet draggable dragOnContent key="deleteConfirm" ref={refRBSheetDeleteConfirm} height={290} customStyles={{ container: styles.sheet }}>
			<View style={styles.sheetBody}>
				<View style={styles.confirmIcon}>
					<MaterialIcons name="warning-amber" size={28} color="#DC2626" />
				</View>
				<RNText style={styles.confirmTitle}>Delete {service.name || "this transport service"}?</RNText>
				<RNText style={styles.confirmText}>The transport service and all its buses will be removed permanently. This can't be undone.</RNText>
				<View style={styles.confirmActions}>
					<TouchableOpacity style={styles.confirmCancel} onPress={() => refRBSheetDeleteConfirm.current?.close()} disabled={deleting} activeOpacity={0.8} accessibilityRole="button">
						<RNText style={styles.confirmCancelText}>Cancel</RNText>
					</TouchableOpacity>
					<TouchableOpacity style={[styles.confirmDelete, deleting && { opacity: 0.6 }]} onPress={onDeletePress} disabled={deleting} activeOpacity={0.85} accessibilityRole="button">
						{deleting ? (
							<ActivityIndicator size="small" color="#FFFFFF" />
						) : (
							<>
								<MaterialIcons name="delete-outline" size={18} color="#FFFFFF" />
								<RNText style={styles.confirmDeleteText}>Delete</RNText>
							</>
						)}
					</TouchableOpacity>
				</View>
			</View>
		</RBSheet>
		</View>
	);
};

const styles = StyleSheet.create({
	returnNote: { flexDirection: "row", alignItems: "center", gap: 8, padding: 12, marginBottom: 12, borderRadius: 12, backgroundColor: "#EEF2FF", borderWidth: 1, borderColor: "#C7D2FE" },
	returnNoteText: { flex: 1, fontSize: 13, color: "#3730A3" },
	screen: {
		flex: 1,
		backgroundColor: "#F5F7FF",
	},
	content: {
		padding: 14,
		paddingBottom: 24,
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

	// Header
	heroCard: {
		backgroundColor: "#FFFFFF",
		borderRadius: 22,
		overflow: "hidden",
		marginBottom: 6,
		shadowColor: "#312E81",
		shadowOffset: { width: 0, height: 8 },
		shadowOpacity: 0.1,
		shadowRadius: 16,
		elevation: 5,
	},
	heroBand: {
		height: 64,
	},
	heroBody: {
		alignItems: "center",
		paddingHorizontal: 16,
		paddingBottom: 16,
		marginTop: -36,
	},
	logo: {
		width: 72,
		height: 72,
		borderRadius: 20,
		borderWidth: 4,
		borderColor: "#FFFFFF",
		alignItems: "center",
		justifyContent: "center",
	},
	logoText: {
		color: "#FFFFFF",
		fontSize: 24,
		fontWeight: "900",
	},
	heroName: {
		marginTop: 10,
		fontSize: 21,
		fontWeight: "800",
		color: "#111827",
		textAlign: "center",
	},
	heroLine: {
		flexDirection: "row",
		alignItems: "center",
		marginTop: 6,
		paddingHorizontal: 10,
	},
	heroLineText: {
		marginLeft: 4,
		fontSize: 14,
		color: "#6B7280",
		textAlign: "center",
		flexShrink: 1,
	},
	heroStats: {
		flexDirection: "row",
		alignSelf: "stretch",
		backgroundColor: "#F8FAFF",
		borderRadius: 14,
		paddingVertical: 10,
		marginTop: 16,
	},
	heroStat: {
		flex: 1,
		alignItems: "center",
	},
	heroStatValue: {
		fontSize: 18,
		fontWeight: "800",
		color: "#111827",
	},
	heroStatLabel: {
		marginTop: 1,
		fontSize: 11,
		fontWeight: "700",
		color: "#9CA3AF",
		textTransform: "uppercase",
		letterSpacing: 0.4,
	},
	heroStatDivider: {
		width: 1,
		backgroundColor: "#E5E7EB",
	},

	// Sections
	sectionTitle: {
		fontSize: 12,
		fontWeight: "800",
		color: "#6B7280",
		textTransform: "uppercase",
		letterSpacing: 0.6,
		marginTop: 16,
		marginBottom: 8,
		marginLeft: 4,
	},
	card: {
		backgroundColor: "#FFFFFF",
		borderRadius: 18,
		paddingHorizontal: 14,
		shadowColor: "#312E81",
		shadowOffset: { width: 0, height: 4 },
		shadowOpacity: 0.08,
		shadowRadius: 10,
		elevation: 3,
	},
	row: {
		flexDirection: "row",
		alignItems: "center",
		paddingVertical: 12,
	},
	rowDivider: {
		borderBottomWidth: 1,
		borderBottomColor: "#F3F4F6",
	},
	rowIcon: {
		width: 36,
		height: 36,
		borderRadius: 10,
		alignItems: "center",
		justifyContent: "center",
		marginRight: 12,
	},
	rowTitle: {
		fontSize: 15,
		fontWeight: "700",
		color: "#1F2937",
	},
	rowSubtitle: {
		fontSize: 13,
		color: "#6B7280",
		marginTop: 1,
	},
	rowError: {
		fontSize: 12,
		color: "#B91C1C",
		marginTop: 2,
		fontWeight: "600",
	},
	areaEmpty: {
		fontSize: 13,
		color: "#6B7280",
		paddingTop: 12,
		paddingBottom: 4,
	},
	parkingOpen: { flex: 1, flexDirection: "row", alignItems: "center" },
	parkingMapHint: { flexDirection: "row", alignItems: "center", gap: 3, marginTop: 2 },
	parkingMapText: { fontSize: 12, fontWeight: "600", color: "#1D4ED8" },
	defaultBadge: { flexDirection: "row", alignItems: "center", alignSelf: "flex-start", gap: 3, marginTop: 3, paddingHorizontal: 6, paddingVertical: 1, borderRadius: 6, backgroundColor: "#FEF3C7" },
	defaultBadgeText: { fontSize: 10, fontWeight: "800", color: "#B45309", letterSpacing: 0.4 },
	defaultOn: { backgroundColor: "#FEF3C7" },
	areaRemove: {
		width: 32,
		height: 32,
		borderRadius: 16,
		alignItems: "center",
		justifyContent: "center",
		backgroundColor: "#F3F4F6",
		marginLeft: 8,
	},
	countPill: {
		backgroundColor: "#EEF2FF",
		borderRadius: 10,
		paddingHorizontal: 8,
		paddingVertical: 2,
		marginRight: 4,
	},
	countPillText: {
		fontSize: 12,
		fontWeight: "800",
		color: PRIMARY,
	},
	swatch: {
		width: 26,
		height: 26,
		borderRadius: 8,
		borderWidth: 2,
		borderColor: "#FFFFFF",
		shadowColor: "#000",
		shadowOffset: { width: 0, height: 1 },
		shadowOpacity: 0.2,
		shadowRadius: 2,
		elevation: 2,
		marginRight: 6,
	},
	deleteLink: {
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "center",
		marginTop: 24,
		paddingVertical: 12,
	},
	deleteLinkText: {
		marginLeft: 6,
		color: "#DC2626",
		fontSize: 15,
		fontWeight: "700",
	},

	// Footer
	footer: {
		paddingHorizontal: 16,
		paddingTop: 10,
		paddingBottom: 24,
		backgroundColor: "#FFFFFF",
		borderTopWidth: 1,
		borderTopColor: "#EEF0F5",
	},
	unsavedRow: {
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "center",
		marginBottom: 8,
	},
	unsavedDot: {
		width: 8,
		height: 8,
		borderRadius: 4,
		backgroundColor: "#F59E0B",
		marginRight: 6,
	},
	unsavedText: {
		fontSize: 13,
		fontWeight: "700",
		color: "#B45309",
	},
	saveButton: {
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "center",
		minHeight: 50,
		borderRadius: 14,
		backgroundColor: PRIMARY,
		shadowColor: PRIMARY,
		shadowOffset: { width: 0, height: 4 },
		shadowOpacity: 0.25,
		shadowRadius: 8,
		elevation: 4,
	},
	saveButtonText: {
		color: "#FFFFFF",
		fontSize: 16,
		fontWeight: "700",
		marginLeft: 8,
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
		marginBottom: 14,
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
	primaryButton: {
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
	},
	modalBackdrop: {
		flex: 1,
		justifyContent: "flex-end",
		backgroundColor: "rgba(17,24,39,0.45)",
	},
	colorSheet: {
		backgroundColor: "#FFFFFF",
		borderTopLeftRadius: 20,
		borderTopRightRadius: 20,
		padding: 20,
		paddingBottom: 32,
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

export default observer(TransportService);
