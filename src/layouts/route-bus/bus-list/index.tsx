import React, { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, FlatList, Keyboard, ListRenderItemInfo, RefreshControl, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useFocusEffect, useRoute } from "@react-navigation/native";
import { observer } from "mobx-react";
import { useStore } from "mobx-store-provider";
import { Image } from "expo-image";
import axios from "axios";

import AppStore from "../../../store/AppStore";
import { getComfortClassStyle } from "../../../app/schedule-format";
import { getRouteBusThemePhotoUrl, operatorTypes, routeBusTypes } from "../../../app/routes-common";
import { BASE_URL } from "../../../config";

const PRIMARY = "#4F46E5";
const FROM_COLOR = "#059669";
const TO_COLOR = "#DC2626";
const client = axios.create({ baseURL: BASE_URL, timeout: 20000 });

type Request = { url: string; params?: Record<string, string> };
const ALL_ROUTES: Request = { url: "/routeBuses/getAll" };
const SEARCH_URL = "/routebuses/search/buses";

const errorMessage = (err: any): string => {
	if (err?.response) return err.response.data?.message || `The server returned an error (${err.response.status}).`;
	if (err?.request) return "Please check your connection and try again.";
	return err?.message || "Please try again.";
};

/** A stop name, with the stops the server knows offered under it as you type. */
const StopField = ({ label, color, icon, value, onChange, token, onFocus }: {
	label: string; color: string; icon: any; value: string; onChange: (value: string) => void; token: string; onFocus?: () => void;
}) => {
	const [focused, setFocused] = useState(false);
	const [suggestions, setSuggestions] = useState<string[]>([]);
	const [looking, setLooking] = useState(false);
	const asked = useRef("");

	// Asks a moment after typing stops; only the latest answer counts.
	useEffect(() => {
		const q = value.trim();
		if (!focused || q.length < 2) {
			setSuggestions([]);
			setLooking(false);
			return;
		}
		const timer = setTimeout(async () => {
			asked.current = q;
			setLooking(true);
			try {
				const { data } = await client.get(`/routebuses/stoppings/search/${encodeURIComponent(q)}`, { headers: { Accept: "application/json", token } });
				if (asked.current !== q) return;
				const names = (Array.isArray(data) ? data : []).filter((name: any) => typeof name === "string" && name);
				// A stop already typed out in full needs no list.
				setSuggestions(names.length === 1 && names[0].toLowerCase() === q.toLowerCase() ? [] : names);
			} catch (err) {
				console.log("Stop suggestions", err);
				if (asked.current === q) setSuggestions([]);
			} finally {
				if (asked.current === q) setLooking(false);
			}
		}, 300);
		return () => clearTimeout(timer);
	}, [value, focused]);

	const pick = (name: string) => {
		asked.current = "";
		setSuggestions([]);
		onChange(name);
		Keyboard.dismiss();
	};

	return (
		<View>
			<View style={styles.stopRow}>
				<View style={styles.stopMarker}>
					<MaterialIcons name={icon} size={18} color={color} />
				</View>
				<View style={[styles.stopInputBox, focused && styles.stopInputBoxFocused]}>
					<Text style={styles.stopLabel}>{label}</Text>
					<TextInput
						style={styles.stopInput}
						value={value}
						onChangeText={onChange}
						placeholder={`Type a stop, e.g. ${label === "From" ? "Colombo" : "Kandy"}`}
						placeholderTextColor="#9CA3AF"
						autoCorrect={false}
						autoCapitalize="words"
						returnKeyType="done"
						onFocus={() => { setFocused(true); onFocus?.(); }}
						onBlur={() => setFocused(false)}
						accessibilityLabel={`${label} stop`} />
				</View>
				{looking ? (
					<ActivityIndicator style={styles.stopAction} size="small" color={PRIMARY} />
				) : value ? (
					<TouchableOpacity style={styles.stopAction} onPress={() => onChange("")} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Clear ${label}`}>
						<MaterialIcons name="cancel" size={18} color="#9CA3AF" />
					</TouchableOpacity>
				) : null}
			</View>
			{focused && suggestions.length > 0 ? (
				<View style={styles.suggestions}>
					{suggestions.map((name) => (
						<TouchableOpacity key={name} style={styles.suggestion} onPress={() => pick(name)} activeOpacity={0.7} accessibilityRole="button">
							<MaterialIcons name="place" size={16} color="#9CA3AF" />
							<Text style={styles.suggestionText} numberOfLines={1}>{name}</Text>
						</TouchableOpacity>
					))}
				</View>
			) : null}
		</View>
	);
};

/** Route buses: every route, or the ones that run between two stops. */
const RouteBusList = React.forwardRef(({ navigation, searchCallback, search }: any, ref: any) => {
	const { refScrollView } = ref || {};
	const appStore = useStore(AppStore);
	const route: any = useRoute();

	const [loading, setLoading] = useState(true);
	const [refreshing, setRefreshing] = useState(false);
	const [error, setError] = useState("");
	const [from, setFrom] = useState(appStore.searchContext.from || "");
	const [to, setTo] = useState(appStore.searchContext.to || "");
	// The stops of the results shown, once a search has run.
	const [searched, setSearched] = useState<{ from: string; to: string } | null>(null);
	const lastRequest = useRef<Request>(ALL_ROUTES);
	const requestNo = useRef(0);
	// Theme pictures that failed to load; their cards show a bus icon instead.
	const [failedPhotos, setFailedPhotos] = useState<string[]>([]);

	const load = async (request: Request, how: "load" | "refresh" = "load") => {
		lastRequest.current = request;
		const n = ++requestNo.current;
		how === "refresh" ? setRefreshing(true) : setLoading(true);
		setError("");
		try {
			const { data } = await client.get(request.url, { params: request.params, headers: { Accept: "application/json", token: appStore.user.accessToken } });
			if (n !== requestNo.current) return;
			appStore.routeBuses.reset();
			(Array.isArray(data) ? data : []).forEach((e: any) => appStore.routeBuses.addRouteBus(e._id, e.title, e.routeNo, e.operator, e.transportAuthority,
				e.typeOfService, e.stoppingPlaces, e.distance, e.runningTime, e.journey, e.returnJourney));
		} catch (err) {
			console.log(request.url, err);
			if (n === requestNo.current) setError(errorMessage(err));
		} finally {
			if (n === requestNo.current) { setLoading(false); setRefreshing(false); }
		}
	};

	useFocusEffect(useCallback(() => {
		if (route.params?.reload) load(ALL_ROUTES);
		else setLoading(false);
	}, [route.params?.reload]));

	// Opening the panel brings back the stops of the last search.
	useEffect(() => {
		if (search) {
			setFrom(appStore.searchContext.from || "");
			setTo(appStore.searchContext.to || "");
		}
	}, [search]);

	const onFromChange = (value: string) => { setFrom(value); appStore.searchContext.setFrom(value); };
	const onToChange = (value: string) => { setTo(value); appStore.searchContext.setTo(value); };
	const onSwap = () => { const f = from; onFromChange(to); onToChange(f); };

	const canSearch = !!from.trim() && !!to.trim() && from.trim().toLowerCase() !== to.trim().toLowerCase();
	const onSearch = () => {
		if (!canSearch) return;
		Keyboard.dismiss();
		const stops = { from: from.trim(), to: to.trim() };
		setSearched(stops);
		load({ url: SEARCH_URL, params: stops });
	};

	const clearSearch = () => {
		appStore.searchContext.reset();
		setFrom("");
		setTo("");
		setSearched(null);
		load(ALL_ROUTES);
	};
	const onClosePanel = () => {
		searchCallback(false);
		if (searched) clearSearch();
	};

	const routes = appStore.routeBuses.routeBuses;

	const onItemPress = (index: number) => {
		const routeBus = routes[index];
		navigation?.navigate("RouteBusDetails", { id: routeBus.objectId, reload: true, runningTime: routeBus.runningTime });
	};

	const renderItem = ({ item, index }: ListRenderItemInfo<any>) => {
		const places: any[] = (item.stoppingPlaces ?? []).filter((p: any) => p?.place);
		const first = places[0]?.place, last = places.length > 1 ? places[places.length - 1].place : "";
		const via = places.slice(1, -1).map((p) => p.place);
		const service = item.typeOfService ? getComfortClassStyle(item.typeOfService) : null;
		const serviceInfo = routeBusTypes.find((t) => t.name === item.typeOfService);
		const operatorColor = operatorTypes.find((o) => o.name === item.operator)?.themeColor || "#4B5563";
		const themePhoto = getRouteBusThemePhotoUrl(item.operator, item.typeOfService);
		const themeUrl = themePhoto ? BASE_URL + "/route_buses/" + themePhoto : "";
		const showPhoto = !!themeUrl && !failedPhotos.includes(themeUrl);
		return (
			<TouchableOpacity style={styles.card} activeOpacity={0.85} onPress={() => onItemPress(index)}
				accessibilityRole="button" accessibilityLabel={`Route ${item.routeNo || ""} ${item.title || ""}`}>
				<View style={styles.cardTop}>
					<View style={styles.thumb}>
						{showPhoto ? (
							<Image source={themeUrl} style={styles.thumbImage} contentFit="contain" transition={150}
								onError={() => setFailedPhotos((prev) => prev.includes(themeUrl) ? prev : [...prev, themeUrl])} />
						) : (
							<MaterialIcons name="directions-bus" size={30} color="#A5B4FC" />
						)}
					</View>
					<View style={styles.cardHeading}>
						<View style={styles.titleRow}>
							{item.routeNo ? (
								<View style={styles.routeNo}>
									<Text style={styles.routeNoText} numberOfLines={1}>{item.routeNo}</Text>
								</View>
							) : null}
							<Text style={styles.title} numberOfLines={1}>{item.title || "Untitled route"}</Text>
						</View>
						{first ? (
							<View style={styles.endsRow}>
								<View style={[styles.endDot, { backgroundColor: FROM_COLOR }]} />
								<Text style={styles.endText} numberOfLines={1}>{first}</Text>
								{last ? (
									<>
										<MaterialIcons name="arrow-forward" size={14} color="#9CA3AF" style={{ marginHorizontal: 4 }} />
										<View style={[styles.endDot, { backgroundColor: TO_COLOR }]} />
										<Text style={styles.endText} numberOfLines={1}>{last}</Text>
									</>
								) : null}
							</View>
						) : (
							<Text style={styles.muted}>No stops added yet</Text>
						)}
					</View>
					<MaterialIcons name="chevron-right" size={22} color="#C7D2FE" />
				</View>

				{via.length > 0 ? (
					<Text style={styles.via} numberOfLines={2}>
						<Text style={styles.viaLabel}>Via </Text>{via.join(" · ")}
					</Text>
				) : null}

				{service || item.operator || item.transportAuthority ? (
					<View style={styles.chips}>
						{service ? (
							<View style={[styles.chip, { backgroundColor: service.bg, borderColor: service.border }]}>
								<MaterialIcons name={service.icon} size={12} color={service.fg} />
								<Text style={[styles.chipText, { color: service.fg }]}>{item.typeOfService}</Text>
								{serviceInfo?.ac ? <Text style={styles.acText}>AC</Text> : null}
							</View>
						) : null}
						{item.operator ? (
							<View style={[styles.chip, { backgroundColor: operatorColor + "12", borderColor: operatorColor + "40" }]}>
								<View style={[styles.chipDot, { backgroundColor: operatorColor }]} />
								<Text style={[styles.chipText, { color: operatorColor }]}>{item.operator}</Text>
							</View>
						) : null}
						{item.transportAuthority ? (
							<View style={[styles.chip, styles.authorityChip]}>
								<MaterialIcons name="account-balance" size={12} color="#4B5563" />
								<Text style={[styles.chipText, { color: "#4B5563" }]}>{item.transportAuthority}</Text>
							</View>
						) : null}
					</View>
				) : null}

				<View style={styles.stats}>
					<View style={styles.stat}>
						<MaterialIcons name="place" size={14} color="#6B7280" />
						<Text style={styles.statText}>{places.length} {places.length === 1 ? "stop" : "stops"}</Text>
					</View>
					{item.distance ? (
						<View style={styles.stat}>
							<MaterialIcons name="straighten" size={14} color="#6B7280" />
							<Text style={styles.statText}>{item.distance} km</Text>
						</View>
					) : null}
					{item.runningTime ? (
						<View style={styles.stat}>
							<MaterialIcons name="schedule" size={14} color="#6B7280" />
							<Text style={styles.statText}>{item.runningTime}</Text>
						</View>
					) : null}
				</View>
			</TouchableOpacity>
		);
	};

	const searchPanel = search ? (
		<View style={styles.panel}>
			<View style={styles.panelHeader}>
				<Text style={styles.panelTitle}>Find a route</Text>
				<TouchableOpacity style={styles.panelClose} onPress={onClosePanel} hitSlop={8} accessibilityRole="button" accessibilityLabel="Close search">
					<MaterialIcons name="close" size={18} color="#6B7280" />
				</TouchableOpacity>
			</View>
			<View style={styles.stops}>
				<View style={{ flex: 1 }}>
					<StopField label="From" color={FROM_COLOR} icon="trip-origin" value={from} onChange={onFromChange} token={appStore.user.accessToken} />
					<View style={styles.connector} />
					<StopField label="To" color={TO_COLOR} icon="place" value={to} onChange={onToChange} token={appStore.user.accessToken} />
				</View>
				<TouchableOpacity style={styles.swap} onPress={onSwap} disabled={!from && !to} activeOpacity={0.8} accessibilityRole="button" accessibilityLabel="Swap From and To">
					<MaterialIcons name="swap-vert" size={22} color={PRIMARY} />
				</TouchableOpacity>
			</View>
			{from.trim() && to.trim() && !canSearch ? <Text style={styles.panelHint}>From and To must be different stops.</Text> : null}
			<TouchableOpacity style={[styles.searchButton, !canSearch && styles.searchButtonOff]} onPress={onSearch} disabled={!canSearch || loading}
				activeOpacity={0.85} accessibilityRole="button" accessibilityState={{ disabled: !canSearch }}>
				{loading && searched ? <ActivityIndicator size="small" color="#FFFFFF" /> : <MaterialIcons name="search" size={20} color="#FFFFFF" />}
				<Text style={styles.searchButtonText}>Search Routes</Text>
			</TouchableOpacity>
		</View>
	) : null;

	const showSkeleton = loading && !refreshing && routes.length === 0 && !error;
	const header = (
		<View>
			{searchPanel}
			{error ? (
				<View style={styles.errorBox}>
					<MaterialIcons name="error-outline" size={20} color="#B91C1C" />
					<View style={{ flex: 1 }}>
						<Text style={styles.errorTitle}>Couldn't load the routes</Text>
						<Text style={styles.errorText}>{error}</Text>
					</View>
					<TouchableOpacity style={styles.retry} onPress={() => load(lastRequest.current)} accessibilityRole="button">
						<Text style={styles.retryText}>Retry</Text>
					</TouchableOpacity>
				</View>
			) : null}
			{!showSkeleton && (routes.length > 0 || searched) ? (
				<View style={styles.resultsHeader}>
					<View style={{ flex: 1 }}>
						<Text style={styles.resultsCount}>
							{routes.length} {routes.length === 1 ? "route" : "routes"}{searched ? " found" : ""}
						</Text>
						{searched ? <Text style={styles.resultsFor} numberOfLines={1}>{searched.from} → {searched.to}</Text> : null}
					</View>
					{searched ? (
						<TouchableOpacity style={styles.clearLink} onPress={clearSearch} hitSlop={8} accessibilityRole="button">
							<MaterialIcons name="close" size={14} color={PRIMARY} />
							<Text style={styles.clearLinkText}>Clear search</Text>
						</TouchableOpacity>
					) : null}
				</View>
			) : null}
			{showSkeleton ? [0, 1, 2].map((i) => (
				<View key={i} style={[styles.card, { opacity: 1 - i * 0.25 }]}>
					<View style={styles.cardTop}>
						<View style={[styles.thumb, styles.skeleton]} />
						<View style={styles.cardHeading}>
							<View style={[styles.skeleton, { height: 16, width: "70%", borderRadius: 6 }]} />
							<View style={[styles.skeleton, { height: 12, width: "45%", borderRadius: 6, marginTop: 10 }]} />
						</View>
					</View>
					<View style={[styles.skeleton, { height: 22, width: "55%", borderRadius: 11, marginTop: 14 }]} />
				</View>
			)) : null}
		</View>
	);

	const empty = loading || error ? null : (
		<View style={styles.empty}>
			<View style={styles.emptyIcon}>
				<MaterialIcons name={searched ? "search-off" : "alt-route"} size={36} color={PRIMARY} />
			</View>
			<Text style={styles.emptyTitle}>{searched ? "No routes between these stops" : "No routes yet"}</Text>
			<Text style={styles.emptyText}>
				{searched ? "Try nearby stops, or pick the names from the suggestions as you type." : "Tap + at the top to add a route."}
			</Text>
		</View>
	);

	return (
		<FlatList
			ref={refScrollView}
			style={styles.screen}
			contentContainerStyle={styles.content}
			data={showSkeleton ? [] : routes.slice()}
			keyExtractor={(item: any, i) => item.objectId || String(i)}
			renderItem={renderItem}
			extraData={failedPhotos}
			ListHeaderComponent={header}
			ListEmptyComponent={empty}
			keyboardShouldPersistTaps="handled"
			keyboardDismissMode="on-drag"
			refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => load(lastRequest.current, "refresh")} tintColor={PRIMARY} colors={[PRIMARY]} />}
		/>
	);
});

export default observer(RouteBusList);

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: "#F5F7FF" },
	content: { paddingHorizontal: 14, paddingTop: 10, paddingBottom: 28 },

	// Search panel
	panel: {
		backgroundColor: "#FFFFFF", borderRadius: 18, padding: 14, marginBottom: 12,
		shadowColor: "#312E81", shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.08, shadowRadius: 10, elevation: 3,
	},
	panelHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 10 },
	panelTitle: { fontSize: 16, fontWeight: "800", color: "#1E1B4B" },
	panelClose: { width: 30, height: 30, borderRadius: 15, backgroundColor: "#F3F4F6", alignItems: "center", justifyContent: "center" },
	stops: { flexDirection: "row", alignItems: "center" },
	stopRow: { flexDirection: "row", alignItems: "center" },
	stopMarker: { width: 28, alignItems: "center" },
	stopInputBox: { flex: 1, borderRadius: 12, borderWidth: 1, borderColor: "#E4E9F2", backgroundColor: "#F7F9FC", paddingHorizontal: 12, paddingTop: 6, paddingBottom: 4, marginLeft: 6 },
	stopInputBoxFocused: { borderColor: PRIMARY, backgroundColor: "#FFFFFF" },
	stopLabel: { fontSize: 11, fontWeight: "700", color: "#6B7280", letterSpacing: 0.4, textTransform: "uppercase" },
	stopInput: { fontSize: 15, fontWeight: "600", color: "#111827", paddingVertical: 4, paddingHorizontal: 0, minHeight: 28 },
	stopAction: { position: "absolute", right: 10, top: 0, bottom: 0, justifyContent: "center" },
	// The dotted line from the From marker down to the To marker.
	connector: { width: 0, height: 14, marginLeft: 13, borderLeftWidth: 2, borderColor: "#D1D5DB", borderStyle: "dotted" },
	suggestions: { marginLeft: 34, marginTop: 4, borderRadius: 12, borderWidth: 1, borderColor: "#EEF0F5", backgroundColor: "#FFFFFF", overflow: "hidden" },
	suggestion: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: "#F3F4F6" },
	suggestionText: { flex: 1, fontSize: 14, color: "#1F2937" },
	swap: { width: 40, height: 40, borderRadius: 20, marginLeft: 8, backgroundColor: "#EEF2FF", alignItems: "center", justifyContent: "center" },
	panelHint: { marginTop: 10, fontSize: 12, color: "#B45309" },
	searchButton: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, height: 48, borderRadius: 14, backgroundColor: PRIMARY, marginTop: 14 },
	searchButtonOff: { backgroundColor: "#A5B4FC" },
	searchButtonText: { fontSize: 15, fontWeight: "700", color: "#FFFFFF" },

	// Results
	resultsHeader: { flexDirection: "row", alignItems: "center", marginBottom: 8, marginHorizontal: 4 },
	resultsCount: { fontSize: 13, fontWeight: "700", color: "#6B7280", letterSpacing: 0.3 },
	resultsFor: { marginTop: 2, fontSize: 15, fontWeight: "800", color: "#1E1B4B" },
	clearLink: { flexDirection: "row", alignItems: "center", gap: 2, paddingHorizontal: 10, height: 30, borderRadius: 15, backgroundColor: "#EEF2FF" },
	clearLinkText: { fontSize: 12, fontWeight: "700", color: PRIMARY },

	card: {
		backgroundColor: "#FFFFFF", borderRadius: 18, padding: 14, marginBottom: 12, borderWidth: 1, borderColor: "#EEF0F5",
		shadowColor: "#312E81", shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.06, shadowRadius: 8, elevation: 2,
	},
	cardTop: { flexDirection: "row", alignItems: "center" },
	thumb: { width: 60, height: 60, borderRadius: 14, backgroundColor: "#F5F7FF", borderWidth: 1, borderColor: "#E0E7FF", alignItems: "center", justifyContent: "center", overflow: "hidden" },
	thumbImage: { width: 56, height: 56 },
	cardHeading: { flex: 1, marginLeft: 12, marginRight: 4 },
	titleRow: { flexDirection: "row", alignItems: "center" },
	routeNo: { backgroundColor: "#1E1B4B", borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3, marginRight: 8, maxWidth: 90 },
	routeNoText: { color: "#FDE047", fontSize: 13, fontWeight: "900", letterSpacing: 0.4 },
	title: { flex: 1, fontSize: 16, fontWeight: "800", color: "#111827" },
	endsRow: { flexDirection: "row", alignItems: "center", marginTop: 6 },
	endDot: { width: 7, height: 7, borderRadius: 4, marginRight: 5 },
	endText: { flexShrink: 1, fontSize: 13, fontWeight: "600", color: "#374151" },
	muted: { marginTop: 6, fontSize: 13, color: "#9CA3AF" },
	via: { marginTop: 10, fontSize: 12, lineHeight: 18, color: "#6B7280" },
	viaLabel: { fontWeight: "700", color: "#9CA3AF" },
	chips: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 10 },
	chip: { flexDirection: "row", alignItems: "center", gap: 4, borderWidth: 1, borderRadius: 10, paddingVertical: 3, paddingHorizontal: 8 },
	chipDot: { width: 6, height: 6, borderRadius: 3 },
	chipText: { fontSize: 11, fontWeight: "700" },
	acText: { fontSize: 10, fontWeight: "800", color: "#0369A1", backgroundColor: "#E0F2FE", borderRadius: 6, paddingHorizontal: 4, overflow: "hidden" },
	authorityChip: { backgroundColor: "#F3F4F6", borderColor: "#E5E7EB" },
	stats: { flexDirection: "row", alignItems: "center", gap: 16, marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: "#F3F4F6" },
	stat: { flexDirection: "row", alignItems: "center", gap: 4 },
	statText: { fontSize: 12, fontWeight: "700", color: "#374151" },
	skeleton: { backgroundColor: "#EEF0F5", borderColor: "#EEF0F5" },

	// Error and empty
	errorBox: { flexDirection: "row", alignItems: "center", gap: 10, padding: 12, marginBottom: 12, borderRadius: 14, backgroundColor: "#FEF2F2", borderWidth: 1, borderColor: "#FECACA" },
	errorTitle: { fontSize: 14, fontWeight: "700", color: "#991B1B" },
	errorText: { marginTop: 2, fontSize: 12, color: "#B91C1C" },
	retry: { paddingHorizontal: 12, height: 32, borderRadius: 16, backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: "#FECACA", justifyContent: "center" },
	retryText: { fontSize: 13, fontWeight: "700", color: "#B91C1C" },
	empty: { alignItems: "center", paddingVertical: 50, paddingHorizontal: 30 },
	emptyIcon: { width: 72, height: 72, borderRadius: 36, backgroundColor: "#EEF2FF", alignItems: "center", justifyContent: "center", marginBottom: 14 },
	emptyTitle: { fontSize: 17, fontWeight: "800", color: "#1E1B4B", textAlign: "center" },
	emptyText: { marginTop: 6, fontSize: 14, color: "#6B7280", textAlign: "center" },
});
