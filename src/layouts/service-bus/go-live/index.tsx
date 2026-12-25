import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Alert, Animated, Easing, FlatList, Linking, NativeScrollEvent, NativeSyntheticEvent, Platform, StyleSheet, Text, TouchableOpacity, useWindowDimensions, Vibration, View } from "react-native";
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
import { formatDistance } from "../../../app/road-route";
import { PassengerOrder, loadPassengerOrder, passengerKey } from "../../../app/passenger-order";
import { lengthsAlong, metresBetween, positionAlong } from "../../../app/route-position";
import { GoLiveStatus, PassedStop, currentGoLive, startGoLive, stopGoLive, watchGoLive } from "../../../app/go-live-task";
import { stopTime, toDate } from "../journey-stops/stop-time";
import { PersonAvatar } from "../../../components/person-avatar.component";
import { PASSENGER_CARD_GAP, PASSENGER_CARD_HEIGHT, PassengerCard, kindColor } from "../../../components/passenger-card.component";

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
// Further than this from the route, a passenger's place isn't counted as on the way.
const OFF_ROUTE_METRES = 1500;
// A place this far behind the bus still counts as next, for a bus that stopped just past it.
const BEHIND_METRES = 60;
// A passenger ahead is "near" within this many metres of the bus, and "here" within the second.
const NEAR_METRES = 300;
const AT_METRES = 60;
// After the driver swipes the passenger cards, they stop following the bus for this long.
const SWIPE_HOLD_MS = 20000;
// Passengers who have left the bus, or were turned down.
const LEFT = ["REJECTED", "UNSUBSCRIBE"];

const client = axios.create({ baseURL: BASE_URL, timeout: 15000 });

type LatLng = { latitude: number; longitude: number };
type Stop = { place: string; point: LatLng | null; time: string };
type ServerState = { live: boolean; secondsAgo: number | null; stoppings: PassedStop[] };
// One passenger getting on or off on today's run.
type Rider = { key: string; kind: "pickup" | "dropoff"; name: string; mobileNumber: string; place: string; point: LatLng; along: number; pending: boolean };

const ridesOn = (weekdays: string, date: Date) => (weekdays || "").split(",").map((d) => parseInt(d, 10)).includes(date.getDay() + 1);
// About 10 m apart counts as the same place.
const spotKey = (p: LatLng) => `${p.latitude.toFixed(4)},${p.longitude.toFixed(4)}`;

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

	// The road through the stops and the passengers' places along it, as saved by the Pick Up page, or worked out
	// and saved here when the stops or someone's places changed. Straight lines until it comes or when it can't be had.
	const prefix = isReturn ? "returnJourney" : "journey";
	const passengers: any[] = (appStore.bus.passengers || []) as any[];
	const [order, setOrder] = useState<PassengerOrder | null>(null);
	const stopsKey = located.map((p) => `${p.latitude},${p.longitude}`).join("|");
	const placesKey = passengers.map((p) => `${passengerKey(p)}:${p[`${prefix}StartLatitude`]},${p[`${prefix}StartLongitude`]}:${p[`${prefix}EndLatitude`]},${p[`${prefix}EndLongitude`]}`).join("|");
	useEffect(() => {
		setOrder(null);
		let active = true;
		loadPassengerOrder(busId, journeyType, appStore.user.accessToken, located, passengers)
			.then((o) => active && setOrder(o))
			.catch((err) => console.log("Passenger order", err?.message));
		return () => { active = false; };
	}, [stopsKey, placesKey, journeyType]);
	const road = order?.road || null;
	const line = useMemo(() => road || located, [road, stopsKey]);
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

	// How far along the road the bus is: from the phone's position on the route, else the last stop passed.
	const busAlong = (() => {
		if (here && line.length > 1) {
			const at = positionAlong(line, here, lengths);
			if (at.off <= OFF_ROUTE_METRES) return at.along;
		}
		return lastPassedIndex >= 0 ? stopAlong[lastPassedIndex] : null;
	})();

	// Today's passengers on the route, where they get on and off, each place in road order.
	const passengersKey = passengers.map((p) => `${p.mobileNumber}:${p.status}:${p[`${prefix}StartLatitude`]}:${p[`${prefix}EndLatitude`]}`).join("|");
	const riders = useMemo(() => {
		const today = new Date();
		const on = (field: string): Rider[] => passengers
			.filter((p) => !LEFT.includes(p.status) && ridesOn(p[`${prefix}Weekdays`], today))
			.map((p) => {
				const point = pointOf(p[`${field}Latitude`], p[`${field}Longitude`]);
				if (!point) return null;
				const saved = order ? order[field.endsWith("Start") ? "pickup" : "dropoff"].get(passengerKey(p)) : undefined;
				const at = saved || (line.length > 1 ? positionAlong(line, point, lengths) : null);
				if (!at) return null;
				if (at.off > OFF_ROUTE_METRES) return null;
				return { key: passengerKey(p), kind: field.endsWith("Start") ? "pickup" : "dropoff", name: p.name || p.mobileNumber || "Passenger", mobileNumber: p.mobileNumber || "", place: p[field] || "", point, along: at.along, pending: p.status === "PENDING" };
			})
			.filter(Boolean)
			.sort((a: any, b: any) => a.along - b.along) as Rider[];
		return { pickup: on(`${prefix}Start`), dropoff: on(`${prefix}End`) };
	}, [lengths, passengersKey, prefix, order]);

	// Everyone getting on or off today in road order; at the same place, people get off before others get on.
	const events = useMemo(() => [...riders.pickup, ...riders.dropoff]
		.sort((a, b) => a.along - b.along || (a.kind === b.kind ? 0 : a.kind === "dropoff" ? -1 : 1) || a.name.localeCompare(b.name)), [riders]);
	// The same number for everyone at the same place, as on the Pick Up page.
	const numbers = useMemo(() => {
		const m = new Map<string, number>();
		events.forEach((ev) => { const k = spotKey(ev.point); if (!m.has(k)) m.set(k, m.size + 1); });
		return m;
	}, [events]);
	// The first one ahead of the bus; -1 when the bus is past them all.
	const nextEvent = busAlong === null ? (events.length ? 0 : -1) : events.findIndex((ev) => ev.along >= busAlong - BEHIND_METRES);

	// The cards above the panel, side by side. They follow the bus, keeping the next one in view,
	// unless the driver swiped through them in the last little while.
	const { width } = useWindowDimensions();
	const cardWidth = Math.min(340, width - 64);
	const step = cardWidth + PASSENGER_CARD_GAP;
	const list = useRef<FlatList<Rider>>(null);
	const [focus, setFocus] = useState<number | null>(null);
	const touchedAt = useRef(0);
	// How far a passenger ahead is: along the road when the bus is on it, else in a straight line.
	const aheadOf = (ev: Rider): number | null => {
		if (!here) return null;
		const straight = metresBetween(here, ev.point);
		return busAlong !== null && ev.along >= busAlong ? Math.max(straight, ev.along - busAlong) : straight;
	};
	// The first place ahead that the bus is near, with everyone there; it is shown so the driver can't miss it.
	const nearIndex = (() => {
		if (!here || nextEvent < 0) return -1;
		for (let i = nextEvent; i < events.length; i++) {
			if (metresBetween(here, events[i].point) <= NEAR_METRES) return i;
			// Further along the road than the near distance: nobody after it can be near either.
			if (busAlong !== null && events[i].along - busAlong > NEAR_METRES * 3) break;
		}
		return -1;
	})();
	const nearSpot = nearIndex >= 0 ? spotKey(events[nearIndex].point) : "";
	const near = nearIndex >= 0 ? events.filter((ev, i) => i >= nearIndex && spotKey(ev.point) === nearSpot) : [];
	const nearDistance = near.length ? metresBetween(here as LatLng, near[0].point) : null;
	const nearKey = near.map((ev) => `${ev.kind}_${ev.key}`).join("|");
	const nearSet = new Set(near.map((ev) => events.indexOf(ev)));

	// When the bus comes near someone new: their card is brought into view, and while live the phone buzzes once.
	const told = useRef(new Set<string>());
	useEffect(() => {
		if (!nearKey || told.current.has(nearKey)) return;
		told.current.add(nearKey);
		touchedAt.current = 0;
		setFocus(null);
		list.current?.scrollToOffset({ offset: nearIndex * step, animated: true });
		if (liveHere) Vibration.vibrate(Platform.OS === "android" ? [0, 400, 200, 400] : 400);
	}, [nearKey]);
	useEffect(() => {
		const target = nearIndex >= 0 ? nearIndex : nextEvent;
		if (target < 0 || Date.now() - touchedAt.current < SWIPE_HOLD_MS) return;
		setFocus(null);
		list.current?.scrollToOffset({ offset: target * step, animated: true });
	}, [nextEvent, nearIndex, events.length, step]);

	// The banner's dot pulses while someone is near.
	const pulse = useRef(new Animated.Value(0)).current;
	useEffect(() => {
		if (!nearKey) return;
		const loop = Animated.loop(Animated.sequence([
			Animated.timing(pulse, { toValue: 1, duration: 700, easing: Easing.out(Easing.quad), useNativeDriver: true }),
			Animated.timing(pulse, { toValue: 0, duration: 700, easing: Easing.in(Easing.quad), useNativeDriver: true }),
		]));
		loop.start();
		return () => loop.stop();
	}, [nearKey]);
	const showEvent = (i: number) => {
		const ev = events[i];
		if (!ev) return;
		touchedAt.current = Date.now();
		setFocus(i);
		setFollow(false);
		map.current?.animateCamera({ center: ev.point, zoom: 16 }, { duration: 500 });
	};
	// Swiping to a card shows that passenger's place.
	const onSwiped = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
		const i = Math.max(0, Math.min(events.length - 1, Math.round(e.nativeEvent.contentOffset.x / step)));
		if (Date.now() - touchedAt.current < SWIPE_HOLD_MS && i !== focus) showEvent(i);
	};
	// The passenger on the map: the card chosen, else the one near, else the next one.
	const shownIndex = focus ?? (nearIndex >= 0 ? nearIndex : nextEvent >= 0 ? nextEvent : null);
	const shown = shownIndex !== null ? events[shownIndex] || null : null;

	// The card covers the bottom of the map; the map keeps its controls and the blue dot above it.
	const [cardHeight, setCardHeight] = useState(260);

	// Stop pins are drawn as pictures; redraw them when passed or next changes.
	const [tracks, setTracks] = useState(true);
	const pinsKey = `${passedCount}_${nextIndex}_${shown ? `${shown.kind}_${shown.key}` : ""}_${nearSpot}`;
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
				mapPadding={{ top: 0, right: 0, bottom: cardHeight + (events.length ? PASSENGER_CARD_HEIGHT + 20 : 0), left: 0 }}>
				{road ? (
					<Polyline coordinates={road} strokeColor="#A5B4FC" strokeWidth={5} lineJoin="round" lineCap="round" />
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
				{shown ? (
					<Marker key={`rider_${shown.kind}_${shown.key}_${spotKey(shown.point)}`} coordinate={shown.point} anchor={{ x: 0.5, y: 1 }} zIndex={8}
						tracksViewChanges={tracks} title={`${shown.kind === "pickup" ? "Pick up" : "Drop off"}: ${shown.name}`} description={shown.place || undefined}>
						<View style={styles.personPinWrap}>
							<View style={[styles.personPin, { borderColor: kindColor(shown.kind) }, nearSpot === spotKey(shown.point) && styles.personPinNear]}>
								<PersonAvatar name={shown.name} mobileNumber={shown.mobileNumber} size={nearSpot === spotKey(shown.point) ? 44 : 30} />
							</View>
							<View style={[styles.personPinTag, { backgroundColor: kindColor(shown.kind) }]}>
								<MaterialIcons name={shown.kind === "pickup" ? "login" : "logout"} size={10} color="#FFFFFF" />
							</View>
						</View>
					</Marker>
				) : null}
			</MapView>

			{/* Someone to pick up or drop off close by: big, so the driver doesn't miss them */}
			{near.length ? (
				<TouchableOpacity style={[styles.nearBanner, { backgroundColor: kindColor(near[0].kind) }]} activeOpacity={0.9}
					onPress={() => showEvent(nearIndex)} accessibilityRole="button" accessibilityLiveRegion="assertive"
					accessibilityLabel={`${near[0].kind === "pickup" ? "Pick up" : "Drop off"} ${near.map((ev) => ev.name).join(", ")}, ${nearDistance !== null && nearDistance <= AT_METRES ? "here now" : `${formatDistance(Math.round(nearDistance || 0))} away`}`}>
					<Animated.View style={[styles.nearDot, { opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 0.3] }), transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.5] }) }] }]} />
					<View style={styles.flex}>
						<Text style={styles.nearLabel}>
							{near.every((ev) => ev.kind === near[0].kind) ? (near[0].kind === "pickup" ? "PICK UP" : "DROP OFF") : "PICK UP & DROP OFF"}
							{" · "}{nearDistance !== null && nearDistance <= AT_METRES ? "HERE NOW" : `${formatDistance(Math.round(nearDistance || 0))}`}
						</Text>
						<Text style={styles.nearName} numberOfLines={1}>{near[0].name}{near.length > 1 ? ` +${near.length - 1} more` : ""}</Text>
						<Text style={styles.nearPlace} numberOfLines={1}>{near[0].place || "Their place on the map"}</Text>
					</View>
					{near[0].mobileNumber ? (
						<TouchableOpacity style={styles.nearCall} onPress={() => Linking.openURL(`tel:${near[0].mobileNumber}`).catch(() => {})} hitSlop={6}
							accessibilityRole="button" accessibilityLabel={`Call ${near[0].name}`}>
							<MaterialIcons name="call" size={22} color={kindColor(near[0].kind)} />
						</TouchableOpacity>
					) : null}
				</TouchableOpacity>
			) : null}

			<View style={[styles.mapButtons, near.length ? { top: 104 } : null]}>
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

			{/* Today's passengers in road order, side by side; swipe through them, tap one to show their place */}
			{events.length ? (
				<FlatList
					ref={list}
					style={[styles.cards, { bottom: cardHeight + 10 }]}
					data={events}
					keyExtractor={(ev, i) => `${ev.kind}_${ev.key}_${i}`}
					renderItem={({ item: ev, index }) => {
						// Only while live: before that, the phone may be anywhere.
						const passed = liveHere && busAlong !== null && (nextEvent < 0 || index < nextEvent);
						return (
							<PassengerCard
								name={ev.name} mobileNumber={ev.mobileNumber} place={ev.place} kind={ev.kind} onMap
								number={numbers.get(spotKey(ev.point))} pending={ev.pending} showKind passed={passed}
								note={nearSet.has(index) ? (nearDistance !== null && nearDistance <= AT_METRES ? "Here now" : `Near · ${formatDistance(Math.round(aheadOf(ev) ?? 0))}`)
									: !passed && busAlong !== null ? `${formatDistance(Math.max(0, Math.round(ev.along - busAlong)))} ahead` : undefined}
								alert={nearSet.has(index)} active={index === shownIndex} width={cardWidth} onPress={() => showEvent(index)}
							/>
						);
					}}
					horizontal
					showsHorizontalScrollIndicator={false}
					snapToInterval={step}
					decelerationRate="fast"
					contentContainerStyle={{ paddingHorizontal: (width - cardWidth) / 2, gap: PASSENGER_CARD_GAP }}
					getItemLayout={(_, i) => ({ length: step, offset: step * i, index: i })}
					onScrollBeginDrag={() => { touchedAt.current = Date.now(); }}
					onMomentumScrollEnd={onSwiped}
				/>
			) : null}

			<View style={[styles.card, { paddingBottom: 16 + insets.bottom }]} onLayout={(e) => setCardHeight(Math.round(e.nativeEvent.layout.height))}>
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

	cards: { position: "absolute", left: 0, right: 0, height: PASSENGER_CARD_HEIGHT },
	personPinWrap: { alignItems: "center", paddingTop: 4, paddingRight: 6 },
	personPin: { borderRadius: 18, borderWidth: 3, backgroundColor: "#FFFFFF", ...shadow },
	personPinNear: { borderRadius: 25, borderWidth: 4 },
	nearBanner: { position: "absolute", top: 12, left: 12, right: 12, minHeight: 80, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 18, ...shadow },
	nearDot: { width: 14, height: 14, borderRadius: 7, backgroundColor: "#FFFFFF" },
	nearLabel: { fontSize: 12, fontWeight: "900", color: "#FFFFFF", letterSpacing: 0.6 },
	nearName: { fontSize: 20, fontWeight: "900", color: "#FFFFFF", marginTop: 1 },
	nearPlace: { fontSize: 13, color: "#FFFFFFDD", marginTop: 1 },
	nearCall: { width: 46, height: 46, borderRadius: 23, backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center" },
	personPinTag: { position: "absolute", top: 0, right: 0, minWidth: 18, height: 18, paddingHorizontal: 3, borderRadius: 9, borderWidth: 1.5, borderColor: "#FFFFFF", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 1 },

	awake: { flexDirection: "row", alignItems: "center", gap: 8, alignSelf: "flex-start", paddingVertical: 2 },
	awakeText: { fontSize: 14, color: "#374151" },

	button: { height: 56, borderRadius: 16, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, marginTop: 4 },
	buttonBusy: { opacity: 0.7 },
	buttonText: { fontSize: 18, fontWeight: "800", color: "#FFFFFF" },
});
