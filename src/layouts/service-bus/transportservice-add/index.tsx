import { useRoute } from "@react-navigation/native";
import React,{useState} from "react";
import { StyleSheet, View, Modal, TextInput, ScrollView, Text as RNText, TouchableOpacity, ActivityIndicator, Alert, KeyboardAvoidingView, Platform } from "react-native";
import AppStore from "../../../store/AppStore";
import { ParkingLocationsCard, parkingProblem } from "../../../components/parking-locations-card.component";
import { observer } from "mobx-react";
import { useStore } from "mobx-store-provider";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";

import ColorPicker, { Panel1, Swatches, Preview, HueSlider } from 'reanimated-color-picker';

import axios, { AxiosRequestConfig, RawAxiosRequestHeaders } from 'axios';
import { BASE_URL } from '../../../config';

const PRIMARY = "#4F46E5";

// Quick picks for the theme colour; anything else comes from the custom picker.
const PRESET_COLORS = ["#142169", "#4F46E5", "#0E7490", "#047857", "#B45309", "#B91C1C", "#BE185D", "#6D28D9", "#1F2937"];

const initials = (name: string): string =>
	(name || "").trim().split(/\s+/).slice(0, 2).map(part => part[0]?.toUpperCase() || "").join("");

const TransportServiceAdd = ({ navigation }): React.ReactElement => {
	// returnTo: "BusAdd" when opened from Add Bus, which then gets the new service.
	const route = useRoute<any>();

	const appStore = useStore(AppStore);
	const service = appStore.transportService;

	const [focused, setFocused] = useState<string>("");
	const [nameErrorMessage, setNameErrorMessage] = useState<string>("");
	const [ownerErrorMessage, setOwnerErrorMessage] = useState<string>("");
	const [parkingError, setParkingError] = useState<string>("");
	const [showModal, setShowModal] = useState(false);
	const [submitting, setSubmitting] = useState(false);

	const client = axios.create({
		baseURL: BASE_URL
	});

	const themeColor = service.themeColor || "#142169";
	const ownerCount = (service.owners || []).length;
	const driverCount = (service.drivers || []).length;
	const vehicleCount = (service.vehicles || []).length;

	const isValidValues = (): boolean => {
		let inputValid = true;
		if(!service.name?.trim()){
			setNameErrorMessage("Enter the transport service name");
			inputValid = false;
		}
		if(service.owners && service.owners.length < 1){
			setOwnerErrorMessage("Add at least one owner");
			inputValid = false;
		}
		const parking = parkingProblem(service.parkingLocations);
		setParkingError(parking);
		if (parking) inputValid = false;
		return inputValid;
	};

	const onSelectColor = ({ hex }) => {
		service.setThemeColor(hex);
	};

	const onCreatePress = async() => {
		if(!isValidValues()){
			return;
		}
		const config: AxiosRequestConfig = {
			headers: {
			  'Accept': 'application/json',
			  'token': appStore.user.accessToken
			} as RawAxiosRequestHeaders,
		};
		setSubmitting(true);
		try {
			await client.post(`/transportServices/create`, service, config);
			const name = service.name.trim();
			service.reset();
			if (route.params?.returnTo === "BusAdd") {
				navigation.popTo("BusAdd", { newTransportServiceName: name, returnedAt: Date.now() }, { merge: true });
			} else {
				navigation && navigation.navigate("TransportServiceList");
			}
		} catch(err: any) {
			console.log(err);
			Alert.alert("Could not create", err?.response?.data?.message || "Please check your connection and try again.");
		} finally {
			setSubmitting(false);
		}
	};

	const renderField = (
		key: string,
		label: string,
		icon: string,
		value: string,
		onChange: (text: string) => void,
		inputProps: any = {},
		options: { required?: boolean; error?: string; hint?: string } = {},
	) => (
		<View style={styles.field}>
			<RNText style={styles.fieldLabel}>
				{label}{options.required && <RNText style={styles.required}> *</RNText>}
			</RNText>
			<View style={[
				styles.inputWrap,
				focused === key && styles.inputWrapFocused,
				!!options.error && styles.inputWrapError,
			]}>
				<MaterialIcons name={icon as any} size={18} color={focused === key ? PRIMARY : "#9CA3AF"} />
				<TextInput
					style={styles.input}
					value={value}
					onChangeText={onChange}
					onFocus={() => setFocused(key)}
					onBlur={() => setFocused("")}
					placeholderTextColor="#9CA3AF"
					selectionColor={PRIMARY}
					accessibilityLabel={label}
					{...inputProps}
				/>
			</View>
			{!!options.error ? (
				<RNText style={styles.errorText}>{options.error}</RNText>
			) : !!options.hint ? (
				<RNText style={styles.hintText}>{options.hint}</RNText>
			) : null}
		</View>
	);

	const renderRow = (
		icon: string,
		iconColor: string,
		iconBg: string,
		title: string,
		subtitle: string,
		count: number,
		onPress: () => void,
		options: { error?: string; required?: boolean; last?: boolean } = {},
	) => (
		<TouchableOpacity
			style={[styles.row, !options.last && styles.rowDivider]}
			onPress={onPress}
			activeOpacity={0.75}
			accessibilityRole="button"
			accessibilityLabel={`${title}, ${count}`}>
			<View style={[styles.rowIcon, { backgroundColor: iconBg }]}>
				<MaterialIcons name={icon as any} size={19} color={iconColor} />
			</View>
			<View style={{ flex: 1 }}>
				<RNText style={styles.rowTitle}>
					{title}{options.required && <RNText style={styles.required}> *</RNText>}
				</RNText>
				{options.error
					? <RNText style={styles.rowError}>{options.error}</RNText>
					: <RNText style={styles.rowSubtitle}>{subtitle}</RNText>}
			</View>
			<View style={[styles.countPill, count === 0 && styles.countPillEmpty]}>
				<RNText style={[styles.countPillText, count === 0 && styles.countPillTextEmpty]}>{count}</RNText>
			</View>
			<MaterialIcons name="chevron-right" size={22} color="#9CA3AF" />
		</TouchableOpacity>
	);

	return (
		<KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === "ios" ? "padding" : undefined}>
		<ScrollView style={styles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">

			{/* Live preview */}
			<View style={styles.previewCard}>
				<View style={[styles.previewBand, { backgroundColor: themeColor }]} />
				<View style={styles.previewBody}>
					<View style={[styles.logo, { backgroundColor: themeColor }]}>
						{initials(service.name)
							? <RNText style={styles.logoText}>{initials(service.name)}</RNText>
							: <MaterialIcons name="business" size={28} color="#FFFFFF" />}
					</View>
					<RNText style={[styles.previewName, !service.name && styles.previewPlaceholder]} numberOfLines={2}>
						{service.name || "Your transport service"}
					</RNText>
					<RNText style={styles.previewHint}>
						{service.address || "This is how it will look in lists"}
					</RNText>
				</View>
			</View>

			{/* Details */}
			<RNText style={styles.sectionTitle}>Details</RNText>
			<View style={styles.card}>
				{renderField("name", "Name", "business", service.name,
					(text) => { service.setName(text); if (nameErrorMessage) setNameErrorMessage(""); },
					{ placeholder: "e.g. Janaka Express", autoCapitalize: "words" },
					{ required: true, error: nameErrorMessage })}
				{renderField("address", "Address", "place", service.address,
					(text) => service.setAddress(text),
					{ placeholder: "e.g. Homagama" },
					{ hint: "Town or office address passengers will recognise" })}
				{renderField("officeNumber", "Office number", "call", service.officeNumber,
					(text) => service.setOfficeNumber(text),
					{ placeholder: "e.g. 0112XXXXXX", keyboardType: "phone-pad" })}

				<RNText style={styles.fieldLabel}>Theme colour</RNText>
				<View style={styles.swatchRow}>
					{PRESET_COLORS.map(color => {
						const active = color.toLowerCase() === themeColor.toLowerCase();
						return (
							<TouchableOpacity
								key={color}
								style={[styles.swatch, { backgroundColor: color }, active && styles.swatchActive]}
								onPress={() => service.setThemeColor(color)}
								accessibilityRole="button"
								accessibilityLabel={`Colour ${color}`}
								accessibilityState={{ selected: active }}>
								{active && <MaterialIcons name="check" size={16} color="#FFFFFF" />}
							</TouchableOpacity>
						);
					})}
					<TouchableOpacity
						style={[styles.swatch, styles.swatchCustom]}
						onPress={() => setShowModal(true)}
						accessibilityRole="button"
						accessibilityLabel="Custom colour">
						<MaterialIcons name="palette" size={16} color="#6D28D9" />
					</TouchableOpacity>
				</View>
			</View>

			{/* People and fleet */}
			<RNText style={styles.sectionTitle}>People & fleet</RNText>
			<View style={styles.card}>
				{renderRow("admin-panel-settings", PRIMARY, "#EEF2FF", "Owners", "Who can manage this service", ownerCount,
					() => { setOwnerErrorMessage(""); navigation.navigate("TransportserviceOwners"); },
					{ required: true, error: ownerErrorMessage })}
				{renderRow("badge", "#B45309", "#FEF3C7", "Drivers", "Optional, can be added later", driverCount,
					() => navigation.navigate("TransportServiceDrivers"))}
				{renderRow("airport-shuttle", "#047857", "#ECFDF5", "Vehicles", "Optional, can be added later", vehicleCount,
					() => navigation.navigate("TransportServiceVehicles"), { last: true })}
			</View>

			{/* Parking locations: one of them is the default, needed to create the service */}
			<RNText style={styles.sectionTitle}>Parking locations<RNText style={styles.required}> *</RNText></RNText>
			<ParkingLocationsCard returnRoute="TransportServiceAdd" error={parkingError} onChange={() => setParkingError("")} />
		</ScrollView>

		<View style={styles.footer}>
			<TouchableOpacity
				style={[styles.createButton, submitting && { opacity: 0.6 }]}
				onPress={onCreatePress}
				disabled={submitting}
				activeOpacity={0.85}
				accessibilityRole="button"
				accessibilityLabel="Create transport service">
				{submitting ? (
					<ActivityIndicator size="small" color="#FFFFFF" />
				) : (
					<>
						<MaterialIcons name="add-business" size={20} color="#FFFFFF" />
						<RNText style={styles.createButtonText}>Create Transport Service</RNText>
					</>
				)}
			</TouchableOpacity>
		</View>

		<Modal visible={showModal} animationType="slide" transparent onRequestClose={() => setShowModal(false)}>
			<View style={styles.modalBackdrop}>
				<View style={styles.colorSheet}>
					<RNText style={styles.sheetTitle}>Custom colour</RNText>
					<ColorPicker style={{ width: "100%" }} value={themeColor} onComplete={onSelectColor}>
						<Preview style={{ marginBottom: 12 }} />
						<Panel1 style={{ borderRadius: 12 }} />
						<HueSlider style={{ marginTop: 12, borderRadius: 10 }} />
						<Swatches style={{ marginTop: 14 }} />
					</ColorPicker>
					<TouchableOpacity style={styles.primaryButton} onPress={() => setShowModal(false)} activeOpacity={0.85} accessibilityRole="button">
						<RNText style={styles.primaryButtonText}>Use this colour</RNText>
					</TouchableOpacity>
				</View>
			</View>
		</Modal>
		</KeyboardAvoidingView>
	);
};

const styles = StyleSheet.create({
	screen: {
		flex: 1,
		backgroundColor: "#F5F7FF",
	},
	content: {
		padding: 14,
		paddingBottom: 24,
	},

	// Preview
	previewCard: {
		backgroundColor: "#FFFFFF",
		borderRadius: 22,
		overflow: "hidden",
		shadowColor: "#312E81",
		shadowOffset: { width: 0, height: 8 },
		shadowOpacity: 0.1,
		shadowRadius: 16,
		elevation: 5,
	},
	previewBand: {
		height: 56,
	},
	previewBody: {
		alignItems: "center",
		paddingHorizontal: 16,
		paddingBottom: 16,
		marginTop: -34,
	},
	logo: {
		width: 68,
		height: 68,
		borderRadius: 20,
		borderWidth: 4,
		borderColor: "#FFFFFF",
		alignItems: "center",
		justifyContent: "center",
	},
	logoText: {
		color: "#FFFFFF",
		fontSize: 22,
		fontWeight: "900",
	},
	previewName: {
		marginTop: 8,
		fontSize: 19,
		fontWeight: "800",
		color: "#111827",
		textAlign: "center",
	},
	previewPlaceholder: {
		color: "#9CA3AF",
	},
	previewHint: {
		marginTop: 3,
		fontSize: 13,
		color: "#6B7280",
		textAlign: "center",
	},

	// Sections
	sectionTitle: {
		fontSize: 12,
		fontWeight: "800",
		color: "#6B7280",
		textTransform: "uppercase",
		letterSpacing: 0.6,
		marginTop: 18,
		marginBottom: 8,
		marginLeft: 4,
	},
	card: {
		backgroundColor: "#FFFFFF",
		borderRadius: 18,
		paddingHorizontal: 14,
		paddingVertical: 6,
		shadowColor: "#312E81",
		shadowOffset: { width: 0, height: 4 },
		shadowOpacity: 0.08,
		shadowRadius: 10,
		elevation: 3,
	},

	// Fields
	field: {
		marginTop: 8,
		marginBottom: 6,
	},
	fieldLabel: {
		fontSize: 13,
		fontWeight: "700",
		color: "#374151",
		marginBottom: 6,
		marginTop: 4,
	},
	required: {
		color: "#DC2626",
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
	errorText: {
		color: "#B91C1C",
		fontSize: 12,
		fontWeight: "600",
		marginTop: 4,
	},
	hintText: {
		color: "#9CA3AF",
		fontSize: 12,
		marginTop: 4,
	},
	swatchRow: {
		flexDirection: "row",
		flexWrap: "wrap",
		marginBottom: 10,
	},
	swatch: {
		width: 34,
		height: 34,
		borderRadius: 10,
		alignItems: "center",
		justifyContent: "center",
		marginRight: 8,
		marginBottom: 8,
	},
	swatchActive: {
		borderWidth: 3,
		borderColor: "#FFFFFF",
		shadowColor: "#000",
		shadowOffset: { width: 0, height: 2 },
		shadowOpacity: 0.3,
		shadowRadius: 3,
		elevation: 4,
	},
	swatchCustom: {
		backgroundColor: "#F5F3FF",
		borderWidth: 1,
		borderColor: "#DDD6FE",
		borderStyle: "dashed",
	},

	// Rows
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
		fontSize: 12,
		color: "#6B7280",
		marginTop: 1,
	},
	rowError: {
		fontSize: 12,
		color: "#B91C1C",
		fontWeight: "600",
		marginTop: 1,
	},
	countPill: {
		backgroundColor: "#EEF2FF",
		borderRadius: 10,
		paddingHorizontal: 8,
		paddingVertical: 2,
		marginRight: 4,
	},
	countPillEmpty: {
		backgroundColor: "#F3F4F6",
	},
	countPillText: {
		fontSize: 12,
		fontWeight: "800",
		color: PRIMARY,
	},
	countPillTextEmpty: {
		color: "#9CA3AF",
	},

	// Footer
	footer: {
		paddingHorizontal: 16,
		paddingTop: 12,
		paddingBottom: 24,
		backgroundColor: "#FFFFFF",
		borderTopWidth: 1,
		borderTopColor: "#EEF0F5",
	},
	createButton: {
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
	createButtonText: {
		color: "#FFFFFF",
		fontSize: 16,
		fontWeight: "700",
		marginLeft: 8,
	},

	// Colour modal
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
	sheetTitle: {
		fontSize: 17,
		fontWeight: "800",
		color: "#1E1B4B",
		textAlign: "center",
		marginBottom: 14,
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
});

export default observer(TransportServiceAdd);
