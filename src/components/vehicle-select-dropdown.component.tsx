import React, { memo, useCallback, useEffect, useState } from "react";
import { Text, View, StyleSheet } from "react-native";
import { Image } from "expo-image";
import { MaterialIcons } from "@expo/vector-icons";
import { AutocompleteDropdown } from "react-native-autocomplete-dropdown";
import axios, { AxiosRequestConfig, RawAxiosRequestHeaders } from "axios";
import { getSeatLayoutCapacity } from "../app/seat-layout-capacity";
import { BASE_URL } from "../config";

const PRIMARY = "#4F46E5";
const client = axios.create({ baseURL: BASE_URL });

// Vehicles saved from the app carry an `id`; older ones only have Mongo's `_id`.
export const vehicleKey = (v: any): string => String(v?.id || v?._id || "");
const layoutKey = (l: any): string => String(l?.id || l?._id || "");
// Vehicle photos are stored as server-relative paths; blank uploads end in "/".
export const vehiclePhotoUrl = (path?: string): string =>
	!path || path.endsWith("/") ? "" : path.startsWith("http") ? path : BASE_URL + (path.startsWith("/") ? "" : "/") + path;

// First photo of a transport service's vehicle, found by registration number on the server.
export const busVehiclePhotoUrl = (transportServiceId?: string, regNumber?: string): string =>
	transportServiceId && regNumber?.trim()
		? `${BASE_URL}/transportServices/${transportServiceId}/vehicles/${encodeURIComponent(regNumber.trim())}/photo`
		: "";

export const seatLayoutPhotoUrl = (layoutId?: string): string =>
	layoutId ? `${BASE_URL}/vehicleSeatLayouts/${layoutId}/photos` : "";

export type SelectedVehicle = {
	id: string;
	title: string;
	regNumber: string;
	vehicleType: string;
	vehicleSeatLayoutId: string;
	seats: number;
	// The vehicle's own photos, or its seat layout's photo when it has none.
	photos: string[];
	photo: string;
};

export type ServiceVehicles = { vehicles: SelectedVehicle[]; themeColor: string };

/**
 * Loads a transport service's vehicles with their seat counts (from their seat layouts),
 * plus the service's theme colour. Throws if the vehicles request fails.
 */
export const fetchServiceVehicles = async (token: string, transportServiceId: string): Promise<ServiceVehicles> => {
	const config: AxiosRequestConfig = {
		headers: { Accept: "application/json", token } as RawAxiosRequestHeaders,
	};
	const [serviceRes, sharedRes, ownRes] = await Promise.allSettled([
		client.get(`/transportServices/${transportServiceId}/vehicles`, config),
		client.get(`/vehicleSeatLayouts/getAll`, config),
		client.get(`/vehicleSeatLayouts/transportService/${transportServiceId}/getAll`, config),
	]);
	if (serviceRes.status !== "fulfilled") throw serviceRes.reason;
	const layouts: any[] = [];
	[sharedRes, ownRes].forEach((r) => {
		if (r.status === "fulfilled" && Array.isArray(r.value.data)) layouts.push(...r.value.data);
	});
	const list: any[] = Array.isArray(serviceRes.value.data?.vehicles) ? serviceRes.value.data.vehicles : [];
	const vehicles = list.filter((v) => vehicleKey(v)).map((v) => {
		const layout = layouts.find((l) => layoutKey(l) === v.vehicleSeatLayoutId);
		const own: string[] = (v.photos || []).map(vehiclePhotoUrl).filter((p: string) => !!p);
		const photos = own.length > 0 ? own : (v.vehicleSeatLayoutId ? [seatLayoutPhotoUrl(v.vehicleSeatLayoutId)] : []);
		return {
			id: vehicleKey(v),
			title: v.title || "Untitled vehicle",
			regNumber: v.regNumber || v.regNo || "",
			vehicleType: v.vehicleType || "",
			vehicleSeatLayoutId: v.vehicleSeatLayoutId || "",
			seats: layout ? getSeatLayoutCapacity(layout) : 0,
			photos,
			photo: photos[0] || "",
		};
	});
	return { vehicles, themeColor: serviceRes.value.data?.themeColor || "" };
};

/** The bus's vehicle (and its service's theme colour), loaded from the transport service. */
// Registration numbers are typed inconsistently ("NA-1234", "na 1234"): compare letters and digits only.
const normalizeRegNumber = (value?: string): string => String(value || "").toUpperCase().replace(/[^A-Z0-9]/g, "");

// Loads a bus's vehicle from its transport service: by vehicle id, else by registration number
// (buses saved before the vehicle dropdown have no vehicle id).
export const useBusVehicle = (token: string, transportServiceId?: string, vehicleId?: string, regNumber?: string) => {
	const [vehicle, setVehicle] = useState<SelectedVehicle | null>(null);
	const [themeColor, setThemeColor] = useState("");
	useEffect(() => {
		let cancelled = false;
		setVehicle(null);
		if (!transportServiceId) { setThemeColor(""); return; }
		fetchServiceVehicles(token, transportServiceId)
			.then((r) => {
				if (cancelled) return;
				setThemeColor(r.themeColor);
				const wanted = normalizeRegNumber(regNumber);
				const found =
					(vehicleId ? r.vehicles.find((v) => v.id === vehicleId) : undefined) ||
					(wanted ? r.vehicles.find((v) => normalizeRegNumber(v.regNumber) === wanted) : undefined);
				setVehicle(found || null);
			})
			.catch((err) => console.log(err));
		return () => { cancelled = true; };
	}, [token, transportServiceId, vehicleId, regNumber]);
	return { vehicle, themeColor };
};

type Props = {
	token: string;
	transportServiceId?: string;
	// The bus's current vehicle id, shown as selected when the list loads.
	value?: string;
	// The bus's registration number: selects the vehicle when `value` is empty or no longer matches one.
	regNumber?: string;
	// Called with the chosen vehicle, or null when cleared.
	onChange: (vehicle: SelectedVehicle | null) => void;
	// Changing it loads the list again, e.g. after coming back from adding a vehicle.
	reloadKey?: number;
	// After a load, the vehicle with this registration number is chosen.
	pickRegNumber?: string;
};

/**
 * Searchable dropdown of the transport service's vehicles. Each vehicle shows its photo
 * (or its seat layout's photo), registration number, type and seat count from its seat layout.
 */
export const VehicleSelectDropdown = memo(({ token, transportServiceId, value, regNumber, onChange, reloadKey, pickRegNumber }: Props) => {

	const [loading, setLoading] = useState(false);
	const [vehicles, setVehicles] = useState<SelectedVehicle[]>([]);
	const [query, setQuery] = useState("");
	const [failedPhotos, setFailedPhotos] = useState<Record<string, boolean>>({});
	const [error, setError] = useState("");

	const load = async () => {
		if (!transportServiceId) { setVehicles([]); return; }
		setLoading(true);
		setError("");
		try {
			const r = await fetchServiceVehicles(token, transportServiceId);
			setVehicles(r.vehicles);
			const wanted = normalizeRegNumber(pickRegNumber);
			const picked = wanted ? r.vehicles.find((v) => normalizeRegNumber(v.regNumber) === wanted) : undefined;
			if (picked) onChange(picked);
		} catch (err) {
			console.log(err);
			setError("Couldn't load vehicles");
			setVehicles([]);
		} finally {
			setLoading(false);
		}
	};

	useEffect(() => { load(); }, [transportServiceId, reloadKey]);

	const wantedReg = normalizeRegNumber(regNumber);
	const selected = (value ? vehicles.find((v) => v.id === value) : undefined)
		|| (wantedReg ? vehicles.find((v) => normalizeRegNumber(v.regNumber) === wantedReg) : undefined)
		|| null;
	const selectedId = selected?.id || value;
	const q = query.trim().toLowerCase();
	const filtered = q
		? vehicles.filter((v) => `${v.title} ${v.regNumber} ${v.vehicleType}`.toLowerCase().includes(q))
		: vehicles;

	const onSelectItem = useCallback((item: any) => {
		if (!item) return;
		const vehicle = vehicles.find((v) => v.id === item.id);
		// The dropdown also reports its initial selection; that isn't a change.
		if (vehicle && vehicle.id !== selectedId) onChange(vehicle);
	}, [vehicles, selectedId, onChange]);

	const onClear = useCallback(() => {
		setQuery("");
		onChange(null);
	}, [onChange]);

	const renderItem = (item: any) => {
		const v = vehicles.find((x) => x.id === item.id);
		if (!v) return null;
		const isSelected = v.id === selectedId;
		const showPhoto = !!v.photo && !failedPhotos[v.id];
		return (
			<View style={[styles.item, isSelected && styles.itemSelected]}>
				<View style={[styles.thumb, !showPhoto && styles.thumbPlaceholder]}>
					{showPhoto ? (
						<Image
							source={v.photo}
							contentFit="cover"
							transition={150}
							style={styles.thumbImage}
							onError={() => setFailedPhotos((p) => ({ ...p, [v.id]: true }))}
						/>
					) : (
						<MaterialIcons name="directions-bus" size={26} color="#818CF8" />
					)}
				</View>
				<View style={styles.itemBody}>
					<Text style={styles.itemTitle} numberOfLines={1}>{v.title}</Text>
					<View style={styles.metaRow}>
						{v.regNumber ? (
							<View style={styles.plate}>
								<Text style={styles.plateText}>{v.regNumber}</Text>
							</View>
						) : null}
						{v.seats > 0 ? (
							<View style={styles.metaPill}>
								<MaterialIcons name="event-seat" size={12} color={PRIMARY} />
								<Text style={styles.metaPillText}>{v.seats}</Text>
							</View>
						) : (
							<Text style={styles.metaWarn}>No seat layout</Text>
						)}
						{v.vehicleType ? <Text style={styles.metaText} numberOfLines={1}>{v.vehicleType}</Text> : null}
					</View>
				</View>
				{isSelected
					? <MaterialIcons name="check-circle" size={20} color={PRIMARY} />
					: <MaterialIcons name="chevron-right" size={20} color="#D1D5DB" />}
			</View>
		);
	};

	if (!transportServiceId) {
		return <Text style={styles.hint}>Choose a transport service first.</Text>;
	}

	return (
		<View>
			<AutocompleteDropdown
				// Remount when the service or loaded list changes so the selected vehicle is shown.
				key={`${transportServiceId}_${vehicles.length}`}
				dataSet={filtered.map((v) => ({ id: v.id, title: v.regNumber ? `${v.title} · ${v.regNumber}` : v.title }))}
				initialValue={selected ? { id: selected.id, title: selected.regNumber ? `${selected.title} · ${selected.regNumber}` : selected.title } : undefined}
				useFilter={false}
				closeOnBlur={false}
				clearOnFocus={false}
				showChevron
				loading={loading}
				onChangeText={setQuery}
				onSelectItem={onSelectItem}
				onClear={onClear}
				inputHeight={44}
				inputContainerStyle={styles.inputContainer}
				LeftComponent={
					<View style={styles.leftIcon}>
						<MaterialIcons name="search" size={20} color="#9CA3AF" />
					</View>
				}
				textInputProps={{
					placeholder: "Search vehicles",
					placeholderTextColor: "#9CA3AF",
					autoCorrect: false,
					autoCapitalize: "none",
					style: styles.textInput,
				}}
				rightButtonsContainerStyle={styles.rightButtons}
				ChevronIconComponent={<MaterialIcons name="keyboard-arrow-down" size={22} color="#6B7280" />}
				ClearIconComponent={<MaterialIcons name="cancel" size={18} color="#9CA3AF" />}
				suggestionsListMaxHeight={300}
				suggestionsListContainerStyle={styles.suggestionsList}
				renderItem={renderItem}
				ItemSeparatorComponent={<View style={styles.separator} />}
				EmptyResultComponent={
					<View style={styles.empty}>
						<MaterialIcons name="no-crash" size={22} color="#9CA3AF" />
						<Text style={styles.emptyText}>{vehicles.length === 0 ? "No vehicles in this transport service" : "No matching vehicles"}</Text>
						{vehicles.length === 0 ? <Text style={styles.emptyHint}>Add vehicles from the transport service page</Text> : null}
					</View>
				}
			/>
			{error ? <Text style={styles.error} onPress={load}>{error}. Tap to retry.</Text> : null}
			{value && !loading && !error && vehicles.length > 0 && !selected ? (
				<Text style={styles.warn}>The saved vehicle is no longer in this transport service. Choose another.</Text>
			) : null}
		</View>
	);
});

const styles = StyleSheet.create({
	inputContainer: { backgroundColor: "#F7F9FC", borderRadius: 10, borderWidth: 1, borderColor: "#E4E9F2" },
	leftIcon: { justifyContent: "center", paddingLeft: 12 },
	textInput: { fontSize: 14, color: "#111827", paddingLeft: 8 },
	rightButtons: { right: 6, height: 44, alignSelf: "center" },
	suggestionsList: {
		backgroundColor: "#FFFFFF",
		borderRadius: 12,
		borderWidth: 1,
		borderColor: "#EEF0F5",
		marginTop: 6,
		paddingVertical: 4,
		shadowColor: "#1E1B4B",
		shadowOffset: { width: 0, height: 8 },
		shadowOpacity: 0.12,
		shadowRadius: 16,
		elevation: 8,
	},
	item: { flexDirection: "row", alignItems: "center", paddingHorizontal: 12, paddingVertical: 10 },
	itemSelected: { backgroundColor: "#EEF2FF" },
	thumb: {
		width: 56, height: 56, borderRadius: 10, overflow: "hidden",
		backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: "#E5E7EB",
		alignItems: "center", justifyContent: "center", marginRight: 12,
	},
	thumbPlaceholder: { backgroundColor: "#EEF2FF", borderColor: "#E0E7FF" },
	thumbImage: { width: "100%", height: "100%" },
	itemBody: { flex: 1, marginRight: 8 },
	itemTitle: { fontSize: 14, fontWeight: "600", color: "#111827" },
	metaRow: { flexDirection: "row", alignItems: "center", marginTop: 4, gap: 6 },
	plate: { backgroundColor: "#FDE047", borderRadius: 4, paddingHorizontal: 5, paddingVertical: 1, borderWidth: 1, borderColor: "#1E1B4B" },
	plateText: { fontSize: 11, fontWeight: "800", color: "#1E1B4B", letterSpacing: 0.4 },
	metaPill: { flexDirection: "row", alignItems: "center", backgroundColor: "#EEF2FF", borderRadius: 10, paddingHorizontal: 6, paddingVertical: 2 },
	metaPillText: { fontSize: 11, fontWeight: "700", color: PRIMARY, marginLeft: 3 },
	metaText: { fontSize: 12, color: "#6B7280", flexShrink: 1 },
	metaWarn: { fontSize: 11, color: "#B45309", fontWeight: "600" },
	separator: { height: 1, backgroundColor: "#F3F4F6", marginLeft: 80 },
	empty: { alignItems: "center", paddingVertical: 18, paddingHorizontal: 12 },
	emptyText: { fontSize: 14, fontWeight: "600", color: "#374151", marginTop: 6, textAlign: "center" },
	emptyHint: { fontSize: 12, color: "#9CA3AF", marginTop: 2 },
	hint: { fontSize: 13, color: "#9CA3AF", paddingVertical: 8 },
	error: { marginTop: 6, fontSize: 12, color: "#DC2626" },
	warn: { marginTop: 6, fontSize: 12, color: "#B45309", fontWeight: "600" },
});
