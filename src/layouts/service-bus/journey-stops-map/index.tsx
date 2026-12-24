import React, { useEffect, useRef, useState } from "react";
import { Linking, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import MapView, { Marker, Polyline, PROVIDER_GOOGLE } from "react-native-maps";
import { Image } from "expo-image";
import { observer } from "mobx-react";
import { useStore } from "mobx-store-provider";
import { format } from "date-fns";

import AppStore from "../../../store/AppStore";
import { stopTime, toDate } from "../journey-stops/stop-time";
import { RoadRoute, fetchRoadRoute, formatDistance, formatDriveTime } from "../../../app/road-route";
import { BASE_URL } from "../../../config";
import { dashPattern } from "../../../app/map-dash";

const PRIMARY = "#4F46E5";
const START = "#047857";
const END = "#DC2626";
const PICK_UP = "#0E7490";
const DROP_OFF = "#B45309";
// Centre of Sri Lanka, for a journey with no stops yet.
const FALLBACK = { latitude: 7.8731, longitude: 80.7718, latitudeDelta: 3, longitudeDelta: 3 };
const EDGE = { top: 60, right: 50, bottom: 60, left: 50 };
const LEFT = ["REJECTED", "UNSUBSCRIBE"];

type JourneyType = "Journey" | "ReturnJourney";
type LatLng = { latitude: number; longitude: number };
type Rider = { name: string; mobileNumber: string; from: string; to: string; fromPoint: LatLng | null; toPoint: LatLng | null };

const pointOf = (latitude: any, longitude: any): LatLng | null => {
	const lat = Number(latitude), lng = Number(longitude);
	return Number.isFinite(lat) && Number.isFinite(lng) && !(lat === 0 && lng === 0) ? { latitude: lat, longitude: lng } : null;
};
const clockText = (stop: any) => (stopTime(stop) ? format(toDate(stopTime(stop)), "h:mm a") : "");
const ridesOn = (weekdays: string, date: Date) => (weekdays || "").split(",").map((d) => parseInt(d, 10)).includes(date.getDay() + 1);

/**
 * A bus journey's stops on a Google map, along the road, with today's passengers getting on and off.
 * source "routeBus" shows a route bus's journey instead: its stops carry a duration rather than a time, and it has no passengers.
 */
const JourneyStopsMap = ({ journeyType, source = "bus" }: { journeyType: JourneyType; source?: "bus" | "routeBus" }): React.ReactElement => {
	const appStore = useStore(AppStore);
	const insets = useSafeAreaInsets();
	const map = useRef<MapView>(null);
	const isRoute = source === "routeBus";
	const owner: any = isRoute ? appStore.routeBus : appStore.bus;
	const isReturn = journeyType === "ReturnJourney";
	const journey: any = isReturn ? owner.returnJourney : owner.journey;
	const timeText = (stop: any): string => (isRoute ? String(stop?.duration || "").trim() : clockText(stop));
	const color = isReturn ? PICK_UP : START;

	const stops: any[] = (journey?.stoppings || []).slice();
	const points = stops.map((s) => pointOf(s.latitude, s.longitude));
	const placed = points.filter(Boolean) as LatLng[];

	// Passengers still on the bus who ride this journey today, where they get on and off.
	const [showRiders, setShowRiders] = useState(true);
	const today = new Date();
	const prefix = isReturn ? "returnJourney" : "journey";
	const riders: Rider[] = (isRoute ? [] : appStore.bus.passengers || [])
		.filter((p: any) => !LEFT.includes(p.status) && ridesOn(p[`${prefix}Weekdays`], today))
		.map((p: any) => ({
			name: p.name || p.mobileNumber || "Passenger",
			mobileNumber: p.mobileNumber || "",
			from: p[`${prefix}Start`] || "",
			to: p[`${prefix}End`] || "",
			fromPoint: pointOf(p[`${prefix}StartLatitude`], p[`${prefix}StartLongitude`]),
			toPoint: pointOf(p[`${prefix}EndLatitude`], p[`${prefix}EndLongitude`]),
		}));
	const [rider, setRider] = useState<Rider | null>(null);
	const [selected, setSelected] = useState(-1);
	// Drawn pins are kept as pictures after they have been drawn once, so redraw them when they change.
	const [tracks, setTracks] = useState(true);
	useEffect(() => {
		setTracks(true);
		const timer = setTimeout(() => setTracks(false), 800);
		return () => clearTimeout(timer);
	}, [selected, showRiders, stops.length]);

	// Along the roads, from Google; straight dashed lines until it comes or when it can't be had.
	const [road, setRoad] = useState<RoadRoute | null>(null);
	const [roadFailed, setRoadFailed] = useState(false);
	const routeKey = placed.map((p) => `${p.latitude},${p.longitude}`).join("|");
	const loadRoad = () => {
		if (placed.length < 2) return;
		setRoadFailed(false);
		fetchRoadRoute(placed).then(setRoad).catch((err) => {
			console.log("Road route", err?.response?.data?.error?.message || err?.message);
			setRoadFailed(true);
		});
	};
	useEffect(() => { setRoad(null); loadRoad(); }, [routeKey]);

	const fit = (animated = true) => {
		const all = [...placed, ...(showRiders ? riders.flatMap((r) => [r.fromPoint, r.toPoint]).filter(Boolean) as LatLng[] : [])];
		if (all.length > 1) map.current?.fitToCoordinates(all, { edgePadding: EDGE, animated });
		else if (all.length === 1) map.current?.animateCamera({ center: all[0], zoom: 15 }, { duration: animated ? 500 : 0 });
	};

	const onStopPress = (index: number) => {
		setSelected(index);
		setRider(null);
		const point = points[index];
		if (point) map.current?.animateCamera({ center: point, zoom: 16 }, { duration: 500 });
	};

	const first = stops[0];
	const last = stops.length > 1 ? stops[stops.length - 1] : undefined;
	// Route stops have durations, not clock times.
	const times = isRoute ? [] : [timeText(first), timeText(last)].filter(Boolean);

	if (!stops.length) {
		return (
			<View style={styles.center}>
				<View style={styles.centerIcon}><MaterialIcons name="route" size={30} color={PRIMARY} /></View>
				<Text style={styles.centerTitle}>No stops yet</Text>
				<Text style={styles.centerText}>Add the {isReturn ? "return journey's" : "journey's"} stops in {isRoute ? "Edit Route" : "Edit Bus"} to see them here.</Text>
			</View>
		);
	}

	return (
		<View style={styles.screen}>
			{/* The journey at a glance */}
			<View style={styles.header}>
				<View style={[styles.headerIcon, { backgroundColor: isReturn ? "#CFFAFE" : "#D1FAE5" }]}>
					<MaterialIcons name={isReturn ? "west" : "east"} size={22} color={color} />
				</View>
				<View style={{ flex: 1 }}>
					<Text style={styles.headerLabel}>{isReturn ? "RETURN JOURNEY" : "JOURNEY"}</Text>
					<Text style={styles.headerTitle} numberOfLines={1}>{first?.place || "Start"}{last ? ` → ${last.place}` : ""}</Text>
					<Text style={styles.headerText} numberOfLines={1}>
						{[`${stops.length} ${stops.length === 1 ? "stop" : "stops"}`, times.join(" – "),
							road ? `${formatDistance(road.distanceMeters)} · about ${formatDriveTime(road.durationSeconds)}` : ""].filter(Boolean).join(" · ")}
					</Text>
				</View>
			</View>

			<View style={styles.mapBox}>
				<MapView
					ref={map}
					provider={PROVIDER_GOOGLE}
					style={StyleSheet.absoluteFill}
					initialRegion={placed.length ? { ...placed[0], latitudeDelta: 0.1, longitudeDelta: 0.1 } : FALLBACK}
					onMapReady={() => fit(false)}
					onPress={(e) => { if (e.nativeEvent.action !== "marker-press") setRider(null); }}>
					{road ? (
						<Polyline coordinates={road.coordinates} strokeColor={color} strokeWidth={5} lineJoin="round" lineCap="round" />
					) : placed.length > 1 ? (
						<Polyline coordinates={placed} strokeColor={color} strokeWidth={3} lineDashPattern={dashPattern(placed)} lineJoin="round" lineCap="round" />
					) : null}

					{stops.map((stop, index) => {
						const point = points[index];
						if (!point) return null;
						const isFirst = index === 0, isLast = index === stops.length - 1;
						const pinColor = isFirst ? START : isLast ? END : color;
						const active = index === selected;
						return (
							<Marker key={`stop_${index}_${active ? "on" : "off"}`} coordinate={point} anchor={{ x: 0.5, y: 0.5 }}
								title={`${index + 1}. ${stop.place || "Stop"}`} description={timeText(stop) || undefined}
								zIndex={active ? 10 : 2} tracksViewChanges={tracks} onPress={() => { setSelected(index); setRider(null); }}>
								<View style={[styles.pin, { borderColor: pinColor }, active && { backgroundColor: pinColor, transform: [{ scale: 1.15 }] }]}>
									{isFirst || isLast
										? <MaterialIcons name={isFirst ? "flag" : "sports-score"} size={14} color={active ? "#FFFFFF" : pinColor} />
										: <Text style={[styles.pinText, { color: active ? "#FFFFFF" : pinColor }]}>{index + 1}</Text>}
								</View>
							</Marker>
						);
					})}

					{showRiders ? riders.flatMap((r, i) => [
						r.fromPoint ? (
							<Marker key={`on_${i}`} coordinate={r.fromPoint} anchor={{ x: 0.5, y: 0.5 }} zIndex={3} tracksViewChanges={tracks}
								onPress={() => { setRider(r); setSelected(-1); }}>
								<View style={[styles.riderPin, { backgroundColor: PICK_UP }]}><MaterialIcons name="person" size={14} color="#FFFFFF" /></View>
							</Marker>
						) : null,
						r.toPoint ? (
							<Marker key={`off_${i}`} coordinate={r.toPoint} anchor={{ x: 0.5, y: 0.5 }} zIndex={3} tracksViewChanges={tracks}
								onPress={() => { setRider(r); setSelected(-1); }}>
								<View style={[styles.riderPin, { backgroundColor: DROP_OFF }]}><MaterialIcons name="person-outline" size={14} color="#FFFFFF" /></View>
							</Marker>
						) : null,
					]) : null}
				</MapView>

				{/* Map tools */}
				<View style={styles.tools}>
					{riders.length ? (
						<TouchableOpacity style={[styles.chip, showRiders && styles.chipOn]} onPress={() => { setShowRiders(!showRiders); setRider(null); }} activeOpacity={0.85}
							accessibilityRole="switch" accessibilityState={{ checked: showRiders }} accessibilityLabel="Show today's passengers">
							<MaterialIcons name="groups" size={16} color={showRiders ? "#FFFFFF" : "#374151"} />
							<Text style={[styles.chipText, showRiders && { color: "#FFFFFF" }]}>{riders.length} today</Text>
						</TouchableOpacity>
					) : null}
					<TouchableOpacity style={styles.round} onPress={() => { setSelected(-1); setRider(null); fit(); }} activeOpacity={0.85}
						accessibilityRole="button" accessibilityLabel="Show the whole journey">
						<MaterialIcons name="zoom-out-map" size={20} color={PRIMARY} />
					</TouchableOpacity>
				</View>

				{showRiders && riders.length ? (
					<View style={styles.legend}>
						<View style={[styles.legendDot, { backgroundColor: PICK_UP }]} /><Text style={styles.legendText}>Gets on</Text>
						<View style={[styles.legendDot, { backgroundColor: DROP_OFF, marginLeft: 10 }]} /><Text style={styles.legendText}>Gets off</Text>
					</View>
				) : null}

				{roadFailed ? (
					<TouchableOpacity style={styles.roadNote} onPress={loadRoad} accessibilityRole="button">
						<MaterialIcons name="refresh" size={16} color="#B45309" />
						<Text style={styles.roadNoteText}>Couldn't get the road route. Tap to try again.</Text>
					</TouchableOpacity>
				) : null}

				{/* A passenger, when their pin is tapped */}
				{rider ? (
					<View style={styles.riderCard}>
						<Image source={`${BASE_URL}/users/${rider.mobileNumber}/profile-photo.jpg`} style={styles.avatar} contentFit="cover"
							placeholder={require("../../../assets/images/routeslk/male_user.png")} />
						<View style={{ flex: 1 }}>
							<Text style={styles.riderName} numberOfLines={1}>{rider.name}</Text>
							<View style={styles.riderRow}>
								<View style={[styles.legendDot, { backgroundColor: PICK_UP }]} />
								<Text style={styles.riderPlace} numberOfLines={1}>{rider.from || "Pick-up not set"}</Text>
							</View>
							<View style={styles.riderRow}>
								<View style={[styles.legendDot, { backgroundColor: DROP_OFF }]} />
								<Text style={styles.riderPlace} numberOfLines={1}>{rider.to || "Drop-off not set"}</Text>
							</View>
						</View>
						{rider.mobileNumber ? (
							<TouchableOpacity style={styles.call} onPress={() => Linking.openURL(`tel:${rider.mobileNumber}`)}
								accessibilityRole="button" accessibilityLabel={`Call ${rider.name}`}>
								<MaterialIcons name="call" size={20} color="#FFFFFF" />
							</TouchableOpacity>
						) : null}
						<TouchableOpacity hitSlop={10} onPress={() => setRider(null)} accessibilityRole="button" accessibilityLabel="Close">
							<MaterialIcons name="close" size={20} color="#9CA3AF" />
						</TouchableOpacity>
					</View>
				) : null}
			</View>

			{/* The stops, in order; tap one to go to it */}
			<ScrollView style={styles.list} contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: 16 + insets.bottom }}>
				<Text style={styles.listTitle}>STOPS</Text>
				<View style={styles.card}>
					{stops.map((stop, index) => {
						const isFirst = index === 0, isLast = index === stops.length - 1;
						const dotColor = isFirst ? START : isLast ? END : color;
						const active = index === selected;
						const time = timeText(stop);
						const drive = road && index > 0 && points[index] && points[index - 1] ? road.legs[placed.indexOf(points[index] as LatLng) - 1] : undefined;
						return (
							<TouchableOpacity key={index} style={[styles.stop, active && styles.stopActive]} activeOpacity={0.7} disabled={!points[index]}
								onPress={() => onStopPress(index)} accessibilityRole="button"
								accessibilityLabel={`${index + 1}. ${stop.place || "Stop"}${time ? `, ${time}` : ""}`}>
								<Text style={[styles.time, !time && styles.timeEmpty]}>{time || "—"}</Text>
								<View style={styles.rail}>
									<View style={[styles.railLine, { backgroundColor: isFirst ? "transparent" : "#E5E7EB" }]} />
									<View style={[styles.dot, { borderColor: dotColor }, (isFirst || isLast) && { backgroundColor: dotColor }]}>
										{isFirst || isLast ? null : <Text style={[styles.dotText, { color: dotColor }]}>{index + 1}</Text>}
									</View>
									<View style={[styles.railLine, { backgroundColor: isLast ? "transparent" : "#E5E7EB" }]} />
								</View>
								<View style={styles.stopBody}>
									<Text style={styles.stopName} numberOfLines={1}>{stop.place || "Unnamed stop"}</Text>
									<Text style={styles.stopMeta} numberOfLines={1}>
										{[isFirst ? "Start" : isLast ? "End" : "", drive && drive.durationSeconds ? `${formatDriveTime(drive.durationSeconds)} from the last stop` : "", points[index] ? "" : "Not on the map"].filter(Boolean).join(" · ") || " "}
									</Text>
								</View>
								{points[index] ? <MaterialIcons name="my-location" size={18} color={active ? PRIMARY : "#D1D5DB"} /> : null}
							</TouchableOpacity>
						);
					})}
				</View>
			</ScrollView>
		</View>
	);
};

export default observer(JourneyStopsMap);

const shadow = { shadowColor: "#1E1B4B", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.12, shadowRadius: 6, elevation: 3 };

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: "#F5F7FF" },
	center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 32, backgroundColor: "#F5F7FF" },
	centerIcon: { width: 60, height: 60, borderRadius: 30, backgroundColor: "#EEF2FF", alignItems: "center", justifyContent: "center" },
	centerTitle: { marginTop: 12, fontSize: 17, fontWeight: "800", color: "#1E1B4B" },
	centerText: { marginTop: 4, fontSize: 14, color: "#6B7280", textAlign: "center" },

	header: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 12, backgroundColor: "#FFFFFF", borderBottomWidth: 1, borderBottomColor: "#EEF0F5" },
	headerIcon: { width: 44, height: 44, borderRadius: 14, alignItems: "center", justifyContent: "center" },
	headerLabel: { fontSize: 11, fontWeight: "800", color: "#6B7280", letterSpacing: 0.6 },
	headerTitle: { marginTop: 1, fontSize: 16, fontWeight: "800", color: "#1E1B4B" },
	headerText: { marginTop: 1, fontSize: 12, color: "#6B7280" },

	mapBox: { flex: 3 },
	pin: { minWidth: 28, height: 28, paddingHorizontal: 4, borderRadius: 14, borderWidth: 2.5, backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center" },
	pinText: { fontSize: 12, fontWeight: "800" },
	riderPin: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: "#FFFFFF", alignItems: "center", justifyContent: "center" },
	tools: { position: "absolute", top: 12, right: 12, alignItems: "flex-end", gap: 8 },
	chip: { flexDirection: "row", alignItems: "center", gap: 6, height: 34, paddingHorizontal: 12, borderRadius: 17, backgroundColor: "#FFFFFF", ...shadow },
	chipOn: { backgroundColor: PRIMARY },
	chipText: { fontSize: 13, fontWeight: "700", color: "#374151" },
	round: { width: 40, height: 40, borderRadius: 20, backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center", ...shadow },
	legend: { position: "absolute", top: 12, left: 12, flexDirection: "row", alignItems: "center", paddingHorizontal: 10, paddingVertical: 6, borderRadius: 12, backgroundColor: "rgba(255,255,255,0.95)" },
	legendDot: { width: 10, height: 10, borderRadius: 5 },
	legendText: { marginLeft: 4, fontSize: 12, fontWeight: "600", color: "#374151" },
	roadNote: { position: "absolute", left: 12, right: 64, bottom: 12, flexDirection: "row", alignItems: "center", gap: 6, padding: 10, borderRadius: 12, backgroundColor: "#FFFBEB" },
	roadNoteText: { flex: 1, fontSize: 12, color: "#92400E" },
	riderCard: { position: "absolute", left: 12, right: 12, bottom: 12, flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: 16, backgroundColor: "#FFFFFF", ...shadow },
	avatar: { width: 46, height: 46, borderRadius: 23, backgroundColor: "#E5E7EB" },
	riderName: { fontSize: 15, fontWeight: "800", color: "#1E1B4B" },
	riderRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 3 },
	riderPlace: { flex: 1, fontSize: 12, color: "#4B5563" },
	call: { width: 40, height: 40, borderRadius: 20, backgroundColor: START, alignItems: "center", justifyContent: "center" },

	list: { flex: 2, borderTopWidth: 1, borderTopColor: "#E5E7EB" },
	listTitle: { marginBottom: 8, marginLeft: 4, fontSize: 12, fontWeight: "800", color: "#6B7280", letterSpacing: 0.6 },
	card: { backgroundColor: "#FFFFFF", borderRadius: 16, paddingHorizontal: 8, borderWidth: 1, borderColor: "#EEF0F5" },
	stop: { flexDirection: "row", alignItems: "center", minHeight: 58, paddingRight: 8, borderRadius: 12 },
	stopActive: { backgroundColor: "#EEF2FF" },
	time: { width: 64, paddingLeft: 6, fontSize: 12, fontWeight: "700", color: "#4B5563" },
	timeEmpty: { color: "#D1D5DB" },
	rail: { width: 28, alignSelf: "stretch", alignItems: "center" },
	railLine: { flex: 1, width: 2 },
	dot: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center" },
	dotText: { fontSize: 10, fontWeight: "800" },
	stopBody: { flex: 1, marginLeft: 10, paddingVertical: 8 },
	stopName: { fontSize: 15, fontWeight: "700", color: "#1E1B4B" },
	stopMeta: { marginTop: 1, fontSize: 12, color: "#6B7280" },
});
