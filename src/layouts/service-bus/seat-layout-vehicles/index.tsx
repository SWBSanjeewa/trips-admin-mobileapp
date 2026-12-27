import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Alert, Linking, RefreshControl, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { useRoute } from "@react-navigation/native";
import { Image } from "expo-image";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import axios from "axios";
import { observer } from "mobx-react";
import { useStore } from "mobx-store-provider";

import AppStore from "../../../store/AppStore";
import { BASE_URL } from "../../../config";
import { routeBusTypes } from "../../../app/routes-common";
import { getComfortClassStyle } from "../../../app/schedule-format";
import type { PreferredVehicleData } from "../../../store/TourStore";
import { savePreferredVehicles } from "../../../app/preferred-vehicles";
import { ServiceAreasLine } from "../../../components/service-areas-line.component";

const PRIMARY = "#4F46E5";

type Owner = { name: string; mobileNumber: string };
type Area = { id: string; place: string; latitude: number; longitude: number };
type Service = { id: string; name: string; address: string; officeNumber: string; themeColor: string; owners?: Owner[]; serviceAreas?: Area[] };
type Vehicle = { id: string; title: string; regNumber: string; vehicleType: string; photo: string; serviceAreas?: Area[]; transportService: Service };

const initials = (name: string): string =>
	(name || "?").trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase() || "").join("") || "?";
const photoUrl = (path: string) => (!path ? "" : path.startsWith("http") ? path : BASE_URL + path);
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const call = (number: string) => Linking.openURL("tel:" + number.replace(/[^\d+]/g, "")).catch(() => {});

const COMFORT_CLASSES = routeBusTypes.map((t) => t.name);
// Suggestions show from this many characters typed.
const MIN_SEARCH = 3;
type SearchBy = "area" | "service";
const norm = (text: string) => (text || "").trim().toLowerCase();
// The places a vehicle can be found by: its own service areas and its transport service's.
const placesOf = (v: Vehicle): string[] => [...(v.serviceAreas || []), ...(v.transportService.serviceAreas || [])]
	.map((a) => (a.place || "").trim()).filter(Boolean);
const MAX_PREFERRED_VEHICLES = 20;

/**
 * The vehicles that use one seat layout, by transport service.
 * Opened with { forTour: true } from a tour, it adds them to the open tour's preferred vehicles, for the comfort
 * class chosen at the top: the first of { comfortClasses }, the classes of the tour's schedules on this layout.
 */
const SeatLayoutVehicles = ({ navigation }): React.ReactElement => {
	const appStore = useStore(AppStore);
	const route = useRoute<any>();
	const layoutId: string = route.params?.id || "";
	const forTour: boolean = !!route.params?.forTour && appStore.user.isAdmin;
	const scheduleClasses: string[] = (route.params?.comfortClasses || []).filter((c: string) => COMFORT_CLASSES.includes(c));
	const tour = appStore.tour;
	// The store is reused for other tours, so a slow answer must not land on the wrong one.
	const [tourId] = useState<string>(tour.id);
	const [comfortClass, setComfortClass] = useState<string>(scheduleClasses[0] || "");
	const [saving, setSaving] = useState("");
	// Search by a service area or a transport service name: the text typed, and the suggestion picked.
	const [searchBy, setSearchBy] = useState<SearchBy>("area");
	const [query, setQuery] = useState("");
	const [picked, setPicked] = useState("");
	const [searchFocused, setSearchFocused] = useState(false);

	const [vehicles, setVehicles] = useState<Vehicle[]>([]);
	const [loading, setLoading] = useState(true);
	const [refreshing, setRefreshing] = useState(false);
	const [error, setError] = useState("");
	const [failedPhotos, setFailedPhotos] = useState<string[]>([]);

	const load = useCallback(async () => {
		setError("");
		try {
			const response = await axios.get(`${BASE_URL}/vehicleSeatLayouts/${encodeURIComponent(layoutId)}/vehicles`, {
				headers: { Accept: "application/json", token: appStore.user.accessToken },
			});
			setVehicles(Array.isArray(response.data?.vehicles) ? response.data.vehicles : []);
		} catch (err: any) {
			setError(err?.response?.status === 404 ? "This seat layout no longer exists." : "Couldn't load the vehicles. Check your connection and try again.");
		}
	}, [layoutId]);

	useEffect(() => {
		load().finally(() => setLoading(false));
	}, [load]);

	const onRefresh = async () => {
		setRefreshing(true);
		await load();
		setRefreshing(false);
	};

	// A picked suggestion matches exactly; typed text (MIN_SEARCH or more) matches part of a name.
	const searching = !!picked || norm(query).length >= MIN_SEARCH;
	const matches = (v: Vehicle): boolean => {
		if (!searching) return true;
		const names = searchBy === "area" ? placesOf(v) : [v.transportService.name || ""];
		return picked ? names.some((n) => norm(n) === norm(picked)) : names.some((n) => norm(n).includes(norm(query)));
	};
	const shown = useMemo(() => vehicles.filter(matches), [vehicles, searchBy, query, picked]);

	// The drop-down: names containing the text, with how many vehicles each has, most first.
	const suggestions = useMemo(() => {
		if (picked || norm(query).length < MIN_SEARCH) return [];
		const counts = new Map<string, { name: string; count: number }>();
		for (const v of vehicles) {
			const names = searchBy === "area" ? placesOf(v) : [v.transportService.name || ""];
			for (const name of new Set(names.map((n) => n.trim()).filter(Boolean))) {
				if (!norm(name).includes(norm(query))) continue;
				const key = norm(name);
				const entry = counts.get(key) || { name, count: 0 };
				entry.count += 1;
				counts.set(key, entry);
			}
		}
		return [...counts.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)).slice(0, 8);
	}, [vehicles, searchBy, query, picked]);

	const onSearchByPress = (by: SearchBy) => {
		if (by === searchBy) return;
		setSearchBy(by);
		setQuery("");
		setPicked("");
	};
	const onQueryChange = (text: string) => {
		setQuery(text);
		setPicked("");
	};
	const onSuggestionPress = (name: string) => {
		setQuery(name);
		setPicked(name);
		setSearchFocused(false);
	};
	const onClearSearch = () => {
		setQuery("");
		setPicked("");
	};

	// One card per transport service, in the order the backend sorted them.
	const groups = useMemo(() => {
		const byService = new Map<string, { service: Service; vehicles: Vehicle[] }>();
		for (const v of shown) {
			const key = v.transportService.id;
			if (!byService.has(key)) byService.set(key, { service: v.transportService, vehicles: [] });
			byService.get(key)!.vehicles.push(v);
		}
		return [...byService.values()];
	}, [shown]);

	const vehicleKey = (v: Vehicle) => `${v.transportService.id}_${v.id}`;
	// The classes each vehicle is already preferred for.
	const classesOf = (v: Vehicle): string[] => tour.preferredVehicles
		.filter((p: any) => p.transportServiceId === v.transportService.id && p.vehicleId === v.id)
		.map((p: any) => p.comfortClass);

	const onTogglePreferred = async (v: Vehicle) => {
		if (saving || tour.id !== tourId) return;
		if (!comfortClass) {
			Alert.alert("Choose a comfort class", "Pick the comfort class these vehicles are for, at the top.");
			return;
		}
		const current: PreferredVehicleData[] = tour.preferredVehicles.map((p: any) => ({ ...p }));
		const isThis = (p: PreferredVehicleData) => p.comfortClass === comfortClass && p.transportServiceId === v.transportService.id && p.vehicleId === v.id;
		const adding = !current.some(isThis);
		if (adding && current.length >= MAX_PREFERRED_VEHICLES) {
			Alert.alert("List is full", `A tour can have at most ${MAX_PREFERRED_VEHICLES} preferred vehicles.`);
			return;
		}
		const next = adding
			? [...current, {
				comfortClass, transportServiceId: v.transportService.id, transportServiceName: v.transportService.name,
				vehicleId: v.id, vehicleTitle: v.title, vehicleType: v.vehicleType, regNumber: v.regNumber,
				vehicleSeatLayoutId: layoutId, vehicleSeatLayoutTitle: route.params?.title || "",
			}]
			: current.filter((p) => !isThis(p));
		setSaving(vehicleKey(v));
		try {
			await savePreferredVehicles(tourId, appStore.user.accessToken, next);
			if (tour.id === tourId) tour.setPreferredVehicles(next);
		} catch (err: any) {
			Alert.alert("Not saved", err.message);
		} finally {
			setSaving("");
		}
	};

	if (loading) {
		return (
			<View style={styles.center}>
				<ActivityIndicator size="large" color={PRIMARY} />
				<Text style={styles.centerText}>Loading vehicles…</Text>
			</View>
		);
	}

	const renderVehicle = (v: Vehicle, last: boolean) => {
		const url = photoUrl(v.photo);
		const showPhoto = !!url && !failedPhotos.includes(url);
		return (
			<View key={v.id || v.regNumber} style={[styles.vehicleRow, !last && styles.divider]}
				accessible accessibilityLabel={`${v.title || "Vehicle"}, ${v.regNumber || "no registration number"}${v.vehicleType ? `, ${v.vehicleType}` : ""}`}>
				<View style={styles.thumb}>
					{showPhoto ? (
						<Image source={url} style={styles.thumbImage} contentFit="cover" transition={150}
							onError={() => setFailedPhotos((prev) => (prev.includes(url) ? prev : [...prev, url]))} />
					) : (
						<MaterialIcons name="airport-shuttle" size={24} color="#A5B4FC" />
					)}
				</View>
				<View style={{ flex: 1 }}>
					<Text style={styles.vehicleTitle} numberOfLines={1}>{v.title || "Untitled vehicle"}</Text>
					<View style={styles.vehicleMeta}>
						{!!v.regNumber && (
							<View style={styles.regPill}>
								<Text style={styles.regPillText}>{v.regNumber}</Text>
							</View>
						)}
						{!!v.vehicleType && <Text style={styles.metaText}>{v.vehicleType}</Text>}
					</View>
					<ServiceAreasLine areas={v.serviceAreas} label="Vehicle" shown={3} />
					{forTour && classesOf(v).length > 0 && (
						<View style={styles.classChips}>
							{classesOf(v).map((name) => {
								const style = getComfortClassStyle(name);
								return (
									<View key={name || "none"} style={[styles.classChip, { backgroundColor: style.bg, borderColor: style.border }]}>
										<Text style={[styles.classChipText, { color: style.fg }]}>{name || "No class"}</Text>
									</View>
								);
							})}
						</View>
					)}
				</View>
				{forTour && (() => {
					const added = !!comfortClass && classesOf(v).includes(comfortClass);
					const busy = saving === vehicleKey(v);
					return (
						<TouchableOpacity style={[styles.addButton, added && styles.addedButton, !!saving && !busy && { opacity: 0.5 }]}
							onPress={() => onTogglePreferred(v)} disabled={!!saving} hitSlop={6}
							accessibilityRole="button"
							accessibilityLabel={added ? `Remove ${v.title || "this vehicle"} from ${comfortClass} preferred vehicles` : `Add ${v.title || "this vehicle"} to ${comfortClass || "the"} preferred vehicles`}>
							{busy ? <ActivityIndicator size="small" color={added ? "#047857" : "#FFFFFF"} />
								: <MaterialIcons name={added ? "check" : "add"} size={16} color={added ? "#047857" : "#FFFFFF"} />}
							<Text style={[styles.addText, added && styles.addedText]}>{added ? "Added" : "Add"}</Text>
						</TouchableOpacity>
					);
				})()}
			</View>
		);
	};

	return (
		<ScrollView style={styles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled"
			refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={PRIMARY} />}>
			{forTour && (
				<View style={styles.pickCard}>
					<Text style={styles.pickTitle} numberOfLines={2}>Preferred vehicles of {tour.title || "the tour"}</Text>
					<Text style={styles.pickText}>
						{scheduleClasses.length
							? `Schedules on this layout are ${scheduleClasses.join(", ")}. Tap Add on a vehicle to prefer it for the class below.`
							: "Choose the comfort class, then tap Add on a vehicle to prefer it for that class."}
					</Text>
					<View style={styles.classPicker}>
						{COMFORT_CLASSES.map((name) => {
							const style = getComfortClassStyle(name);
							const on = name === comfortClass;
							return (
								<TouchableOpacity key={name} style={[styles.classOption, { borderColor: on ? style.fg : "#E5E7EB", backgroundColor: on ? style.bg : "#FFFFFF" }]}
									onPress={() => setComfortClass(name)} accessibilityRole="radio" accessibilityState={{ selected: on }}>
									<MaterialIcons name={style.icon} size={16} color={on ? style.fg : "#9CA3AF"} />
									<Text style={[styles.classOptionText, { color: on ? style.fg : "#6B7280" }]} numberOfLines={1}>{name}</Text>
								</TouchableOpacity>
							);
						})}
					</View>
				</View>
			)}

			{!!error && (
				<View style={styles.errorBox}>
					<MaterialIcons name="error-outline" size={20} color="#B91C1C" />
					<Text style={styles.errorText}>{error}</Text>
					<TouchableOpacity onPress={onRefresh} accessibilityRole="button" hitSlop={8}>
						<Text style={styles.retry}>Retry</Text>
					</TouchableOpacity>
				</View>
			)}

			{!error && vehicles.length === 0 && (
				<View style={styles.empty}>
					<View style={styles.emptyIcon}>
						<MaterialIcons name="airport-shuttle" size={40} color={PRIMARY} />
					</View>
					<Text style={styles.emptyTitle}>No vehicles use this layout</Text>
					<Text style={styles.emptyText}>Choose this seat layout for a vehicle under a transport service's Vehicles, and it shows up here.</Text>
				</View>
			)}

			{vehicles.length > 0 && (
				<View style={styles.searchCard}>
					<View style={styles.searchTabs}>
						{([["area", "place", "Service area"], ["service", "business", "Transport service"]] as const).map(([by, icon, label]) => {
							const on = searchBy === by;
							return (
								<TouchableOpacity key={by} style={[styles.searchTab, on && styles.searchTabOn]} onPress={() => onSearchByPress(by)}
									accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={`Search by ${label.toLowerCase()}`}>
									<MaterialIcons name={icon} size={16} color={on ? "#FFFFFF" : PRIMARY} />
									<Text style={[styles.searchTabText, on && { color: "#FFFFFF" }]}>{label}</Text>
								</TouchableOpacity>
							);
						})}
					</View>
					<View style={[styles.searchBox, searchFocused && styles.searchBoxFocused]}>
						<MaterialIcons name="search" size={20} color={searchFocused ? PRIMARY : "#9CA3AF"} />
						<TextInput
							style={styles.searchInput}
							value={query}
							onChangeText={onQueryChange}
							onFocus={() => setSearchFocused(true)}
							onBlur={() => setSearchFocused(false)}
							placeholder={searchBy === "area" ? "Search a town or place" : "Search a transport service"}
							placeholderTextColor="#9CA3AF"
							autoCorrect={false}
							returnKeyType="search"
							selectionColor={PRIMARY}
							accessibilityLabel={searchBy === "area" ? "Search by service area" : "Search by transport service name"} />
						{!!query && (
							<TouchableOpacity onPress={onClearSearch} hitSlop={8} accessibilityRole="button" accessibilityLabel="Clear the search">
								<MaterialIcons name="cancel" size={18} color="#9CA3AF" />
							</TouchableOpacity>
						)}
					</View>
					{!!query && !picked && norm(query).length < MIN_SEARCH && (
						<Text style={styles.searchHint}>Type at least {MIN_SEARCH} letters</Text>
					)}
					{suggestions.length > 0 && (
						<View style={styles.dropdown}>
							{suggestions.map((sg, i) => (
								<TouchableOpacity key={sg.name} style={[styles.dropdownRow, i > 0 && styles.dropdownDivider]} onPress={() => onSuggestionPress(sg.name)}
									accessibilityRole="button" accessibilityLabel={`${sg.name}, ${plural(sg.count, "vehicle", "vehicles")}`}>
									<MaterialIcons name={searchBy === "area" ? "place" : "business"} size={16} color={searchBy === "area" ? "#047857" : PRIMARY} />
									<Text style={styles.dropdownText} numberOfLines={1}>{sg.name}</Text>
									<Text style={styles.dropdownCount}>{plural(sg.count, "vehicle", "vehicles")}</Text>
								</TouchableOpacity>
							))}
						</View>
					)}
					{searching && suggestions.length === 0 && shown.length === 0 && (
						<Text style={styles.searchHint}>No {searchBy === "area" ? "service area" : "transport service"} matches “{query.trim()}”.</Text>
					)}
				</View>
			)}

			{shown.length > 0 && (
				<Text style={styles.summary}>
					{searching ? `${plural(shown.length, "vehicle", "vehicles")} of ${vehicles.length}` : plural(vehicles.length, "vehicle", "vehicles")} in {plural(groups.length, "transport service", "transport services")}
				</Text>
			)}

			{groups.map(({ service, vehicles: list }) => {
				const color = service.themeColor || "#142169";
				return (
					<View key={service.id} style={styles.card}>
						<TouchableOpacity style={styles.serviceRow} activeOpacity={0.75}
							onPress={() => navigation.navigate("TransportService", { id: service.id })}
							accessibilityRole="button" accessibilityLabel={`${service.name || "Transport service"}. Open the transport service.`}>
							<View style={[styles.logo, { backgroundColor: color }]}>
								<Text style={styles.logoText}>{initials(service.name)}</Text>
							</View>
							<View style={{ flex: 1 }}>
								<Text style={styles.serviceName} numberOfLines={2}>{service.name || "Unnamed service"}</Text>
								{!!service.address && (
									<View style={styles.serviceLine}>
										<MaterialIcons name="place" size={14} color="#6B7280" />
										<Text style={styles.serviceLineText} numberOfLines={2}>{service.address}</Text>
									</View>
								)}
								<ServiceAreasLine areas={service.serviceAreas} label="Service" shown={3} />
							</View>
							<MaterialIcons name="chevron-right" size={22} color="#9CA3AF" />
						</TouchableOpacity>
						{(!!service.officeNumber || (service.owners || []).length > 0) && (
							<View style={styles.contacts}>
								{!!service.officeNumber && (
									<TouchableOpacity style={styles.callChip} onPress={() => call(service.officeNumber)}
										accessibilityRole="button" accessibilityLabel={`Call the office of ${service.name || "the transport service"}, ${service.officeNumber}`}>
										<MaterialIcons name="business" size={14} color="#047857" />
										<Text style={styles.callLabel}>Office</Text>
										<Text style={styles.callText}>{service.officeNumber}</Text>
									</TouchableOpacity>
								)}
								{(service.owners || []).map((o) => (
									<TouchableOpacity key={o.mobileNumber} style={styles.callChip} onPress={() => call(o.mobileNumber)}
										accessibilityRole="button" accessibilityLabel={`Call ${o.name || "the owner"}, ${o.mobileNumber}`}>
										<MaterialIcons name="call" size={14} color="#047857" />
										{!!o.name && <Text style={styles.callLabel} numberOfLines={1}>{o.name}</Text>}
										<Text style={styles.callText}>{o.mobileNumber}</Text>
									</TouchableOpacity>
								))}
							</View>
						)}
						<View style={styles.vehicles}>
							<Text style={styles.vehiclesLabel}>{plural(list.length, "vehicle", "vehicles")}</Text>
							{list.map((v, i) => renderVehicle(v, i === list.length - 1))}
						</View>
					</View>
				);
			})}
		</ScrollView>
	);
};

const shadow = { shadowColor: "#312E81", shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.08, shadowRadius: 10, elevation: 3 };

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: "#F5F7FF" },
	content: { padding: 14, paddingBottom: 32 },
	center: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: "#F5F7FF" },
	centerText: { marginTop: 10, color: "#6B7280", fontSize: 14 },
	summary: { fontSize: 12, fontWeight: "800", color: "#6B7280", textTransform: "uppercase", letterSpacing: 0.6, marginBottom: 10, marginLeft: 4 },
	card: { backgroundColor: "#FFFFFF", borderRadius: 18, padding: 14, marginBottom: 12, ...shadow },
	serviceRow: { flexDirection: "row", alignItems: "center", gap: 12 },
	logo: { width: 44, height: 44, borderRadius: 12, alignItems: "center", justifyContent: "center" },
	logoText: { color: "#FFFFFF", fontSize: 16, fontWeight: "900" },
	serviceName: { fontSize: 16, fontWeight: "800", color: "#111827" },
	serviceLine: { flexDirection: "row", alignItems: "center", marginTop: 3, gap: 3 },
	serviceLineText: { flex: 1, fontSize: 13, color: "#6B7280" },
	contacts: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 10, marginLeft: 56 },
	callChip: { flexDirection: "row", alignItems: "center", gap: 5, maxWidth: "100%", paddingVertical: 5, paddingHorizontal: 10, borderRadius: 999, backgroundColor: "#ECFDF5", borderWidth: 1, borderColor: "#A7F3D0" },
	callLabel: { flexShrink: 1, fontSize: 13, fontWeight: "600", color: "#065F46" },
	callText: { fontSize: 13, fontWeight: "800", color: "#047857" },
	vehicles: { marginTop: 12, borderTopWidth: 1, borderTopColor: "#F3F4F6", paddingTop: 8 },
	vehiclesLabel: { fontSize: 11, fontWeight: "800", color: "#9CA3AF", textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 2 },
	vehicleRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10 },
	divider: { borderBottomWidth: 1, borderBottomColor: "#F3F4F6" },
	thumb: { width: 52, height: 40, borderRadius: 10, backgroundColor: "#EEF2FF", alignItems: "center", justifyContent: "center", overflow: "hidden" },
	thumbImage: { width: "100%", height: "100%" },
	vehicleTitle: { fontSize: 15, fontWeight: "700", color: "#1F2937" },
	vehicleMeta: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 3 },
	regPill: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6, backgroundColor: "#F3F4F6", borderWidth: 1, borderColor: "#E5E7EB" },
	regPillText: { fontSize: 12, fontWeight: "800", color: "#374151", letterSpacing: 0.5 },
	metaText: { fontSize: 13, color: "#6B7280" },
	pickCard: { backgroundColor: "#FFFFFF", borderRadius: 18, padding: 14, marginBottom: 12, borderWidth: 1, borderColor: "#E0E7FF" },
	pickTitle: { fontSize: 15, fontWeight: "800", color: "#1E1B4B" },
	pickText: { marginTop: 4, fontSize: 13, color: "#6B7280" },
	classPicker: { flexDirection: "row", gap: 8, marginTop: 12 },
	classOption: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4, paddingVertical: 9, paddingHorizontal: 6, borderRadius: 12, borderWidth: 1.5 },
	classOptionText: { fontSize: 12, fontWeight: "800" },
	classChips: { flexDirection: "row", flexWrap: "wrap", gap: 4, marginTop: 5 },
	classChip: { paddingHorizontal: 7, paddingVertical: 1, borderRadius: 999, borderWidth: 1 },
	classChipText: { fontSize: 11, fontWeight: "700" },
	addButton: { flexDirection: "row", alignItems: "center", gap: 4, paddingVertical: 7, paddingHorizontal: 12, borderRadius: 999, backgroundColor: PRIMARY, minWidth: 76, justifyContent: "center" },
	addedButton: { backgroundColor: "#ECFDF5", borderWidth: 1, borderColor: "#A7F3D0" },
	addText: { fontSize: 13, fontWeight: "800", color: "#FFFFFF" },
	addedText: { color: "#047857" },
	searchCard: { backgroundColor: "#FFFFFF", borderRadius: 18, padding: 12, marginBottom: 12, borderWidth: 1, borderColor: "#E0E7FF" },
	searchTabs: { flexDirection: "row", gap: 8, marginBottom: 10 },
	searchTab: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 5, paddingVertical: 8, borderRadius: 999, backgroundColor: "#EEF2FF" },
	searchTabOn: { backgroundColor: PRIMARY },
	searchTabText: { fontSize: 13, fontWeight: "800", color: PRIMARY },
	searchBox: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1.5, borderColor: "#E5E7EB", backgroundColor: "#F9FAFB" },
	searchBoxFocused: { borderColor: PRIMARY, backgroundColor: "#FFFFFF" },
	searchInput: { flex: 1, paddingVertical: 10, fontSize: 15, color: "#111827" },
	searchHint: { marginTop: 8, marginLeft: 4, fontSize: 12, color: "#6B7280" },
	dropdown: { marginTop: 6, borderRadius: 12, borderWidth: 1, borderColor: "#E5E7EB", backgroundColor: "#FFFFFF", overflow: "hidden" },
	dropdownRow: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 11, paddingHorizontal: 12 },
	dropdownDivider: { borderTopWidth: 1, borderTopColor: "#F3F4F6" },
	dropdownText: { flex: 1, fontSize: 14, fontWeight: "600", color: "#1F2937" },
	dropdownCount: { fontSize: 12, color: "#6B7280" },
	errorBox: { flexDirection: "row", alignItems: "center", gap: 8, padding: 12, borderRadius: 12, backgroundColor: "#FEF2F2", borderWidth: 1, borderColor: "#FECACA", marginBottom: 12 },
	errorText: { flex: 1, fontSize: 13, color: "#991B1B" },
	retry: { fontSize: 14, fontWeight: "800", color: PRIMARY },
	empty: { alignItems: "center", paddingTop: 60, paddingHorizontal: 24 },
	emptyIcon: { width: 80, height: 80, borderRadius: 40, backgroundColor: "#EEF2FF", alignItems: "center", justifyContent: "center", marginBottom: 14 },
	emptyTitle: { fontSize: 17, fontWeight: "800", color: "#1E1B4B" },
	emptyText: { fontSize: 14, color: "#6B7280", textAlign: "center", marginTop: 6 },
});

export default observer(SeatLayoutVehicles);
