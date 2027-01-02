import React, { useEffect, useRef, useState } from "react";
import { StyleSheet, View, TouchableOpacity, ActivityIndicator, FlatList, Text as RNText, TextInput } from "react-native";
import { useStore } from "mobx-store-provider";
import axios from "axios";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { Image } from "expo-image";
import Galeria from "@nandorojo/galeria/build/GaleriaView";
import AppStore from "../../../store/AppStore";
import { vehicleTypeIcon } from "../../../app/routes-common";
import { seatLayoutPhotoUrl } from "../../../components/vehicle-select-dropdown.component";
import { ServiceAreasLine } from "../../../components/service-areas-line.component";
import { BASE_URL } from "../../../config";

const PAGE_SIZE = 10;
const PRIMARY = "#4F46E5";

const photoUrl = (path?: string) => !path ? "" : path.startsWith("http") ? path : BASE_URL + path;

type VehicleRow = {
	transportServiceId: string;
	transportServiceName?: string;
	themeColor?: string;
	id?: string;
	title?: string;
	regNumber?: string;
	vehicleType?: string;
	vehicleSeatLayoutId?: string;
	serviceAreas?: { place?: string }[];
	photos?: string[];
};

const rowKey = (v: VehicleRow, index: number) => `${v.transportServiceId}:${v.id || v.regNumber || index}`;

/** Every vehicle of the transport services the user may see, ten at a time, searchable by registration number. */
const AllVehicles = ({ navigation }): React.ReactElement => {
	const appStore = useStore(AppStore);
	const client = axios.create({ baseURL: BASE_URL, timeout: 30000 });

	const [vehicles, setVehicles] = useState<VehicleRow[]>([]);
	const [query, setQuery] = useState("");
	const [loading, setLoading] = useState(true);
	const [loadingMore, setLoadingMore] = useState(false);
	const [hasMore, setHasMore] = useState(false);
	const [loadError, setLoadError] = useState(false);
	const [moreError, setMoreError] = useState(false);
	const [failedPhotos, setFailedPhotos] = useState<string[]>([]);
	const requestNo = useRef(0);
	// The list also reports reaching its end when it first draws; load more only after the user has scrolled.
	const userScrolled = useRef(false);

	// The first page for a search, or with `more` the next page after those loaded.
	const load = async (q: string, more = false) => {
		const no = ++requestNo.current;
		userScrolled.current = false;
		if (more) { setLoadingMore(true); setMoreError(false); } else { setLoadError(false); }
		try {
			const response = await client.get("/transportServices/vehicles", {
				headers: { Accept: "application/json", token: appStore.user.accessToken },
				params: { ...(q ? { q } : {}), skip: more ? vehicles.length : 0, limit: PAGE_SIZE },
			});
			if (no !== requestNo.current) return;
			const page: VehicleRow[] = Array.isArray(response.data) ? response.data : [];
			// A vehicle added or removed meanwhile shifts the pages by one: keep each vehicle once.
			setVehicles(prev => {
				if (!more) return page;
				const have = new Set(prev.map(rowKey));
				return [...prev, ...page.filter((v, i) => !have.has(rowKey(v, prev.length + i)))];
			});
			setHasMore(page.length === PAGE_SIZE);
		} catch (err) {
			console.log(err);
			if (no !== requestNo.current) return;
			if (more) setMoreError(true); else { setVehicles([]); setHasMore(false); setLoadError(true); }
		} finally {
			if (no === requestNo.current) { setLoading(false); setLoadingMore(false); }
		}
	};

	const loadMore = () => load(query.trim(), true);
	const onEndReached = () => {
		if (!userScrolled.current || !hasMore || loading || loadingMore || moreError) return;
		loadMore();
	};
	// A scroll that starts at the end doesn't report reaching it again; check when the scroll settles.
	const onMomentumScrollEnd = (e: any) => {
		const { layoutMeasurement, contentOffset, contentSize } = e.nativeEvent;
		if (layoutMeasurement.height + contentOffset.y >= contentSize.height - layoutMeasurement.height * 0.4) onEndReached();
	};

	// Only when the page opens, so coming back from a transport service keeps the place in the list.
	useEffect(() => {
		load("");
	}, []);

	// Search as you type, after a short pause.
	const firstQuery = useRef(true);
	useEffect(() => {
		if (firstQuery.current) { firstQuery.current = false; return; }
		setLoading(true);
		const timer = setTimeout(() => load(query.trim()), 300);
		return () => clearTimeout(timer);
	}, [query]);

	const openService = (v: VehicleRow) => navigation.navigate("TransportService", { id: v.transportServiceId });

	const renderItem = ({ item: v }: { item: VehicleRow }) => {
		const usable = (list?: string[]) => (list || []).map(photoUrl).filter(url => !!url && !url.endsWith("/") && !failedPhotos.includes(url));
		const own = usable(v.photos);
		const layoutFirst = seatLayoutPhotoUrl(v.vehicleSeatLayoutId);
		// No photo of its own: the seat layout's first photo.
		const photos = own.length > 0 ? own : layoutFirst && !failedPhotos.includes(layoutFirst) ? [layoutFirst] : [];
		const photo = photos[0];
		const color = v.themeColor || "#142169";
		return (
			<View style={styles.card}>
				<View style={styles.thumb}>
					{photo ? (
						<>
							<Image source={{ uri: photo }} contentFit="cover" blurRadius={18} style={StyleSheet.absoluteFill} />
							<Galeria urls={photos}>
								<Galeria.Image>
									<Image source={{ uri: photo }} contentFit="contain" style={styles.thumbImage} transition={150}
										onError={() => setFailedPhotos(prev => prev.includes(photo) ? prev : [...prev, photo])} />
								</Galeria.Image>
							</Galeria>
							{own.length === 0 && (
								<View style={styles.layoutTag} pointerEvents="none">
									<MaterialIcons name="event-seat" size={10} color="#FFFFFF" />
									<RNText style={styles.layoutTagText}>Layout</RNText>
								</View>
							)}
						</>
					) : (
						<TouchableOpacity style={styles.thumbEmpty} onPress={() => openService(v)} activeOpacity={0.8}>
							<MaterialIcons name={vehicleTypeIcon(v.vehicleType)} size={30} color="#C7D2FE" />
						</TouchableOpacity>
					)}
				</View>
				<TouchableOpacity style={styles.cardBody} onPress={() => openService(v)} activeOpacity={0.85}
					accessibilityRole="button" accessibilityLabel={`${v.title || "Vehicle"} ${v.regNumber || ""}, ${v.transportServiceName || ""}`}>
					<View style={styles.regRow}>
						<RNText style={[styles.reg, !v.regNumber && styles.regMissing]} numberOfLines={1}>{v.regNumber || "No reg. number"}</RNText>
					</View>
					<RNText style={styles.title} numberOfLines={1}>{v.title || "Untitled vehicle"}{v.vehicleType ? ` · ${v.vehicleType}` : ""}</RNText>
					<View style={styles.serviceRow}>
						<View style={[styles.serviceDot, { backgroundColor: color }]} />
						<RNText style={styles.serviceName} numberOfLines={1}>{v.transportServiceName || "Transport service"}</RNText>
					</View>
					<ServiceAreasLine areas={v.serviceAreas} />
				</TouchableOpacity>
				<MaterialIcons name="chevron-right" size={22} color="#9CA3AF" style={styles.chevron} />
			</View>
		);
	};

	const q = query.trim();
	return (
		<View style={styles.screen}>
			{/* Stays in place while the list scrolls under it. */}
			<View style={styles.fixedTop}>
				<View style={styles.searchBox}>
					<MaterialIcons name="search" size={20} color="#9CA3AF" />
					<TextInput
						style={styles.searchInput}
						value={query}
						onChangeText={setQuery}
						placeholder="Search by registration number"
						placeholderTextColor="#9CA3AF"
						autoCorrect={false}
						autoCapitalize="characters"
						accessibilityLabel="Search vehicles by registration number"
					/>
					{!!query && (
						<TouchableOpacity onPress={() => setQuery("")} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} accessibilityLabel="Clear search">
							<MaterialIcons name="cancel" size={18} color="#9CA3AF" />
						</TouchableOpacity>
					)}
				</View>
				{!loading && vehicles.length > 0 && (
					<RNText style={styles.countText}>{vehicles.length}{hasMore ? "+" : ""} {vehicles.length === 1 && !hasMore ? "vehicle" : "vehicles"}</RNText>
				)}
			</View>

			{loading ? (
				<View style={styles.loadingBox}>
					<ActivityIndicator size="large" color={PRIMARY} />
					<RNText style={styles.loadingText}>Loading vehicles…</RNText>
				</View>
			) : (
				<FlatList
					style={styles.screen}
					contentContainerStyle={styles.content}
					keyboardShouldPersistTaps="handled"
					data={vehicles}
					extraData={failedPhotos}
					keyExtractor={rowKey}
					renderItem={renderItem}
					onEndReached={onEndReached}
					onEndReachedThreshold={0.4}
					onScrollBeginDrag={() => { userScrolled.current = true; }}
					onMomentumScrollEnd={onMomentumScrollEnd}
					ListEmptyComponent={
						<View style={styles.emptyState}>
							<View style={styles.emptyIcon}>
								<MaterialIcons name={loadError ? "cloud-off" : q ? "search-off" : "directions-bus"} size={40} color={PRIMARY} />
							</View>
							<RNText style={styles.emptyTitle}>{loadError ? "Couldn't load vehicles" : q ? "No matches" : "No vehicles yet"}</RNText>
							<RNText style={styles.emptySubtitle}>
								{loadError ? "Please check your connection." : q ? `No registration number matches “${q}”.` : "Vehicles added to transport services show up here."}
							</RNText>
							{loadError && (
								<TouchableOpacity style={styles.retryButton} onPress={() => { setLoading(true); load(q); }} accessibilityRole="button">
									<RNText style={styles.retryText}>Try again</RNText>
								</TouchableOpacity>
							)}
						</View>
					}
					ListFooterComponent={
						loadingMore ? (
							<View style={styles.listFooter}>
								<ActivityIndicator color={PRIMARY} />
								<RNText style={styles.listFooterText}>Loading more…</RNText>
							</View>
						) : moreError ? (
							<TouchableOpacity style={styles.listFooter} onPress={loadMore} accessibilityRole="button">
								<MaterialIcons name="refresh" size={18} color="#DC2626" />
								<RNText style={[styles.listFooterText, { color: "#B91C1C" }]}>Couldn't load more. Tap to retry.</RNText>
							</TouchableOpacity>
						) : hasMore ? (
							// For when the loaded vehicles don't fill the screen, so it can't be scrolled.
							<TouchableOpacity style={styles.listFooter} onPress={loadMore} accessibilityRole="button">
								<MaterialIcons name="expand-more" size={20} color={PRIMARY} />
								<RNText style={[styles.listFooterText, { color: PRIMARY }]}>Show more</RNText>
							</TouchableOpacity>
						) : null
					}
				/>
			)}
		</View>
	);
};

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: "#F5F7FF" },
	fixedTop: {
		paddingHorizontal: 14, paddingTop: 14, paddingBottom: 6, backgroundColor: "#F5F7FF",
		borderBottomWidth: 1, borderBottomColor: "#E4E9F2",
	},
	searchBox: {
		flexDirection: "row", alignItems: "center", backgroundColor: "#FFFFFF", borderRadius: 14,
		borderWidth: 1, borderColor: "#E4E9F2", paddingHorizontal: 12, minHeight: 46,
	},
	searchInput: { flex: 1, fontSize: 15, color: "#111827", marginLeft: 8, paddingVertical: 8 },
	countText: {
		fontSize: 12, fontWeight: "800", color: "#6B7280", textTransform: "uppercase", letterSpacing: 0.6, marginTop: 12, marginLeft: 4,
	},
	content: { paddingHorizontal: 14, paddingTop: 4, paddingBottom: 32 },
	loadingBox: { flex: 1, alignItems: "center", justifyContent: "center" },
	loadingText: { marginTop: 10, color: "#6B7280", fontSize: 14 },

	card: {
		flexDirection: "row", alignItems: "center", backgroundColor: "#FFFFFF", borderRadius: 18, marginTop: 10, padding: 10,
		shadowColor: "#312E81", shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.08, shadowRadius: 10, elevation: 3,
	},
	thumb: { width: 104, height: 78, borderRadius: 12, overflow: "hidden", backgroundColor: "#EEF2FF" },
	thumbImage: { width: "100%", height: "100%" },
	thumbEmpty: { flex: 1, alignItems: "center", justifyContent: "center" },
	layoutTag: {
		position: "absolute", left: 4, bottom: 4, flexDirection: "row", alignItems: "center",
		backgroundColor: "rgba(17,24,39,0.6)", borderRadius: 999, paddingHorizontal: 5, paddingVertical: 2,
	},
	layoutTagText: { color: "#FFFFFF", fontSize: 9, fontWeight: "700", marginLeft: 2 },
	cardBody: { flex: 1, marginLeft: 12 },
	regRow: { flexDirection: "row" },
	reg: {
		fontSize: 14, fontWeight: "800", color: "#1E1B4B", letterSpacing: 1, backgroundColor: "#FEF3C7",
		borderRadius: 6, borderWidth: 1, borderColor: "#FCD34D", paddingHorizontal: 6, paddingVertical: 1, overflow: "hidden",
	},
	regMissing: { color: "#9CA3AF", backgroundColor: "#F3F4F6", borderColor: "#E5E7EB", letterSpacing: 0, fontWeight: "600" },
	title: { fontSize: 15, fontWeight: "700", color: "#111827", marginTop: 5 },
	serviceRow: { flexDirection: "row", alignItems: "center", marginTop: 3 },
	serviceDot: { width: 8, height: 8, borderRadius: 4, marginRight: 6 },
	serviceName: { flexShrink: 1, fontSize: 12, color: "#4B5563", fontWeight: "600" },
	chevron: { marginLeft: 4 },

	emptyState: { alignItems: "center", paddingVertical: 48, paddingHorizontal: 24 },
	emptyIcon: { width: 76, height: 76, borderRadius: 38, backgroundColor: "#EEF2FF", alignItems: "center", justifyContent: "center", marginBottom: 14 },
	emptyTitle: { fontSize: 17, fontWeight: "800", color: "#1E1B4B" },
	emptySubtitle: { fontSize: 14, color: "#6B7280", textAlign: "center", marginTop: 6 },
	retryButton: { marginTop: 14, backgroundColor: PRIMARY, borderRadius: 12, paddingHorizontal: 18, paddingVertical: 10 },
	retryText: { color: "#FFFFFF", fontWeight: "700" },
	listFooter: { flexDirection: "row", alignItems: "center", justifyContent: "center", paddingVertical: 16 },
	listFooterText: { marginLeft: 8, color: "#6B7280", fontSize: 14, fontWeight: "600" },
});

export default AllVehicles;
