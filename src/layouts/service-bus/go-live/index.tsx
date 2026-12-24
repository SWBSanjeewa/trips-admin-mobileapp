import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Alert, Linking, Platform, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useFocusEffect, useRoute } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import MapView, { Marker, Polyline, PROVIDER_GOOGLE } from "react-native-maps";
import * as Location from "expo-location";
import { activateKeepAwakeAsync, deactivateKeepAwake } from "expo-keep-awake";
import { observer } from "mobx-react";
import { useStore } from "mobx-store-provider";
import axios from "axios";
import { format } from "date-fns";

import AppStore from "../../../store/AppStore";
import { BASE_URL } from "../../../config";
import { dashPattern } from "../../../app/map-dash";
import { RoadRoute, fetchRoadRoute, formatDistance } from "../../../app/road-route";
import { lengthsAlong, positionAlong } from "../../../app/route-position";
import { GoLiveStatus, PassedStop, currentGoLive, startGoLive, stopGoLive, watchGoLive } from "../../../app/go-live-task";
import { stopTime, toDate } from "../journey-stops/stop-time";

const PRIMARY = "#4F46E5";
const GREEN = "#16A34A";
const RED = "#DC2626";
const FALLBACK = { latitude: 7.8731, longitude: 80.7718, latitudeDelta: 3, longitudeDelta: 3 };
const EDGE = { top: 60, right: 50, bottom: 60, left: 50 };
const KEEP_AWAKE_TAG = "go-live";
// Another phone counts as sending this journey when its last position is this fresh.
const OTHER_PHONE_SECONDS = 120;
// After this long without a send while live, the page warns.
const QUIET_SECONDS = 60;

const client = axios.create({ baseURL: BASE_URL, timeout: 15000 });

type LatLng = { latitude: number; longitude: number };
type Stop = { place: string; point: LatLng | null; time: string };
type ServerState = { live: boolean; secondsAgo: number | null; stoppings: PassedStop[] };

const pointOf = (latitude: any, longitude: any): LatLng | null => {
	const lat = Number(latitude), lng = Number(longitude);
	return Number.isFinite(lat) && Number.isFinite(lng) && !(lat === 0 && lng === 0) ? { latitude: lat, longitude: lng } : null;
};

// "14:05:09" -> "2:05 PM".
const passedAt = (time: string): string => {
	const [h, m] = (time || "").split(":").map((p) => parseInt(p, 10));
	if (isNaN(h) || isNaN(m)) return "";
	const d = new Date();
	d.setHours(h, m, 0, 0);
	return format(d, "h:mm a");
};

const ago = (seconds: number): string =>
	seconds < 5 ? "just now" : seconds < 60 ? `${seconds} s ago` : seconds < 3600 ? `${Math.floor(seconds / 60)} min ago` : "over an hour ago";

const openSettings = () => Linking.openSettings().catch(() => {});

/** Go Live: the driver's phone sends the bus's position for one journey today, also with the screen off, until Stop. */
const GoLive = (): React.ReactElement => {
	const appStore = useStore(AppStore);
	const insets = useSafeAreaInsets();
	const params: any = useRoute().params || {};
	const busId: string = params.id;
	const journeyType: "Journey" | "ReturnJourney" = params.journeyType === "ReturnJourney" ? "ReturnJourney" : "Journey";
	const isReturn = journeyType === "ReturnJourney";
	const color = isReturn ? "#0E7490" : "#047857";
	const tint = isReturn ? "#CFFAFE" : "#D1FAE5";
	const busTitle = appStore.bus.title || "Bus";
	const map = useRef<MapView>(null);
	const mounted = useRef(true);
	useEffect(() => () => { mounted.current = false; }, []);

	const journey: any = isReturn ? appStore.bus.returnJourney : appStore.bus.journey;
	const stops: Stop[] = ((journey?.stoppings || []) as any[]).map((s) => ({ place: String(s.place || ""), point: pointOf(s.latitude, s.longitude), time: stopTime(s) }));
	const located = stops.map((s) => s.point).filter(Boolean) as LatLng[];
	const first = stops[0], last = stops.length > 1 ? stops[stops.length - 1] : undefined;

	// What this phone is sending, from the Go Live task.
	const [status, setStatus] = useState<GoLiveStatus | null>(null);
	useEffect(() => watchGoLive(setStatus), []);
	const session = status?.session || null;
	const liveHere = !!session && session.busId === busId && session.journeyType === journeyType;
	const liveElsewhere = !!session && !liveHere;

	// What the server knows about today's journey: stops passed, and whether another phone is sending.
	const [server, setServer] = useState<ServerState | null>(null);
	const [checking, setChecking] = useState(true);
	const [busy, setBusy] = useState(false);
	const loadServer = useCallback(async () => {
		try {
			await currentGoLive();
			const date = format(new Date(), "yyyy-MM-dd");
			const response = await client.get(`/routes/live/${busId}/${journeyType}/${date}`, {
				headers: { Accept: "application/json", token: appStore.user.accessToken },
			});
			const d = response.data || {};
			if (mounted.current) setServer({ live: !!d.live, secondsAgo: typeof d.secondsAgo === "number" ? d.secondsAgo : null, stoppings: Array.isArray(d.stoppings) ? d.stoppings : [] });
		} catch (err: any) {
			console.log("Could not load the live state", err?.message);
		} finally {
			if (mounted.current) setChecking(false);
		}
	}, [busId, journeyType]);
	useFocusEffect(useCallback(() => { loadServer(); }, [loadServer]));

	// Ticks every second while live, for "sent 5 s ago".
	const [now, setNow] = useState(Date.now());
	useEffect(() => {
		if (!liveHere) return;
		const timer = setInterval(() => setNow(Date.now()), 1000);
		return () => clearInterval(timer);
	}, [liveHere]);

	// Keeps the screen on while live, when chosen.
	const [keepAwake, setKeepAwake] = useState(true);
	useEffect(() => {
		if (!liveHere || !keepAwake) return;
		activateKeepAwakeAsync(KEEP_AWAKE_TAG).catch(() => {});
		return () => { deactivateKeepAwake(KEEP_AWAKE_TAG).catch(() => {}); };
	}, [liveHere, keepAwake]);

	// The road through the stops, as on Journey Stops; straight lines until it comes or when it can't be had.
	const [road, setRoad] = useState<RoadRoute | null>(null);
	const stopsKey = located.map((p) => `${p.latitude},${p.longitude}`).join("|");
	useEffect(() => {
		setRoad(null);
		if (located.length < 2) return;
		let active = true;
		fetchRoadRoute(located).then((r) => active && setRoad(r)).catch((err) => console.log("Road route", err?.message));
		return () => { active = false; };
	}, [stopsKey]);
	const line = road?.coordinates?.length ? road.coordinates : located;
	const lengths = useMemo(() => lengthsAlong(line), [line]);
	const stopAlong = useMemo(() => stops.map((s) => (s.point ? positionAlong(line, s.point, lengths).along : null)), [lengths, stopsKey]);

	// Where the phone is: its own blue dot on the map, or the task's latest position.
	const [me, setMe] = useState<LatLng | null>(null);
	const fix = liveHere ? status?.lastFix || null : null;
	const here = me || (fix ? { latitude: fix.latitude, longitude: fix.longitude } : null);
	const [follow, setFollow] = useState(true);
	useEffect(() => {
		if (here && follow && liveHere) map.current?.animateCamera({ center: here }, { duration: 500 });
	}, [here?.latitude, here?.longitude, follow, liveHere]);

	// Stops passed today, last passed and the next one.
	const passed: PassedStop[] = liveHere && status?.passed?.length ? status.passed : server?.stoppings || [];
	const passedTime = (place: string) => passed.find((p) => p.place === place)?.time;
	const lastPassedIndex = stops.reduce((at, s, i) => (passedTime(s.place) ? i : at), -1);
	const nextIndex = stops.findIndex((s, i) => i > lastPassedIndex && !passedTime(s.place));
	const nextStop = nextIndex >= 0 ? stops[nextIndex] : null;
	const passedCount = stops.filter((s) => passedTime(s.place)).length;
	// Road distance to the next stop, when the phone is on the route ahead of it.
	const toNext = (() => {
		if (!here || nextIndex < 0 || stopAlong[nextIndex] === null || line.length < 2) return null;
		const at = positionAlong(line, here, lengths);
		if (at.off > 1500) return null;
		const left = (stopAlong[nextIndex] as number) - at.along;
		return left >= 0 ? left : null;
	})();

	// Stop pins are drawn as pictures; redraw them when passed or next changes.
	const [tracks, setTracks] = useState(true);
	const pinsKey = `${passedCount}_${nextIndex}`;
	useEffect(() => {
		setTracks(true);
		const timer = setTimeout(() => setTracks(false), 1500);
		return () => clearTimeout(timer);
	}, [pinsKey]);

	const fit = (animated = true) => {
		const all = here ? [...located, here] : located;
		if (all.length > 1) map.current?.fitToCoordinates(all, { edgePadding: EDGE, animated });
		else if (all.length === 1) map.current?.animateCamera({ center: all[0], zoom: 15 }, { duration: animated ? 500 : 0 });
	};

	const goLive = async () => {
		if (busy) return;
		setBusy(true);
		try {
			if (!(await Location.hasServicesEnabledAsync())) {
				Alert.alert("Location is off", "Turn on Location (GPS) on the phone, then try again.");
				return;
			}
			const foreground = await Location.requestForegroundPermissionsAsync();
			if (!foreground.granted) {
				Alert.alert("Location not allowed", "Allow Routes Admin to use your location to go live.", [
					{ text: "Not now", style: "cancel" },
					{ text: "Open Settings", onPress: openSettings },
				]);
				return;
			}
			const background = await Location.requestBackgroundPermissionsAsync().catch(() => null);
			if (!background?.granted) {
				const allow = Platform.OS === "ios" ? "Always" : "Allow all the time";
				const goOn = await new Promise<boolean>((resolve) => Alert.alert(
					"Keep sending with the screen off?",
					`To keep sending while the phone is locked or another app is open, set Location for Routes Admin to "${allow}" in Settings.`,
					[
						{ text: "Open Settings", onPress: () => { openSettings(); resolve(false); } },
						{ text: "Go live anyway", onPress: () => resolve(true) },
					],
					{ cancelable: false },
				));
				if (!goOn) return;
			}
			if (liveElsewhere) await stopGoLive();
			await startGoLive({ busId, journeyType, token: appStore.user.accessToken, title: busTitle });
			setFollow(true);
			loadServer();
		} catch (err: any) {
			Alert.alert("Could not go live", err?.message || "Try again.");
		} finally {
			if (mounted.current) setBusy(false);
		}
	};

	const onGoLivePressed = () => {
		if (liveElsewhere && session) {
			Alert.alert("Live on another journey", `This phone is sending ${session.title} · ${session.journeyType === "ReturnJourney" ? "Return Journey" : "Journey"}. Stop that and go live here?`, [
				{ text: "Cancel", style: "cancel" },
				{ text: "Go live here", onPress: goLive },
			]);
			return;
		}
		goLive();
	};

	const onStopPressed = () => {
		Alert.alert("Stop going live?", "Passengers will no longer see where the bus is.", [
			{ text: "Keep live", style: "cancel" },
			{
				text: "Stop", style: "destructive", onPress: async () => {
					setBusy(true);
					await stopGoLive();
					if (mounted.current) { setBusy(false); setMe(null); loadServer(); }
				},
			},
		]);
	};

	const sentSeconds = status?.lastSentAt ? Math.max(0, Math.round((now - status.lastSentAt) / 1000)) : null;
	const liveSeconds = session ? Math.round((now - session.startedAt) / 1000) : 0;
	const quiet = liveHere && (sentSeconds === null ? liveSeconds > QUIET_SECONDS : sentSeconds > QUIET_SECONDS);
	const speed = fix?.speed !== null && fix?.speed !== undefined ? Math.round(fix.speed * 3.6) : null;
	const otherPhone = !liveHere && !!server?.live && server.secondsAgo !== null && server.secondsAgo <= OTHER_PHONE_SECONDS;

	const sendLine = (): { icon: any; text: string; tone: string } => {
		if (!liveHere || !status) return { icon: "schedule", text: "", tone: "#6B7280" };
		if (status.error) return { icon: "cloud-off", text: `${status.error}${status.waiting ? ` · ${status.waiting} waiting` : ""}`, tone: RED };
		if (sentSeconds === null) return { icon: "gps-not-fixed", text: "Finding your location…", tone: "#6B7280" };
		return { icon: "cloud-done", text: `Sent ${ago(sentSeconds)}`, tone: quiet ? "#B45309" : GREEN };
	};
	const send = sendLine();

	return (
		<View style={styles.screen}>
			<MapView
				ref={map}
				provider={PROVIDER_GOOGLE}
				style={StyleSheet.absoluteFill}
				initialRegion={located[0] ? { ...located[0], latitudeDelta: 0.08, longitudeDelta: 0.08 } : FALLBACK}
				onMapReady={() => fit(false)}
				showsUserLocation
				showsMyLocationButton={false}
				onUserLocationChange={(e) => {
					const c = e.nativeEvent.coordinate;
					if (c && mounted.current) setMe({ latitude: c.latitude, longitude: c.longitude });
				}}
				onPanDrag={() => setFollow(false)}
				mapPadding={{ top: 0, right: 0, bottom: 260, left: 0 }}>
				{road ? (
					<Polyline coordinates={road.coordinates} strokeColor="#A5B4FC" strokeWidth={5} lineJoin="round" lineCap="round" />
				) : located.length > 1 ? (
					<Polyline coordinates={located} strokeColor="#A5B4FC" strokeWidth={3} lineDashPattern={dashPattern(located)} lineJoin="round" lineCap="round" />
				) : null}
				{liveHere && status && status.driven.length > 1 ? (
					<Polyline coordinates={status.driven} strokeColor={color} strokeWidth={5} lineJoin="round" lineCap="round" zIndex={2} />
				) : null}
				{stops.map((s, i) => {
					if (!s.point) return null;
					const done = !!passedTime(s.place);
					const next = i === nextIndex;
					return (
						<Marker key={`stop_${i}_${done ? "d" : next ? "n" : "o"}`} coordinate={s.point} anchor={{ x: 0.5, y: 0.5 }}
							zIndex={next ? 5 : 3} tracksViewChanges={tracks} title={s.place}
							description={done ? `Passed at ${passedAt(passedTime(s.place) || "")}` : s.time ? `Due ${format(toDate(s.time), "h:mm a")}` : undefined}>
							<View style={[styles.pin, done ? { backgroundColor: GREEN } : next ? { backgroundColor: color, width: 30, height: 30, borderRadius: 15 } : styles.pinTodo]}>
								{done ? <MaterialIcons name="check" size={14} color="#FFFFFF" /> : (
									<Text style={[styles.pinText, !next && { color: "#4B5563" }]}>{i + 1}</Text>
								)}
							</View>
						</Marker>
					);
				})}
			</MapView>

			<View style={styles.mapButtons}>
				<TouchableOpacity style={styles.round} onPress={() => { setFollow(false); fit(); }} activeOpacity={0.85}
					accessibilityRole="button" accessibilityLabel="Show the whole journey">
					<MaterialIcons name="zoom-out-map" size={20} color={PRIMARY} />
				</TouchableOpacity>
				{here ? (
					<TouchableOpacity style={[styles.round, follow && liveHere && styles.roundOn]} activeOpacity={0.85}
						onPress={() => { setFollow(true); map.current?.animateCamera({ center: here, zoom: 16 }, { duration: 500 }); }}
						accessibilityRole="button" accessibilityLabel="Follow my location">
						<MaterialIcons name="my-location" size={20} color={follow && liveHere ? "#FFFFFF" : PRIMARY} />
					</TouchableOpacity>
				) : null}
			</View>

			<View style={[styles.card, { paddingBottom: 16 + insets.bottom }]}>
				<View style={styles.cardHeader}>
					<View style={[styles.cardIcon, { backgroundColor: tint }]}>
						<MaterialIcons name={isReturn ? "west" : "east"} size={22} color={color} />
					</View>
					<View style={styles.flex}>
						<Text style={styles.cardLabel}>{isReturn ? "RETURN JOURNEY" : "JOURNEY"} · {format(new Date(), "EEE d MMM")}</Text>
						<Text style={styles.cardTitle} numberOfLines={1}>{first ? `${first.place}${last ? ` → ${last.place}` : ""}` : "No stops"}</Text>
					</View>
					<View style={[styles.pill, liveHere && styles.pillOn]}>
						<View style={[styles.dot, liveHere && styles.dotOn]} />
						<Text style={[styles.pillText, liveHere && styles.pillTextOn]}>{liveHere ? "LIVE" : "Off"}</Text>
					</View>
				</View>

				{checking ? (
					<View style={styles.row}><ActivityIndicator size="small" color={PRIMARY} /><Text style={styles.rowText}>Checking…</Text></View>
				) : (
					<>
						{liveHere ? (
							<View style={styles.row}>
								<MaterialIcons name={send.icon} size={18} color={send.tone} />
								<Text style={[styles.rowText, { color: send.tone }]} numberOfLines={1}>{send.text}</Text>
								{speed !== null ? <Text style={styles.speed}>{speed} km/h</Text> : null}
							</View>
						) : liveElsewhere && session ? (
							<View style={styles.note}>
								<MaterialIcons name="info-outline" size={16} color="#B45309" />
								<Text style={styles.noteText}>This phone is live on {session.title} · {session.journeyType === "ReturnJourney" ? "Return Journey" : "Journey"}.</Text>
							</View>
						) : otherPhone ? (
							<View style={styles.note}>
								<MaterialIcons name="info-outline" size={16} color="#B45309" />
								<Text style={styles.noteText}>Another phone sent this journey's location {ago(server?.secondsAgo || 0)}.</Text>
							</View>
						) : (
							<Text style={styles.help}>Your location is sent every few seconds, also with the screen off, until you tap Stop. Passengers see it on the map.</Text>
						)}

						{stops.length ? (
							<>
								<View style={styles.row}>
									<MaterialIcons name="check-circle" size={18} color={lastPassedIndex >= 0 ? GREEN : "#9CA3AF"} />
									<Text style={styles.rowText} numberOfLines={1}>
										{lastPassedIndex >= 0 ? (
											<>Passed <Text style={styles.strong}>{stops[lastPassedIndex].place}</Text>{passedAt(passedTime(stops[lastPassedIndex].place) || "") ? ` at ${passedAt(passedTime(stops[lastPassedIndex].place) || "")}` : ""}</>
										) : "No stops passed yet"}
									</Text>
									<Text style={styles.count}>{passedCount}/{stops.length}</Text>
								</View>
								<View style={styles.row}>
									<MaterialIcons name={nextStop ? "arrow-circle-right" : "flag"} size={18} color={color} />
									<Text style={styles.rowText} numberOfLines={1}>
										{nextStop ? (
											<>Next <Text style={styles.strong}>{nextStop.place}</Text>
												{toNext !== null ? ` · ${formatDistance(toNext)}` : ""}
												{nextStop.time ? ` · due ${format(toDate(nextStop.time), "h:mm a")}` : ""}</>
										) : "Reached the last stop"}
									</Text>
								</View>
							</>
						) : null}

						{liveHere ? (
							<TouchableOpacity style={styles.awake} onPress={() => setKeepAwake((v) => !v)} activeOpacity={0.8}
								accessibilityRole="switch" accessibilityState={{ checked: keepAwake }}>
								<MaterialIcons name={keepAwake ? "check-box" : "check-box-outline-blank"} size={20} color={PRIMARY} />
								<Text style={styles.awakeText}>Keep the screen on</Text>
							</TouchableOpacity>
						) : null}

						<TouchableOpacity
							style={[styles.button, { backgroundColor: liveHere ? RED : GREEN }, busy && styles.buttonBusy]}
							onPress={liveHere ? onStopPressed : onGoLivePressed}
							disabled={busy || !stops.length}
							activeOpacity={0.85}
							accessibilityRole="button">
							{busy ? <ActivityIndicator color="#FFFFFF" /> : (
								<>
									<MaterialIcons name={liveHere ? "stop-circle" : "play-circle-filled"} size={24} color="#FFFFFF" />
									<Text style={styles.buttonText}>{liveHere ? "Stop" : "Go Live"}</Text>
								</>
							)}
						</TouchableOpacity>
					</>
				)}
			</View>
		</View>
	);
};

export default observer(GoLive);

const shadow = { shadowColor: "#1E1B4B", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.12, shadowRadius: 6, elevation: 3 };

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: "#F5F7FF" },
	flex: { flex: 1 },

	pin: { width: 24, height: 24, borderRadius: 12, borderWidth: 2.5, borderColor: "#FFFFFF", alignItems: "center", justifyContent: "center", ...shadow },
	pinTodo: { backgroundColor: "#FFFFFF", borderColor: "#A5B4FC" },
	pinText: { fontSize: 11, fontWeight: "900", color: "#FFFFFF" },

	mapButtons: { position: "absolute", top: 12, right: 12, gap: 10 },
	round: { width: 40, height: 40, borderRadius: 20, backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center", ...shadow },
	roundOn: { backgroundColor: PRIMARY },

	card: { position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: 16, paddingTop: 16, borderTopLeftRadius: 22, borderTopRightRadius: 22, backgroundColor: "#FFFFFF", gap: 10, ...shadow },
	cardHeader: { flexDirection: "row", alignItems: "center", gap: 12 },
	cardIcon: { width: 42, height: 42, borderRadius: 12, alignItems: "center", justifyContent: "center" },
	cardLabel: { fontSize: 11, fontWeight: "800", color: "#6B7280", letterSpacing: 0.5 },
	cardTitle: { fontSize: 16, fontWeight: "800", color: "#1E1B4B", marginTop: 2 },
	pill: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 10, height: 28, borderRadius: 14, backgroundColor: "#F3F4F6" },
	pillOn: { backgroundColor: "#DCFCE7" },
	dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: "#9CA3AF" },
	dotOn: { backgroundColor: GREEN },
	pillText: { fontSize: 12, fontWeight: "800", color: "#6B7280" },
	pillTextOn: { color: "#166534" },

	row: { flexDirection: "row", alignItems: "center", gap: 8 },
	rowText: { flex: 1, fontSize: 14, color: "#374151" },
	strong: { fontWeight: "800", color: "#1E1B4B" },
	count: { fontSize: 12, fontWeight: "800", color: PRIMARY, backgroundColor: "#EEF2FF", borderRadius: 10, paddingHorizontal: 8, paddingVertical: 1, overflow: "hidden" },
	speed: { fontSize: 13, fontWeight: "800", color: "#1E1B4B" },
	help: { fontSize: 13, color: "#6B7280", lineHeight: 18 },
	note: { flexDirection: "row", gap: 8, padding: 10, borderRadius: 12, backgroundColor: "#FEF3C7" },
	noteText: { flex: 1, fontSize: 13, color: "#92400E" },

	awake: { flexDirection: "row", alignItems: "center", gap: 8, alignSelf: "flex-start", paddingVertical: 2 },
	awakeText: { fontSize: 14, color: "#374151" },

	button: { height: 56, borderRadius: 16, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, marginTop: 4 },
	buttonBusy: { opacity: 0.7 },
	buttonText: { fontSize: 18, fontWeight: "800", color: "#FFFFFF" },
});
