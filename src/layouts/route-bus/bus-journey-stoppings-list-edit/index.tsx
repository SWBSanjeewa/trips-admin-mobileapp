import React, { useState } from "react";
import { StyleSheet, View, ScrollView, Text as RNText, TouchableOpacity, ActivityIndicator, Alert } from "react-native";
import { useRoute } from "@react-navigation/native";
import { observer } from "mobx-react";
import { useStore } from "mobx-store-provider";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import axios, { AxiosRequestConfig, RawAxiosRequestHeaders } from "axios";
import AppStore from "../../../store/AppStore";
import { BASE_URL } from "../../../config";

const PRIMARY = "#4F46E5";
const client = axios.create({ baseURL: BASE_URL });

// Durations are stored as "1 Hours 20 Mins" (time from the first stop).
const parseDuration = (value?: string): number => {
	const v = value || "";
	const h = v.match(/(\d+)\s*h/i);
	const m = v.match(/(\d+)\s*m/i);
	return (h ? Number(h[1]) : 0) * 60 + (m ? Number(m[1]) : 0);
};
const formatOffset = (mins: number): string => {
	if (mins <= 0) return "0m";
	const h = Math.floor(mins / 60);
	const m = mins % 60;
	return h > 0 ? `${h}h${m > 0 ? ` ${m}m` : ""}` : `${m}m`;
};

const RouteBusJourneyStoppingsEdit = ({ navigation }): React.ReactElement => {

	const route = useRoute<any>();
	const appStore = useStore(AppStore);
	const routeBus = appStore.routeBus;
	const journeyType = route.params?.journeyType === "RouteBusReturnJourney" ? "RouteBusReturnJourney" : "RouteBusJourney";
	const isReturn = journeyType === "RouteBusReturnJourney";
	const journey = isReturn ? routeBus.returnJourney : routeBus.journey;
	const stops: any[] = journey?.stoppings?.slice() || [];

	const routeStops: any[] = routeBus.stoppingPlaces?.slice() || [];
	const copySource = isReturn ? [...routeStops].reverse() : routeStops;

	const [copying, setCopying] = useState(false);
	const [copyProgress, setCopyProgress] = useState(0);

	const color = isReturn ? "#0E7490" : "#047857";
	const tint = isReturn ? "#CFFAFE" : "#D1FAE5";

	const onStopPress = (stop: any, index: number) =>
		navigation.navigate("RouteBusStoppingEditEditScreen", {
			id: "routebus-stopping-edit-edit",
			journeyType,
			returnRoute: "RouteBusJourney",
			oldLatitude: stop.latitude,
			oldLongitude: stop.longitude,
			place: stop.place,
			latitude: stop.latitude,
			longitude: stop.longitude,
			duration: stop.duration,
			index,
		});

	const onAddPress = () => navigation.navigate("RouteBusStoppingAddEditScreen", { journeyType });

	// Saves each route stop to the server in order, so the journey matches the route's stop list.
	const copyFromRoute = async () => {
		const config: AxiosRequestConfig = {
			headers: { Accept: "application/json", token: appStore.user.accessToken } as RawAxiosRequestHeaders,
		};
		const path = `/routebuses/${routeBus.objectId}/${isReturn ? "returnJourney" : "journey"}/stoppings/add`;
		setCopying(true);
		setCopyProgress(0);
		let added = 0;
		try {
			for (const s of copySource) {
				const body = { place: s.place, latitude: s.latitude, longitude: s.longitude, duration: "0 Hours 0 Mins" };
				const response = await client.put(path, body, config);
				if (response.data?.success === "false") throw new Error(response.data?.message || "Refused");
				journey.addStopping(s.place, Number(s.latitude), Number(s.longitude), "0 Hours 0 Mins");
				added++;
				setCopyProgress(added);
			}
		} catch (err: any) {
			console.log(err);
			Alert.alert(
				"Copy stopped",
				`${added} of ${copySource.length} stops were saved. ${err?.response?.data?.message || "Please check your connection and try again."}`);
		} finally {
			setCopying(false);
		}
	};

	const onCopyPress = () =>
		Alert.alert(
			"Copy the route's stops?",
			`${copySource.length} stops will be added${isReturn ? " in reverse order" : ""}. Set each stop's time afterwards.`,
			[
				{ text: "Cancel", style: "cancel" },
				{ text: "Copy", onPress: copyFromRoute },
			]);

	const totalMins = stops.length > 1 ? parseDuration(stops[stops.length - 1]?.duration) : 0;
	const missingTimes = stops.slice(1).filter(s => parseDuration(s.duration) === 0).length;
	const from = stops[0]?.place;
	const to = stops.length > 1 ? stops[stops.length - 1]?.place : "";

	return (
		<View style={styles.screen}>
			<ScrollView style={styles.screen} contentContainerStyle={styles.content}>

				{/* Header */}
				<View style={styles.banner}>
					<View style={[styles.bannerIcon, { backgroundColor: tint }]}>
						<MaterialIcons name={isReturn ? "arrow-back" : "arrow-forward"} size={20} color={color} />
					</View>
					<View style={{ flex: 1 }}>
						<RNText style={[styles.bannerTag, { color }]}>{isReturn ? "RETURN JOURNEY" : "JOURNEY"}</RNText>
						<RNText style={styles.bannerTitle} numberOfLines={1}>
							{from ? `${from}${to ? "  →  " + to : ""}` : routeBus.title || "No stops yet"}
						</RNText>
					</View>
				</View>
				<View style={styles.stats}>
					<View style={styles.stat}>
						<RNText style={styles.statValue}>{stops.length}</RNText>
						<RNText style={styles.statLabel}>{stops.length === 1 ? "Stop" : "Stops"}</RNText>
					</View>
					<View style={styles.statDivider} />
					<View style={styles.stat}>
						<RNText style={styles.statValue}>{totalMins > 0 ? formatOffset(totalMins) : "—"}</RNText>
						<RNText style={styles.statLabel}>Trip time</RNText>
					</View>
					<View style={styles.statDivider} />
					<View style={styles.stat}>
						<RNText style={[styles.statValue, missingTimes > 0 && { color: "#B45309" }]}>{missingTimes}</RNText>
						<RNText style={styles.statLabel}>Without time</RNText>
					</View>
				</View>

				{/* Copy from route */}
				{stops.length === 0 && copySource.length > 0 && (
					<View style={styles.copyCard}>
						<View style={styles.copyIcon}>
							<MaterialIcons name={isReturn ? "swap-vert" : "content-copy"} size={20} color={PRIMARY} />
						</View>
						<View style={{ flex: 1 }}>
							<RNText style={styles.copyTitle}>Start from the route's stops</RNText>
							<RNText style={styles.copySubtitle} numberOfLines={2}>
								{copySource.length} stops · {copySource[0]?.place} → {copySource[copySource.length - 1]?.place}
								{isReturn ? " (reversed)" : ""}
							</RNText>
						</View>
						<TouchableOpacity
							style={[styles.copyButton, copying && { opacity: 0.7 }]}
							onPress={onCopyPress}
							disabled={copying}
							activeOpacity={0.85}>
							{copying
								? <RNText style={styles.copyButtonText}>{copyProgress}/{copySource.length}</RNText>
								: <RNText style={styles.copyButtonText}>Copy</RNText>}
						</TouchableOpacity>
					</View>
				)}

				{/* Stops */}
				<View style={styles.sectionHeader}>
					<RNText style={styles.sectionTitle}>Stops in travel order</RNText>
					{copying && <ActivityIndicator size="small" color={PRIMARY} style={{ marginLeft: 8 }} />}
				</View>

				{stops.length === 0 ? (
					<View style={styles.emptyState}>
						<View style={styles.emptyIcon}>
							<MaterialIcons name="place" size={40} color={PRIMARY} />
						</View>
						<RNText style={styles.emptyTitle}>No stops yet</RNText>
						<RNText style={styles.emptySubtitle}>
							Add where the bus stops on this trip, and how long after the start it gets there.
						</RNText>
					</View>
				) : (
					<View style={styles.panel}>
						{stops.map((s, i) => {
							const isFirst = i === 0;
							const isLast = i === stops.length - 1;
							const mins = parseDuration(s.duration);
							const noTime = !isFirst && mins === 0;
							return (
								<TouchableOpacity
									key={i + "_" + s.place}
									style={styles.stopRow}
									onPress={() => onStopPress(s, i)}
									activeOpacity={0.7}
									accessibilityRole="button"
									accessibilityLabel={`${s.place}, ${isFirst ? "start" : noTime ? "no time set" : formatOffset(mins) + " from start"}. Tap to edit`}>
									<View style={styles.rail}>
										<View style={[styles.railLine, isFirst && styles.railHidden]} />
										<View style={[styles.dot, (isFirst || isLast) && { backgroundColor: color, borderColor: color, width: 14, height: 14, borderRadius: 7 }]} />
										<View style={[styles.railLine, isLast && styles.railHidden]} />
									</View>
									<View style={styles.stopBody}>
										<RNText style={[styles.stopName, (isFirst || isLast) && styles.stopNameEnd]} numberOfLines={1}>{s.place}</RNText>
										{(isFirst || isLast) && <RNText style={[styles.stopTag, { color }]}>{isFirst ? "START" : "END"}</RNText>}
									</View>
									<View style={[styles.timePill, isFirst && styles.timePillStart, noTime && styles.timePillMissing]}>
										<MaterialIcons
											name={noTime ? "schedule" : "access-time"}
											size={12}
											color={noTime ? "#B45309" : isFirst ? "#6B7280" : PRIMARY} />
										<RNText style={[styles.timeText, isFirst && { color: "#6B7280" }, noTime && { color: "#B45309" }]}>
											{isFirst ? "Start" : noTime ? "Set time" : `+${formatOffset(mins)}`}
										</RNText>
									</View>
									<MaterialIcons name="chevron-right" size={20} color="#D1D5DB" />
								</TouchableOpacity>
							);
						})}
					</View>
				)}

				<TouchableOpacity style={styles.addButton} onPress={onAddPress} disabled={copying} activeOpacity={0.85} accessibilityRole="button">
					<MaterialIcons name="add-location-alt" size={20} color="#FFFFFF" />
					<RNText style={styles.addButtonText}>Add Stop</RNText>
				</TouchableOpacity>
				{stops.length > 0 && (
					<RNText style={styles.hint}>Times are from the first stop. Tap a stop to change it or remove it.</RNText>
				)}
			</ScrollView>
		</View>
	);
};

const shadow = {
	shadowColor: "#312E81",
	shadowOffset: { width: 0, height: 4 },
	shadowOpacity: 0.08,
	shadowRadius: 10,
	elevation: 3,
};

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: "#F5F7FF" },
	content: { padding: 14, paddingBottom: 40 },

	banner: {
		flexDirection: "row", alignItems: "center", backgroundColor: "#FFFFFF",
		borderTopLeftRadius: 18, borderTopRightRadius: 18, padding: 14, ...shadow,
	},
	bannerIcon: { width: 44, height: 44, borderRadius: 14, alignItems: "center", justifyContent: "center", marginRight: 12 },
	bannerTag: { fontSize: 10, fontWeight: "800", letterSpacing: 1 },
	bannerTitle: { fontSize: 16, fontWeight: "800", color: "#1E1B4B", marginTop: 2 },
	stats: {
		flexDirection: "row", backgroundColor: "#FFFFFF", borderBottomLeftRadius: 18, borderBottomRightRadius: 18,
		paddingVertical: 12, borderTopWidth: 1, borderTopColor: "#F3F4F6", ...shadow,
	},
	stat: { flex: 1, alignItems: "center" },
	statValue: { fontSize: 18, fontWeight: "800", color: "#1E1B4B" },
	statLabel: { fontSize: 11, color: "#6B7280", marginTop: 1 },
	statDivider: { width: 1, backgroundColor: "#E5E7EB", marginVertical: 4 },

	copyCard: {
		flexDirection: "row", alignItems: "center", backgroundColor: "#EEF2FF", borderRadius: 16,
		padding: 12, marginTop: 14, borderWidth: 1, borderColor: "#C7D2FE",
	},
	copyIcon: { width: 36, height: 36, borderRadius: 10, backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center", marginRight: 10 },
	copyTitle: { fontSize: 14, fontWeight: "800", color: "#1E1B4B" },
	copySubtitle: { fontSize: 12, color: "#4B5563", marginTop: 1 },
	copyButton: { backgroundColor: PRIMARY, borderRadius: 10, paddingVertical: 8, paddingHorizontal: 14, marginLeft: 8, minWidth: 64, alignItems: "center" },
	copyButtonText: { color: "#FFFFFF", fontWeight: "700", fontSize: 14 },

	sectionHeader: { flexDirection: "row", alignItems: "center", marginTop: 22, marginBottom: 8, marginLeft: 4 },
	sectionTitle: { fontSize: 12, fontWeight: "800", color: "#6B7280", textTransform: "uppercase", letterSpacing: 0.8 },

	panel: { backgroundColor: "#FFFFFF", borderRadius: 18, paddingVertical: 6, paddingHorizontal: 12, ...shadow },
	stopRow: { flexDirection: "row", alignItems: "center", minHeight: 54 },
	rail: { width: 22, alignItems: "center", alignSelf: "stretch" },
	railLine: { flex: 1, width: 2, backgroundColor: "#C7D2FE" },
	railHidden: { backgroundColor: "transparent" },
	dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: "#FFFFFF", borderWidth: 2, borderColor: "#A5B4FC" },
	stopBody: { flex: 1, marginLeft: 10, paddingVertical: 8 },
	stopName: { fontSize: 15, fontWeight: "600", color: "#111827" },
	stopNameEnd: { fontWeight: "800" },
	stopTag: { fontSize: 10, fontWeight: "800", letterSpacing: 0.8, marginTop: 1 },
	timePill: {
		flexDirection: "row", alignItems: "center", backgroundColor: "#EEF2FF",
		borderRadius: 999, paddingVertical: 4, paddingHorizontal: 8, marginLeft: 8,
	},
	timePillStart: { backgroundColor: "#F3F4F6" },
	timePillMissing: { backgroundColor: "#FEF3C7" },
	timeText: { fontSize: 12, fontWeight: "800", color: PRIMARY, marginLeft: 3, fontVariant: ["tabular-nums"] },

	emptyState: { alignItems: "center", paddingVertical: 36, paddingHorizontal: 30 },
	emptyIcon: {
		width: 80, height: 80, borderRadius: 40, backgroundColor: "#EEF2FF",
		alignItems: "center", justifyContent: "center", marginBottom: 16,
	},
	emptyTitle: { fontSize: 18, fontWeight: "800", color: "#1E1B4B" },
	emptySubtitle: { marginTop: 6, fontSize: 14, color: "#6B7280", textAlign: "center" },

	addButton: {
		flexDirection: "row", alignItems: "center", justifyContent: "center",
		backgroundColor: PRIMARY, paddingVertical: 14, borderRadius: 14, marginTop: 16,
	},
	addButtonText: { color: "#FFFFFF", fontSize: 16, fontWeight: "700", marginLeft: 6 },
	hint: { textAlign: "center", color: "#9CA3AF", fontSize: 12, marginTop: 10 },
});

export default observer(RouteBusJourneyStoppingsEdit);
