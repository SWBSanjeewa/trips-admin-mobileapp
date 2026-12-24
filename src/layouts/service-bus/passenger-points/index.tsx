import React, { useEffect, useRef, useState } from "react";
import { FlatList, Linking, NativeScrollEvent, NativeSyntheticEvent, StyleSheet, Text, TouchableOpacity, useWindowDimensions, View } from "react-native";
import { useNavigation, useRoute } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import MapView, { Marker, Polyline, PROVIDER_GOOGLE } from "react-native-maps";
import { observer } from "mobx-react";
import { useStore } from "mobx-store-provider";

import AppStore from "../../../store/AppStore";
import { PersonAvatar } from "../../../components/person-avatar.component";
import { dashPattern } from "../../../app/map-dash";
import { PassengerOrder, loadPassengerOrder, passengerKey } from "../../../app/passenger-order";
import { lengthsAlong, positionAlong } from "../../../app/route-position";

const PRIMARY = "#4F46E5";
const PICK_UP = "#0E7490";
const DROP_OFF = "#B45309";
const START = "#047857";
const END = "#DC2626";
const FALLBACK = { latitude: 7.8731, longitude: 80.7718, latitudeDelta: 3, longitudeDelta: 3 };
const EDGE = { top: 70, right: 50, bottom: 60, left: 50 };
// Further than this from the route, a place is marked off route and listed after the rest.
const OFF_ROUTE_METRES = 1500;
// Passengers who have left the bus, or were turned down.
const LEFT = ["REJECTED", "UNSUBSCRIBE"];
// The row of passenger cards along the bottom of the map.
const CARDS_HEIGHT = 140;
const CARD_GAP = 10;

export type PointKind = "pickup" | "dropoff";
// What the page shows: one kind, or both together.
export type PointShow = PointKind | "all";
type LatLng = { latitude: number; longitude: number };
type Person = { key: string; kind: PointKind; name: string; mobileNumber: string; place: string; point: LatLng | null; pending: boolean;
	// Metres along the route from its start, and whether the place is too far from it; set once the route is known.
	along: number; offRoute: boolean };
// n: the pin's number, in the order the bus comes to it.
type Spot = { key: string; point: LatLng; place: string; people: Person[]; n: number };

const pointOf = (latitude: any, longitude: any): LatLng | null => {
	const lat = Number(latitude), lng = Number(longitude);
	return Number.isFinite(lat) && Number.isFinite(lng) && !(lat === 0 && lng === 0) ? { latitude: lat, longitude: lng } : null;
};
// Passengers at the same place share a pin: about 10 m apart counts as the same place.
const spotKey = (p: LatLng) => `${p.latitude.toFixed(4)},${p.longitude.toFixed(4)}`;

/** Where the bus's passengers get on (or off) on one journey, on a map, with who they are and a way to call them. */
const PassengerPoints = (): React.ReactElement => {
	const appStore = useStore(AppStore);
	const insets = useSafeAreaInsets();
	const navigation = useNavigation<any>();
	const params: any = useRoute().params || {};
	const isReturn = params.journeyType === "ReturnJourney";
	const kind: PointShow = params.kind === "dropoff" ? "dropoff" : params.kind === "all" ? "all" : "pickup";
	const kinds: PointKind[] = kind === "all" ? ["pickup", "dropoff"] : [kind];
	const prefix = isReturn ? "returnJourney" : "journey";
	const colorOf = (k: PointKind) => (k === "pickup" ? PICK_UP : DROP_OFF);
	// A pin's colour: its kind's, or the app's own when people get on and off there.
	const spotColor = (s: Spot) => (s.people.every((p) => p.kind === s.people[0].kind) ? colorOf(s.people[0].kind) : PRIMARY);
	const map = useRef<MapView>(null);

	const [selected, setSelected] = useState("");
	// Drawn pins are kept as pictures after they have been drawn once, so redraw them when they change.
	const [tracks, setTracks] = useState(true);

	// The journey's stops, and the order the bus reaches the passengers along the road. The order is saved on the
	// server and used again while the stops and everyone's places stay the same; otherwise it is worked out again.
	const journey: any = isReturn ? appStore.bus.returnJourney : appStore.bus.journey;
	const stops = ((journey?.stoppings || []) as any[]).map((s) => pointOf(s.latitude, s.longitude)).filter(Boolean) as LatLng[];
	const allPassengers: any[] = (appStore.bus.passengers || []) as any[];
	const [order, setOrder] = useState<PassengerOrder | null>(null);
	const stopsKey = stops.map((p) => `${p.latitude},${p.longitude}`).join("|");
	const placesKey = allPassengers.map((p) => `${passengerKey(p)}:${p[`${prefix}StartLatitude`]},${p[`${prefix}StartLongitude`]}:${p[`${prefix}EndLatitude`]},${p[`${prefix}EndLongitude`]}`).join("|");
	useEffect(() => {
		setOrder(null);
		let active = true;
		loadPassengerOrder(appStore.bus.objectId, isReturn ? "ReturnJourney" : "Journey", appStore.user.accessToken, stops, allPassengers)
			.then((o) => active && setOrder(o))
			.catch((err) => console.log("Passenger order", err?.message));
		return () => { active = false; };
	}, [stopsKey, placesKey, isReturn]);
	const road = order?.road || null;
	const roadFailed = !!order && !order.road && stops.length > 1;
	// Until the order comes, passengers are put in order along the stops.
	const line = stops;
	const lengths = lengthsAlong(line);

	const riding: any[] = (appStore.bus.passengers || []).filter((p: any) => !LEFT.includes(p.status));
	// Each passenger once for each kind shown: where they get on, where they get off, or both.
	const everyone: Person[] = riding.flatMap((p: any) => kinds.map((k) => {
		const field = `${prefix}${k === "pickup" ? "Start" : "End"}`;
		return {
			key: passengerKey(p),
			kind: k,
			name: p.name || p.mobileNumber || "Passenger",
			mobileNumber: p.mobileNumber || "",
			place: p[field] || "",
			point: pointOf(p[`${field}Latitude`], p[`${field}Longitude`]),
			pending: p.status === "PENDING",
			along: 0,
			offRoute: false,
		};
	}));
	everyone.forEach((person) => {
		if (!person.point) return;
		const saved = order?.[person.kind].get(person.key);
		const pos = saved || (line.length > 1 ? positionAlong(line, person.point, lengths) : null);
		if (!pos) return;
		person.along = pos.along;
		person.offRoute = pos.off > OFF_ROUTE_METRES;
	});
	// From the start of the journey to its end; places off the route after them, and no place last.
	const rank = (p: Person) => (!p.point ? 2 : p.offRoute ? 1 : 0);
	// At the same place, people get off before others get on.
	const people = everyone
		.slice().sort((a, b) => rank(a) - rank(b) || a.along - b.along || (a.kind === b.kind ? 0 : a.kind === "dropoff" ? -1 : 1) || a.name.localeCompare(b.name));

	const spots: Spot[] = [];
	people.forEach((person) => {
		if (!person.point) return;
		const key = spotKey(person.point);
		const spot = spots.find((s) => s.key === key);
		if (spot) spot.people.push(person);
		else spots.push({ key, point: person.point, place: person.place, people: [person], n: spots.length + 1 });
	});
	// Each passenger's pin number, for the list.
	const numberOf = (person: Person) => (person.point ? spots.find((sp) => sp.key === spotKey(person.point as LatLng))?.n || 0 : 0);
	const unplaced = people.filter((p) => !p.point).length;
	// The cards along the bottom: one per passenger in road order, side by side.
	const { width } = useWindowDimensions();
	const cardWidth = Math.min(340, width - 64);
	const step = cardWidth + CARD_GAP;
	const list = useRef<FlatList<Person>>(null);
	const [current, setCurrent] = useState(0);

	const fit = (animated = true) => {
		const all = spots.length ? spots.map((s) => s.point) : stops;
		if (all.length > 1) map.current?.fitToCoordinates(all, { edgePadding: EDGE, animated });
		else if (all.length === 1) map.current?.animateCamera({ center: all[0], zoom: 15 }, { duration: animated ? 500 : 0 });
	};

	useEffect(() => {
		setSelected("");
		setCurrent(0);
		list.current?.scrollToOffset({ offset: 0, animated: false });
		const timer = setTimeout(() => fit(), 300);
		return () => clearTimeout(timer);
	}, [kind]);
	useEffect(() => {
		setTracks(true);
		// Long enough for the profile photos on the pins to load.
		const timer = setTimeout(() => setTracks(false), 2500);
		return () => clearTimeout(timer);
	}, [kind, selected]);

	const showOnMap = (person: Person | undefined) => {
		if (!person?.point) return;
		setSelected(spotKey(person.point));
		map.current?.animateCamera({ center: person.point, zoom: 16 }, { duration: 500 });
	};
	// Swiping to a card shows that passenger's place on the map.
	const onSwiped = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
		const i = Math.max(0, Math.min(people.length - 1, Math.round(e.nativeEvent.contentOffset.x / step)));
		if (i === current) return;
		setCurrent(i);
		showOnMap(people[i]);
	};
	// Tapping a pin brings the first card of that place into view.
	const onPinPress = (s: Spot) => {
		setSelected(s.key);
		const i = people.findIndex((p) => p.point && spotKey(p.point) === s.key);
		if (i >= 0) {
			setCurrent(i);
			list.current?.scrollToOffset({ offset: i * step, animated: true });
		}
	};
	const setKind = (next: PointShow) => navigation.setParams({ kind: next });
	const call = (mobileNumber: string) => Linking.openURL(`tel:${mobileNumber}`).catch(() => {});

	// "Pick up" or "Drop off", when both are shown.
	const kindTag = (k: PointKind) => (
		<View style={[styles.kindTag, { backgroundColor: colorOf(k) + "14" }]}>
			<MaterialIcons name={k === "pickup" ? "login" : "logout"} size={12} color={colorOf(k)} />
			<Text style={[styles.kindTagText, { color: colorOf(k) }]}>{k === "pickup" ? "Pick up" : "Drop off"}</Text>
		</View>
	);

	// As on the profile page: the photo they set there, else their initials.
	const avatar = (person: Person, size: number) => <PersonAvatar name={person.name} mobileNumber={person.mobileNumber} size={size} />;

	const renderCard = ({ item: person, index }: { item: Person; index: number }) => {
		const color = colorOf(person.kind);
		const active = !!person.point && spotKey(person.point) === selected;
		const n = numberOf(person);
		return (
			<TouchableOpacity style={[styles.personCard, { width: cardWidth }, active && { borderColor: color }]} activeOpacity={0.85}
				disabled={!person.point} onPress={() => { setCurrent(index); showOnMap(person); }} accessibilityRole="button"
				accessibilityLabel={`${n ? `${n}. ` : ""}${person.name}, ${person.kind === "pickup" ? "pick up" : "drop off"} at ${person.place || "no place set"}`}>
				<View style={styles.cardTop}>
					<View style={[styles.rowNumber, { backgroundColor: person.point ? (person.offRoute ? "#9CA3AF" : color) : "#E5E7EB" }]}>
						<Text style={[styles.rowNumberText, !person.point && { color: "#9CA3AF" }]}>{n || "–"}</Text>
					</View>
					{avatar(person, 44)}
					<View style={{ flex: 1 }}>
						<Text style={styles.personName} numberOfLines={1}>{person.name}</Text>
						<Text style={styles.personMobile} numberOfLines={1}>{person.mobileNumber || "No mobile number"}</Text>
					</View>
					{person.mobileNumber ? (
						<TouchableOpacity style={styles.call} onPress={() => call(person.mobileNumber)} hitSlop={6}
							accessibilityRole="button" accessibilityLabel={`Call ${person.name}`}>
							<MaterialIcons name="call" size={18} color="#FFFFFF" />
						</TouchableOpacity>
					) : null}
				</View>
				<View style={styles.tagRow}>
					{kind === "all" ? kindTag(person.kind) : null}
					{person.pending ? <Text style={styles.pending}>Pending</Text> : null}
					{person.offRoute ? <Text style={styles.offRoute}>Off route</Text> : null}
				</View>
				<View style={styles.placeRow}>
					<View style={[styles.spotDot, { backgroundColor: person.point ? color : "#D1D5DB" }]} />
					<Text style={styles.personPlace} numberOfLines={1}>{person.place || "Place not set"}{person.point ? "" : " · not on the map"}</Text>
				</View>
			</TouchableOpacity>
		);
	};

	const countText = kind === "all"
		? `${people.filter((p) => p.kind === "pickup").length} pick ups · ${people.filter((p) => p.kind === "dropoff").length} drop offs`
		: `${people.length} ${people.length === 1 ? "passenger" : "passengers"}`;
	const orderText = people.length > 1 && stops.length > 1
		? (road ? "in road order" : roadFailed ? "in stop order (road not loaded)" : "ordering along the road…")
		: "";

	return (
		<View style={styles.screen}>
			{/* Pick up, drop off, or both */}
			<View style={styles.filters}>
				<View style={styles.segment}>
					{(["all", "pickup", "dropoff"] as PointShow[]).map((k) => {
						const active = k === kind;
						const c = k === "all" ? PRIMARY : colorOf(k);
						return (
							<TouchableOpacity key={k} style={[styles.segmentItem, active && { backgroundColor: c }]} onPress={() => setKind(k)} activeOpacity={0.85}
								accessibilityRole="radio" accessibilityState={{ selected: active }}>
								{k === "all" ? null : <MaterialIcons name={k === "pickup" ? "login" : "logout"} size={16} color={active ? "#FFFFFF" : c} />}
								<Text style={[styles.segmentText, { color: active ? "#FFFFFF" : c }]}>{k === "all" ? "All" : k === "pickup" ? "Pick Up" : "Drop Off"}</Text>
							</TouchableOpacity>
						);
					})}
				</View>
			</View>

			<View style={styles.mapBox}>
				<MapView
					ref={map}
					provider={PROVIDER_GOOGLE}
					style={StyleSheet.absoluteFill}
					initialRegion={spots[0] ? { ...spots[0].point, latitudeDelta: 0.1, longitudeDelta: 0.1 } : stops[0] ? { ...stops[0], latitudeDelta: 0.1, longitudeDelta: 0.1 } : FALLBACK}
					mapPadding={{ top: 0, right: 0, bottom: people.length ? CARDS_HEIGHT + insets.bottom : 0, left: 0 }}
					onMapReady={() => fit(false)}
					onPress={(e) => { if (e.nativeEvent.action !== "marker-press") setSelected(""); }}>
					{road ? (
						<Polyline coordinates={road} strokeColor="#A5B4FC" strokeWidth={4} lineJoin="round" lineCap="round" />
					) : stops.length > 1 ? (
						<Polyline coordinates={stops} strokeColor="#A5B4FC" strokeWidth={3} lineDashPattern={dashPattern(stops)} lineJoin="round" lineCap="round" />
					) : null}
					{stops.length ? (
						<Marker key="start" coordinate={stops[0]} anchor={{ x: 0.5, y: 0.5 }} zIndex={1} tracksViewChanges={tracks} title="Start">
							<View style={[styles.flag, { borderColor: START }]}><MaterialIcons name="flag" size={12} color={START} /></View>
						</Marker>
					) : null}
					{stops.length > 1 ? (
						<Marker key="end" coordinate={stops[stops.length - 1]} anchor={{ x: 0.5, y: 0.5 }} zIndex={1} tracksViewChanges={tracks} title="End">
							<View style={[styles.flag, { borderColor: END }]}><MaterialIcons name="sports-score" size={12} color={END} /></View>
						</Marker>
					) : null}
					{spots.map((s) => {
						const active = s.key === selected;
						const color = spotColor(s);
						return (
							<Marker key={`${kind}_${s.key}_${active ? "on" : "off"}`} coordinate={s.point} anchor={{ x: 0.5, y: 0.5 }}
								zIndex={active ? 10 : 3} tracksViewChanges={tracks} onPress={() => onPinPress(s)}>
								{/* Numbered in the order the bus comes to them; a group shows how many are there */}
								<View style={[styles.pinWrap, active && styles.pinActive]}>
									{s.people.length > 1 ? (
										<View style={[styles.pin, { backgroundColor: color }]}>
											<Text style={styles.pinCount}>{s.n}</Text>
										</View>
									) : (
										<View style={[styles.avatarPin, { borderColor: color }]}>
											{avatar(s.people[0], 30)}
										</View>
									)}
									<View style={[styles.pinBadge, { backgroundColor: s.people.length > 1 ? "#1E1B4B" : color }]}>
										<Text style={styles.pinBadgeText}>{s.people.length > 1 ? `×${s.people.length}` : s.n}</Text>
									</View>
								</View>
							</Marker>
						);
					})}
				</MapView>

				{people.length ? (
					<View style={styles.countPill} pointerEvents="none">
						<Text style={styles.countText}>{countText}{orderText ? ` · ${orderText}` : ""}{unplaced ? ` · ${unplaced} not on the map` : ""}</Text>
					</View>
				) : null}

				{spots.length || stops.length ? (
					<TouchableOpacity style={styles.round} onPress={() => { setSelected(""); fit(); }} activeOpacity={0.85}
						accessibilityRole="button" accessibilityLabel="Show everyone">
						<MaterialIcons name="zoom-out-map" size={20} color={PRIMARY} />
					</TouchableOpacity>
				) : null}

				{!spots.length ? (
					<View style={styles.mapNote}>
						<Text style={styles.mapNoteText}>
							{people.length ? `No ${kind === "pickup" ? "pick-up" : kind === "dropoff" ? "drop-off" : "pick-up or drop-off"} place is set on the map yet.` : "No passengers on this bus yet."}
						</Text>
					</View>
				) : null}

				{/* Everyone in road order, side by side; swipe through them, tap one to show their place */}
				{people.length ? (
					<FlatList
						ref={list}
						style={[styles.cards, { bottom: 12 + insets.bottom }]}
						data={people}
						keyExtractor={(p, i) => `${p.kind}_${p.key}_${i}`}
						renderItem={renderCard}
						horizontal
						showsHorizontalScrollIndicator={false}
						snapToInterval={step}
						decelerationRate="fast"
						contentContainerStyle={{ paddingHorizontal: (width - cardWidth) / 2, gap: CARD_GAP }}
						getItemLayout={(_, i) => ({ length: step, offset: step * i, index: i })}
						onMomentumScrollEnd={onSwiped}
					/>
				) : null}
			</View>
		</View>
	);
};

export default observer(PassengerPoints);

const shadow = { shadowColor: "#1E1B4B", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.12, shadowRadius: 6, elevation: 3 };

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: "#F5F7FF" },

	filters: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 16, paddingVertical: 10, backgroundColor: "#FFFFFF", borderBottomWidth: 1, borderBottomColor: "#EEF0F5" },
	segment: { flex: 1, flexDirection: "row", padding: 3, borderRadius: 12, backgroundColor: "#F3F4F6" },
	segmentItem: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 5, height: 36, borderRadius: 10 },
	segmentText: { fontSize: 14, fontWeight: "800" },

	mapBox: { flex: 1 },
	pin: { minWidth: 30, height: 30, paddingHorizontal: 6, borderRadius: 15, borderWidth: 2.5, borderColor: "#FFFFFF", alignItems: "center", justifyContent: "center", ...shadow },
	pinWrap: { paddingTop: 6, paddingRight: 8 },
	pinBadge: { position: "absolute", top: 0, right: 0, minWidth: 18, height: 18, paddingHorizontal: 4, borderRadius: 9, borderWidth: 1.5, borderColor: "#FFFFFF", alignItems: "center", justifyContent: "center" },
	pinBadgeText: { fontSize: 10, fontWeight: "900", color: "#FFFFFF" },
	rowNumber: { width: 24, height: 24, borderRadius: 12, alignItems: "center", justifyContent: "center" },
	rowNumberText: { fontSize: 11, fontWeight: "900", color: "#FFFFFF" },
	offRoute: { fontSize: 10, fontWeight: "800", color: "#4B5563", backgroundColor: "#E5E7EB", borderRadius: 6, paddingHorizontal: 6, paddingVertical: 1, overflow: "hidden" },
	avatarPin: { borderRadius: 18, borderWidth: 3, backgroundColor: "#FFFFFF", ...shadow },
	pinActive: { transform: [{ scale: 1.2 }] },
	pinCount: { fontSize: 13, fontWeight: "900", color: "#FFFFFF" },
	flag: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center" },
	round: { position: "absolute", top: 12, right: 12, width: 40, height: 40, borderRadius: 20, backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center", ...shadow },
	mapNote: { position: "absolute", top: 52, left: 12, right: 64, padding: 10, borderRadius: 12, backgroundColor: "rgba(255,255,255,0.95)" },
	mapNoteText: { fontSize: 13, color: "#4B5563" },

	spotDot: { width: 10, height: 10, borderRadius: 5 },
	call: { width: 38, height: 38, borderRadius: 19, backgroundColor: START, alignItems: "center", justifyContent: "center" },

	personName: { flexShrink: 1, fontSize: 15, fontWeight: "700", color: "#1E1B4B" },
	personMobile: { marginTop: 1, fontSize: 13, color: "#4B5563" },
	pending: { fontSize: 10, fontWeight: "800", color: "#92400E", backgroundColor: "#FEF3C7", borderRadius: 6, paddingHorizontal: 6, paddingVertical: 1, overflow: "hidden" },
	placeRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 3 },
	personPlace: { flex: 1, fontSize: 12, color: "#6B7280" },
	countPill: { position: "absolute", top: 12, left: 12, right: 64, alignSelf: "flex-start" },
	countText: { alignSelf: "flex-start", fontSize: 12, fontWeight: "700", color: "#374151", backgroundColor: "rgba(255,255,255,0.95)", borderRadius: 12, paddingHorizontal: 10, paddingVertical: 5, overflow: "hidden" },
	cards: { position: "absolute", left: 0, right: 0, height: CARDS_HEIGHT - 12 },
	personCard: { height: CARDS_HEIGHT - 12, padding: 12, borderRadius: 18, backgroundColor: "#FFFFFF", borderWidth: 2, borderColor: "transparent", gap: 6, ...shadow },
	cardTop: { flexDirection: "row", alignItems: "center", gap: 10 },
	tagRow: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 22 },
	kindTag: { flexDirection: "row", alignItems: "center", gap: 3, alignSelf: "flex-start", paddingHorizontal: 7, height: 22, borderRadius: 11 },
	kindTagText: { fontSize: 11, fontWeight: "800" },
});
