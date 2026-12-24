import React, { useEffect, useRef, useState } from "react";
import { StyleSheet, View, TextInput, ScrollView, ActivityIndicator, TouchableOpacity, Text, Alert } from "react-native";
import { useRoute } from "@react-navigation/native";
import { observer } from "mobx-react";
import { useStore } from "mobx-store-provider";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { GooglePlacesAutocomplete } from "react-native-google-places-autocomplete";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import axios, { AxiosRequestConfig, RawAxiosRequestHeaders } from "axios";

import AppStore from "../../../store/AppStore";
import { routeTypes } from "../../../app/routes-common";
import { VehicleSelectDropdown, SelectedVehicle } from "../../../components/vehicle-select-dropdown.component";
import { TransportServiceSelectDropdown, SelectedTransportService } from "../../../components/transport-service-select-dropdown.component";
import { BASE_URL } from "../../../config";

const PRIMARY = "#4F46E5";
const GOOGLE_PLACES_KEY = "AIzaSyDmFlx79dIq9lzTupQGttpE8m8eQ5ZS5yA";
const client = axios.create({ baseURL: BASE_URL, timeout: 30000 });

type Errors = {
	transportService?: string;
	vehicle?: string;
	title?: string;
	journey?: string;
	returnJourney?: string;
};

const BusAdd = ({ navigation }): React.ReactElement => {

	const appStore = useStore(AppStore);
	const bus = appStore.bus;
	const route = useRoute<any>();
	const insets = useSafeAreaInsets();
	const refAutoComplete = useRef<any>(null);

	// The route type comes from the bus home tile (via the bus list) that opened this screen.
	const routeType: string = route.params?.routeType || bus.routeType || routeTypes[0].name;

	const [errors, setErrors] = useState<Errors>({});
	const [titleFocused, setTitleFocused] = useState(false);
	const [submitting, setSubmitting] = useState(false);
	const [noServices, setNoServices] = useState(false);
	// Index of the stop a new place is inserted after; -1 adds to the end.
	const [selectedStopping, setSelectedStopping] = useState<number>(-1);
	// The chosen vehicle, kept for the seats/type summary (the bus only stores its id and reg. no).
	const [selectedVehicle, setSelectedVehicle] = useState<SelectedVehicle | null>(null);

	const clearError = (key: keyof Errors) => setErrors((e) => (e[key] ? { ...e, [key]: undefined } : e));

	useEffect(() => {
		bus.setRouteType(routeType);
	}, [routeType]);

	// A vehicle belongs to one transport service, so changing the service clears the chosen vehicle.
	const onTransportServiceChange = React.useCallback((service: SelectedTransportService | null): void => {
		const id = service ? service._id : "";
		if (appStore.bus.transportServiceId !== id) {
			appStore.bus.setVehicleId("");
			appStore.bus.setRegistrationNumber("");
			setSelectedVehicle(null);
		}
		appStore.bus.setTransportServiceId(id);
		appStore.bus.setTransportServiceName(service ? service.name : "");
		if (service) setErrors((e) => ({ ...e, transportService: undefined }));
	}, []);

	const onTransportServicesLoaded = React.useCallback((count: number): void => {
		setNoServices(count === 0);
	}, []);

	// The bus's reg. no comes from the chosen vehicle; seats and type are shown from the vehicle itself.
	const onVehicleChange = React.useCallback((vehicle: SelectedVehicle | null): void => {
		appStore.bus.setVehicleId(vehicle ? vehicle.id : "");
		appStore.bus.setRegistrationNumber(vehicle ? vehicle.regNumber : "");
		setSelectedVehicle(vehicle);
		setErrors((e) => ({ ...e, vehicle: undefined }));
	}, []);

	// Adding a transport service or a vehicle comes back here with what was added, which is then chosen.
	const [serviceReload, setServiceReload] = useState(0);
	const [vehicleReload, setVehicleReload] = useState(0);
	useEffect(() => {
		if (!route.params?.returnedAt) return;
		if (route.params?.newTransportServiceName) setServiceReload(route.params.returnedAt);
		if (route.params?.newVehicleRegNumber !== undefined) setVehicleReload(route.params.returnedAt);
	}, [route.params?.returnedAt]);

	const onCreateTransportService = () => {
		appStore.transportService.reset();
		appStore.transportService.addOwner(appStore.user.name, appStore.user.mobileNumber);
		navigation.navigate("TransportServiceAdd", { returnTo: "BusAdd" });
	};

	// Vehicles are added on the transport service's own page, saved with its Save Changes.
	const onAddVehicle = () => {
		navigation.navigate("TransportService", { id: bus.transportServiceId, returnTo: "BusAdd", openVehicles: true });
	};

	const validate = (): boolean => {
		const next: Errors = {};
		if (!bus.transportServiceId) next.transportService = "Choose a transport service";
		if (!bus.vehicleId) next.vehicle = "Choose a vehicle";
		else if (!bus.registrationNumber) next.vehicle = "This vehicle has no registration number. Add one on the transport service's vehicles page.";
		if (!bus.title?.trim()) next.title = "Title is required";
		if ((bus.journey?.stoppings?.length || 0) < 2) next.journey = "Add at least 2 stops";
		if ((bus.returnJourney?.stoppings?.length || 0) < 2) next.returnJourney = "Add at least 2 stops";
		setErrors(next);
		return Object.keys(next).length === 0;
	};

	const onCreatePress = async () => {
		if (submitting || !validate()) return;
		const config: AxiosRequestConfig = {
			headers: { Accept: "application/json", token: appStore.user.accessToken } as RawAxiosRequestHeaders,
		};
		setSubmitting(true);
		try {
			const response = await client.post(`/buses/create`, bus, config);
			if (response.data?.success === "false") throw new Error(response.data?.message || "The server refused the bus");
			bus.reset();
			navigation.navigate("BusHome", { reload: true });
		} catch (err: any) {
			Alert.alert("Couldn't create bus", err?.message || "Please check your connection and try again.");
		} finally {
			setSubmitting(false);
		}
	};

	// Tapping a stop selects it so the next place is inserted after it; tapping again deselects.
	const onStopPress = (index: number) => setSelectedStopping((prev) => (prev === index ? -1 : index));

	const onStopDelete = (index: number) => {
		bus.deleteStopping(index);
		setSelectedStopping((prev) => (prev === index ? -1 : prev > index ? prev - 1 : prev));
	};

	// Adds the picked place by name: after the selected stop, or at the end.
	const onPlacePicked = (data: any) => {
		const description: string = data?.description || data?.structured_formatting?.main_text || "";
		const address = description.split(",")[0].trim();
		refAutoComplete.current?.setAddressText("");
		if (!address) return;
		if (selectedStopping >= 0 && selectedStopping < bus.stoppings.length) {
			bus.addStoppingAtIndex(address, selectedStopping + 1);
			setSelectedStopping(-1);
		} else {
			bus.addStopping(address);
		}
	};

	const stops: any[] = bus.stoppings.slice();
	const journeyStops = bus.journey?.stoppings?.length || 0;
	const returnStops = bus.returnJourney?.stoppings?.length || 0;
	const drivers = bus.drivers?.length || 0;
	const passengers = bus.passengers?.length || 0;

	const renderNavRow = (opts: {
		icon: keyof typeof MaterialIcons.glyphMap;
		tint: string;
		color: string;
		title: string;
		value: string;
		error?: string;
		onPress: () => void;
		last?: boolean;
	}) => (
		<View>
			<TouchableOpacity style={styles.navRow} activeOpacity={0.7} onPress={opts.onPress}>
				<View style={[styles.iconTile, { backgroundColor: opts.tint }]}>
					<MaterialIcons name={opts.icon} size={20} color={opts.color} />
				</View>
				<View style={styles.rowBody}>
					<Text style={styles.rowTitle}>{opts.title}</Text>
					<Text style={[styles.rowValue, opts.error && { color: "#DC2626" }]}>{opts.error || opts.value}</Text>
				</View>
				<MaterialIcons name="chevron-right" size={22} color="#9CA3AF" />
			</TouchableOpacity>
			{!opts.last ? <View style={styles.divider} /> : null}
		</View>
	);

	return (
		<View style={styles.container}>
			<ScrollView
				keyboardShouldPersistTaps="handled"
				contentContainerStyle={[styles.content, { paddingBottom: 110 + insets.bottom }]}>

				{/* Operator */}
				<Text style={styles.sectionTitle}>OPERATOR</Text>
				<View style={[styles.card, { zIndex: 20 }]}>
					<Text style={styles.fieldLabel}>Transport service <Text style={styles.required}>*</Text></Text>
					<TransportServiceSelectDropdown
						token={appStore.user.accessToken}
						value={bus.transportServiceId}
						onChange={onTransportServiceChange}
						onLoaded={onTransportServicesLoaded}
						reloadKey={serviceReload}
						pickName={route.params?.newTransportServiceName}
						preferId={appStore.user.defaultTransportServiceId}
						autoSelectFirst/>
					{errors.transportService ? <FieldError text={errors.transportService} /> : null}
					<TouchableOpacity style={styles.inlineAction} onPress={onCreateTransportService} accessibilityRole="button">
						<MaterialIcons name="add-business" size={18} color={PRIMARY} />
						<Text style={styles.inlineActionText}>{noServices ? "Create a transport service first" : "New transport service"}</Text>
					</TouchableOpacity>

					<View style={[{ marginTop: 16, zIndex: 10 }]}>
						<Text style={styles.fieldLabel}>Vehicle <Text style={styles.required}>*</Text></Text>
						<VehicleSelectDropdown
							token={appStore.user.accessToken}
							transportServiceId={bus.transportServiceId}
							value={bus.vehicleId}
							onChange={onVehicleChange}
							reloadKey={vehicleReload}
							pickRegNumber={route.params?.newVehicleRegNumber}/>
						{errors.vehicle ? <FieldError text={errors.vehicle} /> : null}
						{bus.transportServiceId ? (
							<TouchableOpacity style={styles.inlineAction} onPress={onAddVehicle} accessibilityRole="button">
								<MaterialIcons name="add-circle-outline" size={18} color={PRIMARY} />
								<Text style={styles.inlineActionText} numberOfLines={1}>Add a vehicle to {bus.transportServiceName || "this transport service"}</Text>
							</TouchableOpacity>
						) : null}
					</View>

					{bus.vehicleId ? (
						<View style={styles.factsRow}>
							<View style={styles.fact}>
								<Text style={styles.factLabel}>Reg. No</Text>
								{bus.registrationNumber ? (
									<View style={styles.plate}><Text style={styles.plateText}>{bus.registrationNumber}</Text></View>
								) : <Text style={styles.factMissing}>Not set</Text>}
							</View>
							<View style={styles.fact}>
								<Text style={styles.factLabel}>Seats</Text>
								<Text style={styles.factValue}>{selectedVehicle?.seats ? selectedVehicle.seats : "—"}</Text>
							</View>
							<View style={styles.fact}>
								<Text style={styles.factLabel}>Type</Text>
								<Text style={styles.factValue} numberOfLines={1}>{selectedVehicle?.vehicleType || "—"}</Text>
							</View>
						</View>
					) : null}
				</View>

				{/* Details */}
				<Text style={styles.sectionTitle}>DETAILS</Text>
				<View style={styles.card}>
					<Text style={styles.fieldLabel}>Title <Text style={styles.required}>*</Text></Text>
					<View style={[styles.inputBox, titleFocused && styles.inputBoxFocused, errors.title && styles.inputBoxError]}>
						<MaterialIcons name="title" size={18} color={titleFocused ? PRIMARY : "#9CA3AF"} />
						<TextInput
							style={styles.input}
							placeholder="Kandy to Colombo"
							placeholderTextColor="#9CA3AF"
							value={bus.title}
							onChangeText={(v) => { bus.setTitle(v); if (v.trim()) clearError("title"); }}
							onFocus={() => setTitleFocused(true)}
							onBlur={() => setTitleFocused(false)}
							selectionColor={PRIMARY}
							cursorColor={PRIMARY}
						/>
					</View>
					{errors.title ? <FieldError text={errors.title} /> : null}
				</View>

				{/* Stopping locations */}
				<View style={styles.sectionHeader}>
					<Text style={styles.sectionTitle}>STOPPING LOCATIONS</Text>
					{stops.length > 0 ? <Text style={styles.sectionCount}>{stops.length}</Text> : null}
				</View>
				<View style={[styles.card, { zIndex: 5 }]}>
					{stops.length === 0 ? (
						<View style={styles.stopsEmpty}>
							<MaterialIcons name="add-location-alt" size={22} color="#A5B4FC" />
							<Text style={styles.stopsEmptyText}>Search below to add the places this bus serves.</Text>
						</View>
					) : (
						<View style={styles.timeline}>
							{stops.map((stop, index) => {
								const first = index === 0;
								const last = index === stops.length - 1;
								const active = index === selectedStopping;
								return (
									<View key={`${stop.place}_${index}`}>
										<TouchableOpacity
											style={[styles.stopRow, active && styles.stopRowActive]}
											activeOpacity={0.7}
											onPress={() => onStopPress(index)}>
											<View style={styles.rail}>
												{!first ? <View style={styles.railTop} /> : null}
												<View style={[
													styles.dot,
													first && { borderColor: "#16A34A", backgroundColor: "#16A34A" },
													last && !first && { borderColor: "#DC2626", backgroundColor: "#DC2626" },
												]} />
												{!last ? <View style={styles.railBottom} /> : null}
											</View>
											<Text style={[styles.stopName, (first || last) && { fontWeight: "700" }]} numberOfLines={1}>{stop.place}</Text>
											{active ? (
												<View style={styles.insertPill}>
													<MaterialIcons name="subdirectory-arrow-right" size={12} color={PRIMARY} />
													<Text style={styles.insertPillText}>Insert after</Text>
												</View>
											) : null}
											<TouchableOpacity hitSlop={8} onPress={() => onStopDelete(index)} style={styles.removeBtn}>
												<MaterialIcons name="close" size={16} color="#9CA3AF" />
											</TouchableOpacity>
										</TouchableOpacity>
									</View>
								);
							})}
						</View>
					)}

					<View style={styles.placesWrap}>
						<GooglePlacesAutocomplete
							ref={refAutoComplete}
							placeholder={selectedStopping >= 0 && stops[selectedStopping] ? `Add a stop after ${stops[selectedStopping].place}` : "Search a place to add a stop"}
							minLength={2}
							debounce={200}
							timeout={20000}
							fetchDetails={false}
							predefinedPlaces={[]}
							keyboardShouldPersistTaps="handled"
							enablePoweredByContainer={false}
							onPress={onPlacePicked}
							onFail={(error) => console.log(error)}
							query={{ key: GOOGLE_PLACES_KEY, language: "en", components: "country:lk" }}
							textInputProps={{ selectionColor: PRIMARY, cursorColor: PRIMARY, placeholderTextColor: "#9CA3AF" }}
							renderLeftButton={() => (
								<View style={styles.placesIcon}>
									<MaterialIcons name="add-location-alt" size={18} color={PRIMARY} />
								</View>
							)}
							renderRow={(rowData) => {
								const title = rowData.structured_formatting?.main_text;
								const sub = rowData.structured_formatting?.secondary_text || "";
								const i = sub.lastIndexOf(",");
								return (
									<View style={styles.resultRow}>
										<MaterialIcons name="place" size={16} color={PRIMARY} />
										<View style={{ flex: 1, marginLeft: 8 }}>
											<Text style={styles.resultTitle} numberOfLines={1}>{title}</Text>
											{sub ? <Text style={styles.resultSub} numberOfLines={1}>{i > 0 ? sub.slice(0, i) : sub}</Text> : null}
										</View>
									</View>
								);
							}}
							styles={{
								container: { flex: 0 },
								textInputContainer: { backgroundColor: "#F7F9FC", borderRadius: 10, borderWidth: 1, borderColor: "#E4E9F2", alignItems: "center" },
								textInput: { height: 44, marginBottom: 0, backgroundColor: "transparent", fontSize: 14, color: "#111827", paddingLeft: 0 },
								listView: { backgroundColor: "#fff", borderRadius: 12, marginTop: 6, borderWidth: 1, borderColor: "#EEF0F5" },
								row: { paddingVertical: 10, paddingHorizontal: 12 },
								separator: { height: 1, backgroundColor: "#F3F4F6" },
							}}
						/>
					</View>
					{stops.length > 0 ? <Text style={styles.hint}>Tap a stop to add the next place after it.</Text> : null}
				</View>

				{/* Journeys */}
				<Text style={styles.sectionTitle}>JOURNEYS</Text>
				<View style={styles.listCard}>
					{renderNavRow({
						icon: "arrow-forward", tint: "#D1FAE5", color: "#047857",
						title: "Journey",
						value: journeyStops > 0 ? `${journeyStops} stops` : "Not set up yet",
						error: errors.journey,
						onPress: () => { clearError("journey"); navigation.navigate("BusJourneyList"); },
					})}
					{renderNavRow({
						icon: "u-turn-left", tint: "#CFFAFE", color: "#0E7490",
						title: "Return Journey",
						value: returnStops > 0 ? `${returnStops} stops` : "Not set up yet",
						error: errors.returnJourney,
						onPress: () => { clearError("returnJourney"); navigation.navigate("BusReturnJourneyList"); },
						last: true,
					})}
				</View>

				{/* People */}
				<Text style={styles.sectionTitle}>PEOPLE</Text>
				<View style={styles.listCard}>
					{renderNavRow({
						icon: "badge", tint: "#FEF3C7", color: "#B45309",
						title: "Drivers",
						value: drivers > 0 ? `${drivers} ${drivers === 1 ? "driver" : "drivers"}` : "None added",
						onPress: () => navigation.navigate("BusDriversList", { readOnly: false }),
					})}
					{renderNavRow({
						icon: "groups", tint: "#EEF2FF", color: PRIMARY,
						title: "Passengers",
						value: passengers > 0 ? `${passengers} ${passengers === 1 ? "passenger" : "passengers"}` : "None added",
						onPress: () => navigation.navigate("BusPassengers", { readOnly: false }),
						last: true,
					})}
				</View>
			</ScrollView>

			{/* Sticky action */}
			<View style={[styles.footer, { paddingBottom: 12 + insets.bottom }]}>
				<TouchableOpacity
					style={[styles.primaryBtn, submitting && { opacity: 0.7 }]}
					activeOpacity={0.85}
					disabled={submitting}
					onPress={onCreatePress}>
					{submitting ? <ActivityIndicator color="#fff" /> : <MaterialIcons name="check-circle" size={20} color="#fff" />}
					<Text style={styles.primaryBtnText}>{submitting ? "Creating…" : "Create Bus"}</Text>
				</TouchableOpacity>
			</View>
		</View>
	);
};

const FieldError = ({ text }: { text: string }) => (
	<View style={styles.errorRow}>
		<MaterialIcons name="error-outline" size={14} color="#DC2626" />
		<Text style={styles.errorText}>{text}</Text>
	</View>
);

const shadow = {
	shadowColor: "#312E81",
	shadowOpacity: 0.08,
	shadowRadius: 10,
	shadowOffset: { width: 0, height: 4 },
	elevation: 3,
};

const styles = StyleSheet.create({
	container: { flex: 1, backgroundColor: "#F5F7FF" },
	content: { padding: 16 },

	sectionHeader: { flexDirection: "row", alignItems: "center" },
	sectionTitle: { marginTop: 18, marginBottom: 8, marginLeft: 4, fontSize: 12, fontWeight: "700", color: "#6B7280", letterSpacing: 0.8 },
	sectionCount: { marginTop: 18, marginBottom: 8, marginLeft: 8, fontSize: 11, fontWeight: "800", color: PRIMARY, backgroundColor: "#EEF2FF", borderRadius: 999, paddingHorizontal: 8, paddingVertical: 1, overflow: "hidden" },

	card: { backgroundColor: "#fff", borderRadius: 18, padding: 16, ...shadow },
	listCard: { backgroundColor: "#fff", borderRadius: 18, paddingHorizontal: 14, ...shadow },

	fieldLabel: { fontSize: 13, fontWeight: "600", color: "#374151", marginBottom: 8 },
	required: { color: "#DC2626" },

	inputBox: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: "#F7F9FC", borderRadius: 10, borderWidth: 1, borderColor: "#E4E9F2", paddingHorizontal: 12 },
	inputBoxFocused: { borderColor: PRIMARY, backgroundColor: "#fff" },
	inputBoxError: { borderColor: "#FCA5A5" },
	input: { flex: 1, height: 44, fontSize: 14, color: "#111827" },

	errorRow: { flexDirection: "row", alignItems: "flex-start", gap: 4, marginTop: 6 },
	errorText: { flex: 1, fontSize: 12, color: "#DC2626" },

	inlineAction: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 10, alignSelf: "flex-start", backgroundColor: "#EEF2FF", borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
	inlineActionText: { fontSize: 13, fontWeight: "600", color: PRIMARY },

	factsRow: { flexDirection: "row", marginTop: 14, backgroundColor: "#F5F7FF", borderRadius: 12, padding: 12, gap: 8 },
	fact: { flex: 1 },
	factLabel: { fontSize: 11, fontWeight: "700", color: "#9CA3AF", letterSpacing: 0.5, marginBottom: 4 },
	factValue: { fontSize: 14, fontWeight: "700", color: "#1E1B4B" },
	factMissing: { fontSize: 13, fontWeight: "600", color: "#B45309" },
	plate: { alignSelf: "flex-start", backgroundColor: "#FDE047", borderRadius: 4, paddingHorizontal: 6, paddingVertical: 1, borderWidth: 1, borderColor: "#1E1B4B" },
	plateText: { fontSize: 12, fontWeight: "800", color: "#1E1B4B", letterSpacing: 0.4 },

	stopsEmpty: { flexDirection: "row", alignItems: "center", gap: 8, paddingBottom: 12 },
	stopsEmptyText: { flex: 1, fontSize: 13, color: "#6B7280" },
	timeline: { marginBottom: 12 },
	stopRow: { flexDirection: "row", alignItems: "center", minHeight: 44, borderRadius: 10, paddingRight: 4 },
	stopRowActive: { backgroundColor: "#EEF2FF" },
	rail: { width: 28, alignSelf: "stretch", alignItems: "center", justifyContent: "center" },
	railTop: { position: "absolute", top: 0, bottom: "50%", width: 2, backgroundColor: "#E0E7FF" },
	railBottom: { position: "absolute", top: "50%", bottom: 0, width: 2, backgroundColor: "#E0E7FF" },
	dot: { width: 12, height: 12, borderRadius: 6, borderWidth: 3, borderColor: PRIMARY, backgroundColor: "#fff" },
	stopName: { flex: 1, marginLeft: 6, fontSize: 14, fontWeight: "500", color: "#1E1B4B" },
	insertPill: { flexDirection: "row", alignItems: "center", gap: 2, backgroundColor: "#fff", borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, marginRight: 6 },
	insertPillText: { fontSize: 11, fontWeight: "700", color: PRIMARY },
	removeBtn: { width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center" },

	placesWrap: { zIndex: 5 },
	placesIcon: { height: 44, width: 36, alignItems: "center", justifyContent: "center" },
	// flex: 1 so the text column gets the row's width; otherwise the titles collapse to zero width.
	resultRow: { flex: 1, flexDirection: "row", alignItems: "center" },
	resultTitle: { fontSize: 14, fontWeight: "600", color: "#1E1B4B" },
	resultSub: { fontSize: 12, color: "#6B7280", marginTop: 1 },
	hint: { marginTop: 8, fontSize: 12, color: "#9CA3AF" },

	navRow: { flexDirection: "row", alignItems: "center", paddingVertical: 14 },
	iconTile: { width: 36, height: 36, borderRadius: 10, alignItems: "center", justifyContent: "center" },
	rowBody: { flex: 1, marginLeft: 12 },
	rowTitle: { fontSize: 15, fontWeight: "700", color: "#1E1B4B" },
	rowValue: { fontSize: 12, color: "#6B7280", marginTop: 2 },
	divider: { height: 1, backgroundColor: "#F1F5F9", marginLeft: 48 },

	footer: { position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: 16, paddingTop: 12, backgroundColor: "rgba(245,247,255,0.96)", borderTopWidth: 1, borderTopColor: "#E5E7EB" },
	primaryBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, backgroundColor: PRIMARY, borderRadius: 16, paddingVertical: 15 },
	primaryBtnText: { color: "#fff", fontSize: 16, fontWeight: "700" },
});

export default observer(BusAdd);
