import React,{useState,useRef,useEffect} from "react";
import { useFocusEffect, useRoute } from '@react-navigation/native';
import { StyleSheet, View, TouchableOpacity, ActivityIndicator, FlatList, Text as RNText, TextInput, Alert, Linking } from "react-native";

import AppStore from "../../../store/AppStore";
import { useStore } from "mobx-store-provider";

import axios, { AxiosResponse, AxiosRequestConfig, RawAxiosRequestHeaders } from 'axios';

import RBSheet from 'react-native-raw-bottom-sheet';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { BASE_URL } from '../../../config';
import { ServiceAreasLine } from '../../../components/service-areas-line.component';

const client = axios.create({
	baseURL: BASE_URL
});

const PRIMARY = "#4F46E5";
// Services loaded at a time; the next ones load when the list is scrolled to the bottom.
const PAGE_SIZE = 10;

const initials = (name: string): string =>
	(name || "?").trim().split(/\s+/).slice(0, 2).map(part => part[0]?.toUpperCase() || "").join("") || "?";

export default React.forwardRef(({ navigation, searchCallback, search }: any, ref) => {

	const appStore = useStore(AppStore);
	const route = useRoute<any>();

	// Opened from a tour schedule to pick a service: tapping a card selects it.
	const pickMode = route.params?.viewFrom == "tour-schedule";

	const [transportServices, setTransportServices] = useState<any[]>([]);
	const [loading, setLoading] = useState(true);
	const [loadingMore, setLoadingMore] = useState(false);
	const [hasMore, setHasMore] = useState(false);
	const [moreError, setMoreError] = useState(false);
	// Only the latest request counts: a new search replaces a page still loading.
	const requestNo = useRef(0);
	// The list also reports reaching its end when it first draws; load more only after the user has scrolled.
	const userScrolled = useRef(false);
	const [query, setQuery] = useState("");
	const [busy, setBusy] = useState(false);
	const [selected, setSelected] = useState<any>(null);

	const refRBSheetActions = useRef<any>();
	const refRBSheetDeleteConfirm = useRef<any>();

	const config = (): AxiosRequestConfig => ({
		headers: {
		  'Accept': 'application/json',
		  'token': appStore.user.accessToken
		} as RawAxiosRequestHeaders,
	});

	// The first page for a search (names starting with q), or with `more` the next page after those loaded.
	const loadTransportServices = async(q: string = "", more = false) => {
		const no = ++requestNo.current;
		if (more) { setLoadingMore(true); setMoreError(false); }
		// Each new page waits for another scroll.
		userScrolled.current = false;
		try {
			const skip = more ? transportServices.length : 0;
			const response: AxiosResponse = await client.get(`/transportServices/list`, {
				...config(), params: { ...(q ? { q } : {}), skip, limit: PAGE_SIZE },
			});
			if (no !== requestNo.current) return;
			const page: any[] = Array.isArray(response.data) ? response.data : [];
			// A service deleted meanwhile shifts the pages by one: keep each service once.
			setTransportServices(prev => {
				if (!more) return page;
				const have = new Set(prev.map(s => s._id));
				return [...prev, ...page.filter(s => !have.has(s._id))];
			});
			setHasMore(page.length === PAGE_SIZE);
		} catch(err) {
			console.log(err);
			if (no === requestNo.current && more) setMoreError(true);
		} finally {
			if (no === requestNo.current) {
				setLoading(false);
				setLoadingMore(false);
			}
		}
	};

	const onEndReached = () => {
		if (!userScrolled.current || !hasMore || loading || loadingMore || moreError) return;
		loadTransportServices(query.trim(), true);
	};

	// A scroll that starts at the end doesn't report reaching it again; check when the scroll settles.
	const onEndReachedIfNear = (e: any) => {
		const { layoutMeasurement, contentOffset, contentSize } = e.nativeEvent;
		if (layoutMeasurement.height + contentOffset.y >= contentSize.height - layoutMeasurement.height * 0.4) onEndReached();
	};

	useFocusEffect(
		React.useCallback(() => {
			loadTransportServices(query.trim());
		}, [])
	);

	// Search as you type, after a short pause.
	const firstQuery = useRef(true);
	useEffect(() => {
		if (firstQuery.current) { firstQuery.current = false; return; }
		const timer = setTimeout(() => loadTransportServices(query.trim()), 300);
		return () => clearTimeout(timer);
	}, [query]);

	const q = query.trim().toLowerCase();
	// Service areas whose place has what was typed.
	const matchingAreas = (s: any): any[] => !q ? [] : (s.preferredServiceAreas || []).filter((a: any) => (a?.place || "").toLowerCase().includes(q));
	// Narrows the loaded list at once while typing; the server's answer follows.
	const shown = (q
		? transportServices.filter(s => (s.name || "").toLowerCase().includes(q) || (s.address || "").toLowerCase().includes(q) || matchingAreas(s).length > 0)
		: transportServices
	).slice().sort((a, b) =>
		// Default service first.
		Number(b._id === appStore.user.defaultTransportServiceId) - Number(a._id === appStore.user.defaultTransportServiceId));

	const openService = (item: any) => {
		navigation && navigation.navigate("TransportService", { id: item._id });
	};

	const onItemPress = (item: any): void => {
		if (pickMode) {
			const index = route.params?.index;
			appStore.tour.schedules[index].setTransportServiceId(item._id);
			appStore.tour.schedules[index].setTransportServiceName(item.name);
			navigation && navigation.navigate("TourSchedule", { index });
			return;
		}
		openService(item);
	};

	const onMorePress = (item: any): void => {
		setSelected(item);
		refRBSheetActions.current?.open();
	};

	const onEditPress = () => {
		refRBSheetActions.current?.close();
		if (selected) openService(selected);
	};

	const onDefaultTransportServiceSetPress = async() => {
		if (!selected) return;
		setBusy(true);
		try {
			await client.put(`/users/`+appStore.user.mobileNumber+`/defaultTransportServiceId/`+selected._id, {}, config());
			appStore.user.setDefaultTransportServiceId(selected._id);
			refRBSheetActions.current?.close();
		} catch(err) {
			console.log(err);
			Alert.alert("Could not set default", "Please check your connection and try again.");
		} finally {
			setBusy(false);
		}
	};

	const onDeleteConfirmPress = async() => {
		if (!selected) return;
		setBusy(true);
		try {
			await client.delete(`/transportServices/`+selected._id, config());
			setTransportServices(prev => prev.filter(s => s._id !== selected._id));
			refRBSheetDeleteConfirm.current?.close();
			refRBSheetActions.current?.close();
		} catch(err) {
			console.log(err);
			Alert.alert("Could not delete", "Please check your connection and try again.");
		} finally {
			setBusy(false);
		}
	};

	const onCallPress = (number: string) => {
		Linking.openURL("tel:" + number).catch(() => {});
	};

	const renderItem = (item: any) => {
		const color = item.themeColor || "#142169";
		const isDefault = item._id === appStore.user.defaultTransportServiceId;
		const areasFound = matchingAreas(item);
		return (
			<TouchableOpacity
				key={item._id}
				style={[styles.card, isDefault && { borderColor: color + "66" }]}
				onPress={() => onItemPress(item)}
				activeOpacity={0.88}
				accessibilityRole="button"
				accessibilityLabel={`${item.name}${isDefault ? ", default" : ""}`}>
				<View style={[styles.cardAccent, { backgroundColor: color }]} />
				<View style={[styles.logo, { backgroundColor: color }]}>
					<RNText style={styles.logoText}>{initials(item.name)}</RNText>
				</View>
				<View style={styles.cardBody}>
					<View style={styles.nameRow}>
						<RNText style={styles.name} numberOfLines={1}>{item.name || "Unnamed service"}</RNText>
						{isDefault && (
							<View style={styles.defaultBadge}>
								<MaterialIcons name="star" size={11} color="#B45309" />
								<RNText style={styles.defaultBadgeText}>DEFAULT</RNText>
							</View>
						)}
					</View>
					{!!item.address && (
						<View style={styles.infoRow}>
							<MaterialIcons name="place" size={13} color="#9CA3AF" />
							<RNText style={styles.infoText} numberOfLines={1}>{item.address}</RNText>
						</View>
					)}
					{areasFound.length > 0 && <ServiceAreasLine areas={areasFound} label="Serves" style={styles.infoRow} />}
					{!!item.officeNumber && (
						<TouchableOpacity style={styles.infoRow} onPress={() => onCallPress(item.officeNumber)} hitSlop={{ top: 4, bottom: 4 }} accessibilityRole="button" accessibilityLabel={`Call ${item.officeNumber}`}>
							<MaterialIcons name="call" size={13} color="#047857" />
							<RNText style={[styles.infoText, { color: "#047857", fontWeight: "600" }]}>{item.officeNumber}</RNText>
						</TouchableOpacity>
					)}
				</View>
				{pickMode ? (
					<MaterialIcons name="chevron-right" size={24} color="#9CA3AF" />
				) : (
					<TouchableOpacity
						style={styles.moreButton}
						onPress={() => onMorePress(item)}
						hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
						accessibilityRole="button"
						accessibilityLabel={`More actions for ${item.name}`}>
						<MaterialIcons name="more-vert" size={22} color="#6B7280" />
					</TouchableOpacity>
				)}
			</TouchableOpacity>
		);
	};

	if (loading) {
		return (
			<View style={styles.loadingBox}>
				<ActivityIndicator size="large" color={PRIMARY} />
				<RNText style={styles.loadingText}>Loading transport services…</RNText>
			</View>
		);
	}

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
						placeholder="Search by name or service area"
						placeholderTextColor="#9CA3AF"
						autoCorrect={false}
						accessibilityLabel="Search transport services by name or service area"
					/>
					{!!query && (
						<TouchableOpacity onPress={() => setQuery("")} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} accessibilityLabel="Clear search">
							<MaterialIcons name="cancel" size={18} color="#9CA3AF" />
						</TouchableOpacity>
					)}
				</View>

				{shown.length > 0 && (
					<RNText style={styles.countText}>{shown.length}{hasMore ? "+" : ""} {shown.length === 1 && !hasMore ? "service" : "services"}</RNText>
				)}
			</View>
			<FlatList
				style={styles.screen}
				contentContainerStyle={styles.content}
				keyboardShouldPersistTaps="handled"
				data={shown}
				keyExtractor={(item) => String(item._id)}
				renderItem={({ item }) => renderItem(item)}
				onEndReached={onEndReached}
				onScrollBeginDrag={() => { userScrolled.current = true; }}
				onMomentumScrollEnd={onEndReachedIfNear}
				onEndReachedThreshold={0.4}
				ListHeaderComponent={
					<>
						{pickMode && (
							<View style={styles.pickBanner}>
								<MaterialIcons name="touch-app" size={18} color={PRIMARY} />
								<RNText style={styles.pickBannerText}>Choose the transport service for this schedule.</RNText>
							</View>
						)}
					</>
				}
				ListEmptyComponent={
					<View style={styles.emptyState}>
						<View style={styles.emptyIcon}>
							<MaterialIcons name={q ? "search-off" : "business"} size={40} color={PRIMARY} />
						</View>
						<RNText style={styles.emptyTitle}>{q ? "No matches" : "No transport services yet"}</RNText>
						<RNText style={styles.emptySubtitle}>
							{q ? `No name or service area matches “${query.trim()}”.` : "Tap the + button above to create your first transport service."}
						</RNText>
					</View>
				}
				ListFooterComponent={
					loadingMore ? (
						<View style={styles.listFooter}>
							<ActivityIndicator color={PRIMARY} />
							<RNText style={styles.listFooterText}>Loading more…</RNText>
						</View>
					) : moreError ? (
						<TouchableOpacity style={styles.listFooter} onPress={() => loadTransportServices(query.trim(), true)} accessibilityRole="button">
							<MaterialIcons name="refresh" size={18} color="#DC2626" />
							<RNText style={[styles.listFooterText, { color: "#B91C1C" }]}>Couldn't load more. Tap to retry.</RNText>
						</TouchableOpacity>
					) : hasMore && !loading ? (
						// For when the loaded services don't fill the screen, so it can't be scrolled.
						<TouchableOpacity style={styles.listFooter} onPress={() => loadTransportServices(query.trim(), true)} accessibilityRole="button">
							<MaterialIcons name="expand-more" size={20} color={PRIMARY} />
							<RNText style={[styles.listFooterText, { color: PRIMARY }]}>Show more</RNText>
						</TouchableOpacity>
					) : null
				}
			/>

			{/* Actions for one service */}
			<RBSheet ref={refRBSheetActions} draggable dragOnContent height={300} customStyles={{ container: styles.sheet }}>
				<View style={styles.sheetBody}>
					{!!selected && (
						<View style={styles.sheetHeader}>
							<View style={[styles.sheetLogo, { backgroundColor: selected.themeColor || "#142169" }]}>
								<RNText style={styles.sheetLogoText}>{initials(selected.name)}</RNText>
							</View>
							<RNText style={styles.sheetTitle} numberOfLines={1}>{selected.name}</RNText>
						</View>
					)}
					<TouchableOpacity style={styles.sheetRow} onPress={onEditPress} activeOpacity={0.8} accessibilityRole="button">
						<View style={[styles.sheetIcon, { backgroundColor: "#EEF2FF" }]}>
							<MaterialIcons name="edit" size={18} color={PRIMARY} />
						</View>
						<RNText style={styles.sheetRowText}>Open and edit</RNText>
						<MaterialIcons name="chevron-right" size={22} color="#9CA3AF" />
					</TouchableOpacity>
					{!!selected && selected._id !== appStore.user.defaultTransportServiceId && (
						<TouchableOpacity style={styles.sheetRow} onPress={onDefaultTransportServiceSetPress} disabled={busy} activeOpacity={0.8} accessibilityRole="button">
							<View style={[styles.sheetIcon, { backgroundColor: "#FEF3C7" }]}>
								<MaterialIcons name="star" size={18} color="#B45309" />
							</View>
							<RNText style={styles.sheetRowText}>Set as default</RNText>
							{busy ? <ActivityIndicator size="small" color="#B45309" /> : <MaterialIcons name="chevron-right" size={22} color="#9CA3AF" />}
						</TouchableOpacity>
					)}
					<TouchableOpacity style={styles.sheetRow} onPress={() => refRBSheetDeleteConfirm.current?.open()} activeOpacity={0.8} accessibilityRole="button">
						<View style={[styles.sheetIcon, { backgroundColor: "#FEF2F2" }]}>
							<MaterialIcons name="delete-outline" size={18} color="#DC2626" />
						</View>
						<RNText style={[styles.sheetRowText, { color: "#DC2626" }]}>Delete</RNText>
						<MaterialIcons name="chevron-right" size={22} color="#9CA3AF" />
					</TouchableOpacity>
				</View>

				<RBSheet draggable dragOnContent key="transportServiceDeleteConfirm" ref={refRBSheetDeleteConfirm} height={290} customStyles={{ container: styles.sheet }}>
					<View style={styles.sheetBody}>
						<View style={styles.confirmIcon}>
							<MaterialIcons name="warning-amber" size={28} color="#DC2626" />
						</View>
						<RNText style={styles.confirmTitle}>Delete {selected?.name || "this transport service"}?</RNText>
						<RNText style={styles.confirmText}>The transport service and all its buses will be removed permanently. This can't be undone.</RNText>
						<View style={styles.confirmActions}>
							<TouchableOpacity style={styles.confirmCancel} onPress={() => refRBSheetDeleteConfirm.current?.close()} disabled={busy} activeOpacity={0.8} accessibilityRole="button">
								<RNText style={styles.confirmCancelText}>Cancel</RNText>
							</TouchableOpacity>
							<TouchableOpacity style={[styles.confirmDelete, busy && { opacity: 0.6 }]} onPress={onDeleteConfirmPress} disabled={busy} activeOpacity={0.85} accessibilityRole="button">
								{busy ? (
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
			</RBSheet>
		</View>
	);
});

const styles = StyleSheet.create({
	listFooter: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingVertical: 16 },
	listFooterText: { fontSize: 13, color: "#6B7280" },
	screen: {
		flex: 1,
		backgroundColor: "#F5F7FF",
	},
	content: {
		paddingHorizontal: 14,
		paddingTop: 4,
		paddingBottom: 32,
	},
	fixedTop: {
		paddingHorizontal: 14,
		paddingTop: 14,
		paddingBottom: 6,
		backgroundColor: "#F5F7FF",
		borderBottomWidth: 1,
		borderBottomColor: "#E4E9F2",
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
	pickBanner: {
		flexDirection: "row",
		alignItems: "center",
		backgroundColor: "#EEF2FF",
		borderColor: "#C7D2FE",
		borderWidth: 1,
		borderRadius: 14,
		padding: 12,
		marginTop: 8,
	},
	pickBannerText: {
		flex: 1,
		marginLeft: 8,
		fontSize: 14,
		fontWeight: "600",
		color: "#3730A3",
	},
	searchBox: {
		flexDirection: "row",
		alignItems: "center",
		backgroundColor: "#FFFFFF",
		borderRadius: 14,
		borderWidth: 1,
		borderColor: "#E4E9F2",
		paddingHorizontal: 12,
		minHeight: 46,
	},
	searchInput: {
		flex: 1,
		fontSize: 15,
		color: "#111827",
		marginLeft: 8,
		paddingVertical: 8,
	},
	countText: {
		fontSize: 12,
		fontWeight: "800",
		color: "#6B7280",
		textTransform: "uppercase",
		letterSpacing: 0.6,
		marginTop: 12,
		marginLeft: 4,
	},

	// Service card
	card: {
		flexDirection: "row",
		alignItems: "center",
		backgroundColor: "#FFFFFF",
		borderRadius: 18,
		borderWidth: 1,
		borderColor: "transparent",
		paddingVertical: 14,
		paddingRight: 10,
		paddingLeft: 18,
		marginTop: 10,
		overflow: "hidden",
		shadowColor: "#312E81",
		shadowOffset: { width: 0, height: 4 },
		shadowOpacity: 0.08,
		shadowRadius: 10,
		elevation: 3,
	},
	cardAccent: {
		position: "absolute",
		left: 0,
		top: 0,
		bottom: 0,
		width: 5,
	},
	logo: {
		width: 50,
		height: 50,
		borderRadius: 14,
		alignItems: "center",
		justifyContent: "center",
		marginRight: 12,
	},
	logoText: {
		color: "#FFFFFF",
		fontSize: 18,
		fontWeight: "900",
	},
	cardBody: {
		flex: 1,
	},
	nameRow: {
		flexDirection: "row",
		alignItems: "center",
	},
	name: {
		flexShrink: 1,
		fontSize: 16,
		fontWeight: "800",
		color: "#111827",
	},
	defaultBadge: {
		flexDirection: "row",
		alignItems: "center",
		backgroundColor: "#FEF3C7",
		borderRadius: 8,
		paddingHorizontal: 6,
		paddingVertical: 2,
		marginLeft: 6,
	},
	defaultBadgeText: {
		marginLeft: 2,
		fontSize: 9,
		fontWeight: "800",
		color: "#B45309",
		letterSpacing: 0.6,
	},
	infoRow: {
		flexDirection: "row",
		alignItems: "center",
		marginTop: 3,
	},
	infoText: {
		flexShrink: 1,
		marginLeft: 4,
		fontSize: 13,
		color: "#6B7280",
	},
	moreButton: {
		width: 36,
		height: 36,
		borderRadius: 18,
		alignItems: "center",
		justifyContent: "center",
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
	sheetHeader: {
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "center",
		marginBottom: 14,
	},
	sheetLogo: {
		width: 30,
		height: 30,
		borderRadius: 9,
		alignItems: "center",
		justifyContent: "center",
		marginRight: 8,
	},
	sheetLogoText: {
		color: "#FFFFFF",
		fontSize: 12,
		fontWeight: "900",
	},
	sheetTitle: {
		flexShrink: 1,
		fontSize: 17,
		fontWeight: "800",
		color: "#1E1B4B",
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
		width: 34,
		height: 34,
		borderRadius: 10,
		alignItems: "center",
		justifyContent: "center",
		marginRight: 12,
	},
	sheetRowText: {
		flex: 1,
		fontSize: 15,
		fontWeight: "700",
		color: "#1F2937",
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
