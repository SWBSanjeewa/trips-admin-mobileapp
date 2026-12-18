import React, { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useFocusEffect, useRoute } from "@react-navigation/native";
import { observer } from "mobx-react";
import { useStore } from "mobx-store-provider";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import MapView, { Marker, Polyline, PROVIDER_GOOGLE } from "react-native-maps";
import axios from "axios";
import { differenceInMinutes, format, parse } from "date-fns";

import AppStore from "../../../../store/AppStore";

const PRIMARY = "#4F46E5";
const REFRESH_EVERY_MS = 10000;
// A position counts as live when it was sent within this many minutes (as on the Schedule page).
const LIVE_WITHIN_MINUTES = 2;
// Centre of Sri Lanka, for a journey with no stops and no position yet.
const FALLBACK = { latitude: 7.8731, longitude: 80.7718 };

const client = axios.create({ baseURL: "https://routes.lk:7007", timeout: 15000 });

type Position = { latitude: number; longitude: number; time: string };

// Straight-line distance in km between two points.
const distanceKm = (a: { latitude: number; longitude: number }, b: { latitude: number; longitude: number }): number => {
	const rad = (deg: number) => (deg * Math.PI) / 180;
	const dLat = rad(b.latitude - a.latitude);
	const dLon = rad(b.longitude - a.longitude);
	const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLon / 2) ** 2;
	return 6371 * 2 * Math.asin(Math.sqrt(h));
};

const formatDistance = (km: number): string => (km < 1 ? `${Math.round(km * 1000)} m` : `${km.toFixed(1)} km`);

/** Where a journey's bus is now, from the latest position the live page sent to the server today. */
const BusLiveLocation = ({ navigation }: any): React.ReactElement => {

	const appStore = useStore(AppStore);
	const route = useRoute<any>();
	const map = useRef<MapView>(null);
	const mounted = useRef(true);

	const busId: string = route.params?.id;
	const isReturn = route.params?.journeyType === "ReturnJourney";
	const journeyType = isReturn ? "ReturnJourney" : "Journey";
	const journey: any = isReturn ? appStore.bus.returnJourney : appStore.bus.journey;
	const color = isReturn ? "#0E7490" : "#047857";
	const tint = isReturn ? "#CFFAFE" : "#D1FAE5";

	const stops = journey.stoppings
		.map((s: any) => ({ place: s.place, latitude: Number(s.latitude), longitude: Number(s.longitude) }))
		.filter((s: any) => !isNaN(s.latitude) && !isNaN(s.longitude) && (s.latitude !== 0 || s.longitude !== 0));
	const first = journey.stoppings[0];
	const last = journey.stoppings.length > 1 ? journey.stoppings[journey.stoppings.length - 1] : undefined;

	const [position, setPosition] = useState<Position | null>(null);
	const [loading, setLoading] = useState(true);
	const [failed, setFailed] = useState(false);
	const [checkedAt, setCheckedAt] = useState<Date | null>(null);
	const [follow, setFollow] = useState(true);

	useEffect(() => () => { mounted.current = false; }, []);

	const load = useCallback(async () => {
		const date = format(new Date(), "yyyy-MM-dd");
		try {
			const response = await client.get(`/routes/${busId}/${journeyType}/${date}`, {
				headers: { Accept: "application/json", token: appStore.user.accessToken },
			});
			const data = response.data;
			const latitude = Number(data?.latitude);
			const longitude = Number(data?.longitude);
			// The server sends nothing when no position was sent today.
			const found = data && !isNaN(latitude) && !isNaN(longitude) && (latitude !== 0 || longitude !== 0);
			if (!mounted.current) return;
			setPosition(found ? { latitude, longitude, time: String(data.time || "") } : null);
			setFailed(false);
			setCheckedAt(new Date());
		} catch (err) {
			console.log("Could not load live location", err);
			if (mounted.current) setFailed(true);
		} finally {
			if (mounted.current) setLoading(false);
		}
	}, [busId, journeyType]);

	// Checks every 10 seconds while the page is on screen.
	useFocusEffect(useCallback(() => {
		load();
		const timer = setInterval(load, REFRESH_EVERY_MS);
		return () => clearInterval(timer);
	}, [load]));

	// Keeps the bus in view while following.
	useEffect(() => {
		if (position && follow) {
			map.current?.animateCamera({ center: { latitude: position.latitude, longitude: position.longitude } }, { duration: 600 });
		}
	}, [position?.latitude, position?.longitude, follow]);

	const sent = position?.time ? parse(position.time, "hh:mm a", new Date()) : null;
	const age = sent && !isNaN(sent.getTime()) ? differenceInMinutes(new Date(), sent) : null;
	const live = age !== null && age <= LIVE_WITHIN_MINUTES && age >= -1;

	const nearest = position && stops.length
		? stops.reduce((best: any, s: any) => {
			const km = distanceKm(position, s);
			return !best || km < best.km ? { place: s.place, km } : best;
		}, null)
		: null;

	const start = position || stops[0] || FALLBACK;

	const onFollowPress = () => {
		setFollow(true);
		if (position) map.current?.animateCamera({ center: { latitude: position.latitude, longitude: position.longitude }, zoom: 15 }, { duration: 600 });
	};

	return (
		<View style={styles.screen}>
			<MapView
				ref={map}
				provider={PROVIDER_GOOGLE}
				style={StyleSheet.absoluteFill}
				initialRegion={{ ...start, latitudeDelta: position || stops.length ? 0.03 : 3, longitudeDelta: position || stops.length ? 0.03 : 3 }}
				onPanDrag={() => setFollow(false)}>
				{/* Route: straight lines between the stops, in journey order. */}
				{stops.length > 1 ? (
					<Polyline
						coordinates={stops.map((s: any) => ({ latitude: s.latitude, longitude: s.longitude }))}
						strokeColor={color}
						strokeWidth={4}
						lineJoin="round"
						lineCap="round"
					/>
				) : null}
				{stops.map((s: any, index: number) => (
					<Marker
						key={`stop_${index}`}
						coordinate={{ latitude: s.latitude, longitude: s.longitude }}
						title={s.place}
						anchor={{ x: 0.5, y: 0.5 }}
						image={require("../../../../assets/images/routeslk/bus_stop.png")}
					/>
				))}
				{position ? (
					<Marker
						coordinate={{ latitude: position.latitude, longitude: position.longitude }}
						title={live ? "Live now" : "Last known location"}
						description={sent ? `Sent at ${format(sent, "h:mm a")}` : undefined}
						anchor={{ x: 0.5, y: 0.5 }}
						image={require("../../../../assets/images/routeslk/live_location.png")}
					/>
				) : null}
			</MapView>

			{position && !follow ? (
				<TouchableOpacity style={styles.followButton} onPress={onFollowPress} activeOpacity={0.85}
					accessibilityRole="button" accessibilityLabel="Follow the bus">
					<MaterialIcons name="my-location" size={22} color={PRIMARY} />
				</TouchableOpacity>
			) : null}

			<View style={styles.card}>
				<View style={styles.cardHeader}>
					<View style={[styles.cardIcon, { backgroundColor: tint }]}>
						<MaterialIcons name={isReturn ? "west" : "east"} size={22} color={color} />
					</View>
					<View style={styles.cardTitleBox}>
						<Text style={styles.cardLabel}>{isReturn ? "RETURN JOURNEY" : "JOURNEY"}</Text>
						<Text style={styles.cardTitle} numberOfLines={1}>
							{first ? `${first.place}${last ? ` → ${last.place}` : ""}` : "No stops"}
						</Text>
					</View>
					{loading ? null : (
						<View style={[styles.livePill, live ? styles.livePillOn : null]}>
							<View style={[styles.liveDot, live ? styles.liveDotOn : null]} />
							<Text style={[styles.liveText, live ? styles.liveTextOn : null]}>{live ? "LIVE" : "Not live"}</Text>
						</View>
					)}
				</View>

				{loading ? (
					<View style={styles.row}>
						<ActivityIndicator size="small" color={PRIMARY} />
						<Text style={styles.rowText}>Finding the bus…</Text>
					</View>
				) : position ? (
					<>
						<View style={styles.row}>
							<MaterialIcons name="schedule" size={18} color="#6B7280" />
							<Text style={styles.rowText}>
								{sent && !isNaN(sent.getTime()) ? `${live ? "Updated" : "Last seen"} at ${format(sent, "h:mm a")}` : "Time not known"}
							</Text>
						</View>
						{nearest ? (
							<View style={styles.row}>
								<MaterialIcons name="place" size={18} color="#6B7280" />
								<Text style={styles.rowText} numberOfLines={1}>
									{nearest.km < 0.1 ? `At ${nearest.place}` : `${formatDistance(nearest.km)} from ${nearest.place}`}
								</Text>
							</View>
						) : null}
					</>
				) : (
					<View style={styles.row}>
						<MaterialIcons name="location-off" size={18} color="#6B7280" />
						<Text style={styles.rowText}>No location sent today yet.</Text>
					</View>
				)}

				{failed ? (
					<TouchableOpacity style={styles.errorRow} onPress={load} activeOpacity={0.8} accessibilityRole="button">
						<MaterialIcons name="cloud-off" size={16} color="#DC2626" />
						<Text style={styles.errorText}>Couldn't reach the server. Tap to try again.</Text>
					</TouchableOpacity>
				) : checkedAt ? (
					<Text style={styles.footnote}>Checked {format(checkedAt, "h:mm:ss a")} · refreshes every 10 seconds</Text>
				) : null}
			</View>
		</View>
	);
};

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: "#F5F7FF" },

	followButton: {
		position: "absolute", right: 16, bottom: 210, width: 48, height: 48, borderRadius: 24,
		backgroundColor: "#fff", alignItems: "center", justifyContent: "center",
		shadowColor: "#312E81", shadowOpacity: 0.15, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 4,
	},

	card: {
		position: "absolute", left: 16, right: 16, bottom: 24, backgroundColor: "#fff", borderRadius: 18, padding: 16,
		shadowColor: "#312E81", shadowOpacity: 0.12, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 5,
	},
	cardHeader: { flexDirection: "row", alignItems: "center", marginBottom: 6 },
	cardIcon: { width: 44, height: 44, borderRadius: 14, alignItems: "center", justifyContent: "center", marginRight: 12 },
	cardTitleBox: { flex: 1 },
	cardLabel: { fontSize: 11, fontWeight: "700", color: "#6B7280", letterSpacing: 0.8 },
	cardTitle: { fontSize: 16, fontWeight: "800", color: "#1E1B4B", marginTop: 2 },

	livePill: { flexDirection: "row", alignItems: "center", gap: 6, marginLeft: 10, backgroundColor: "#F3F4F6", paddingVertical: 5, paddingHorizontal: 10, borderRadius: 999 },
	livePillOn: { backgroundColor: "#FEE2E2" },
	liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: "#9CA3AF" },
	liveDotOn: { backgroundColor: "#DC2626" },
	liveText: { fontSize: 12, fontWeight: "700", color: "#6B7280" },
	liveTextOn: { color: "#DC2626", fontWeight: "800", letterSpacing: 0.6 },

	row: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 10 },
	rowText: { flex: 1, fontSize: 14, fontWeight: "600", color: "#374151" },
	errorRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 12 },
	errorText: { flex: 1, fontSize: 13, fontWeight: "600", color: "#DC2626" },
	footnote: { marginTop: 12, fontSize: 12, color: "#9CA3AF" },
});

export default observer(BusLiveLocation);
