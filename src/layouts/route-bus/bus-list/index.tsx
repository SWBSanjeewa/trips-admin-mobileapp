import React, { useCallback, useEffect, useRef, useState } from "react";
import { FlatList, ListRenderItemInfo, RefreshControl, StyleSheet, Text, TouchableOpacity, View } from "react-native";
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
import { FROM_COLOR, SearchResultsHeader, StopSearchPanel, TO_COLOR } from "../../../components/stop-search-panel.component";

const PRIMARY = "#4F46E5";
const client = axios.create({ baseURL: BASE_URL, timeout: 20000 });

type Request = { url: string; params?: Record<string, string> };
const ALL_ROUTES: Request = { url: "/routeBuses/getAll" };
const SEARCH_URL = "/routebuses/search/buses";

const errorMessage = (err: any): string => {
	if (err?.response) return err.response.data?.message || `The server returned an error (${err.response.status}).`;
	if (err?.request) return "Please check your connection and try again.";
	return err?.message || "Please try again.";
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

	// Stops of every route the server knows, in both directions.
	const suggest = async (q: string): Promise<string[]> => {
		const { data } = await client.get(`/routebuses/stoppings/search/${encodeURIComponent(q)}`, { headers: { Accept: "application/json", token: appStore.user.accessToken } });
		return Array.isArray(data) ? data : [];
	};

	const onFromChange = (value: string) => { setFrom(value); appStore.searchContext.setFrom(value); };
	const onToChange = (value: string) => { setTo(value); appStore.searchContext.setTo(value); };
	const onSearch = () => {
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
		<StopSearchPanel title="Find a route" from={from} to={to} onFromChange={onFromChange} onToChange={onToChange} suggest={suggest}
			onSearch={onSearch} onClose={onClosePanel} busy={loading && !!searched} buttonText="Search Routes" />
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
				<SearchResultsHeader count={routes.length} noun={["route", "routes"]} searched={searched ? `${searched.from} → ${searched.to}` : ""} onClear={clearSearch} />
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
