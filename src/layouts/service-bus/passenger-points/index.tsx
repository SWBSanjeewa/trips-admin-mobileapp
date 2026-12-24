import React, { useEffect, useRef, useState } from "react";
import { Linking, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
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

export type PointKind = "pickup" | "dropoff";
type LatLng = { latitude: number; longitude: number };
type Person = { key: string; name: string; mobileNumber: string; place: string; point: LatLng | null; pending: boolean; today: boolean;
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
const ridesOn = (weekdays: string, date: Date) => (weekdays || "").split(",").map((d) => parseInt(d, 10)).includes(date.getDay() + 1);

/** Where the bus's passengers get on (or off) on one journey, on a map, with who they are and a way to call them. */
const PassengerPoints = (): React.ReactElement => {
	const appStore = useStore(AppStore);
	const insets = useSafeAreaInsets();
	const navigation = useNavigation<any>();
	const params: any = useRoute().params || {};
	const isReturn = params.journeyType === "ReturnJourney";
	const kind: PointKind = params.kind === "dropoff" ? "dropoff" : "pickup";
	const prefix = isReturn ? "returnJourney" : "journey";
	const field = `${prefix}${kind === "pickup" ? "Start" : "End"}`;
	const color = kind === "pickup" ? PICK_UP : DROP_OFF;
	const map = useRef<MapView>(null);

	const [todayOnly, setTodayOnly] = useState(false);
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
	const placed = order ? order[kind] : null;
	// Until the order comes, passengers are put in order along the stops.
	const line = stops;
	const lengths = lengthsAlong(line);

	const today = new Date();
	const everyone: Person[] = (appStore.bus.passengers || [])
		.filter((p: any) => !LEFT.includes(p.status))
		.map((p: any) => ({
			key: passengerKey(p),
			name: p.name || p.mobileNumber || "Passenger",
			mobileNumber: p.mobileNumber || "",
			place: p[field] || "",
			point: pointOf(p[`${field}Latitude`], p[`${field}Longitude`]),
			pending: p.status === "PENDING",
			today: ridesOn(p[`${prefix}Weekdays`], today),
			along: 0,
			offRoute: false,
		}));
	everyone.forEach((person) => {
		if (!person.point) return;
		const saved = placed?.get(person.key);
		const pos = saved || (line.length > 1 ? positionAlong(line, person.point, lengths) : null);
		if (!pos) return;
		person.along = pos.along;
		person.offRoute = pos.off > OFF_ROUTE_METRES;
	});
	// From the start of the journey to its end; places off the route after them, and no place last.
	const rank = (p: Person) => (!p.point ? 2 : p.offRoute ? 1 : 0);
	const people = (todayOnly ? everyone.filter((p) => p.today) : everyone)
		.slice().sort((a, b) => rank(a) - rank(b) || a.along - b.along || a.name.localeCompare(b.name));
	const todayCount = everyone.filter((p) => p.today).length;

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
	const spot = spots.find((s) => s.key === selected) || null;


	const fit = (animated = true) => {
		const all = spots.length ? spots.map((s) => s.point) : stops;
		if (all.length > 1) map.current?.fitToCoordinates(all, { edgePadding: EDGE, animated });
		else if (all.length === 1) map.current?.animateCamera({ center: all[0], zoom: 15 }, { duration: animated ? 500 : 0 });
	};

	useEffect(() => {
		setSelected("");
		const timer = setTimeout(() => fit(), 300);
		return () => clearTimeout(timer);
	}, [kind, todayOnly]);
	useEffect(() => {
		setTracks(true);
		// Long enough for the profile photos on the pins to load.
		const timer = setTimeout(() => setTracks(false), 2500);
		return () => clearTimeout(timer);
	}, [kind, todayOnly, selected]);

	const goTo = (person: Person) => {
		if (!person.point) return;
		setSelected(spotKey(person.point));
		map.current?.animateCamera({ center: person.point, zoom: 16 }, { duration: 500 });
	};
	const setKind = (next: PointKind) => navigation.setParams({ kind: next });
	const call = (mobileNumber: string) => Linking.openURL(`tel:${mobileNumber}`).catch(() => {});

	// As on the profile page: the photo they set there, else their initials.
	const avatar = (person: Person, size: number) => <PersonAvatar name={person.name} mobileNumber={person.mobileNumber} size={size} />;

	return (
		<View style={styles.screen}>
			{/* Pick up or drop off, and who */}
			<View style={styles.filters}>
				<View style={styles.segment}>
					{(["pickup", "dropoff"] as PointKind[]).map((k) => {
						const active = k === kind;
						const c = k === "pickup" ? PICK_UP : DROP_OFF;
						return (
							<TouchableOpacity key={k} style={[styles.segmentItem, active && { backgroundColor: c }]} onPress={() => setKind(k)} activeOpacity={0.85}
								accessibilityRole="radio" accessibilityState={{ selected: active }}>
								<MaterialIcons name={k === "pickup" ? "login" : "logout"} size={16} color={active ? "#FFFFFF" : c} />
								<Text style={[styles.segmentText, { color: active ? "#FFFFFF" : c }]}>{k === "pickup" ? "Pick Up" : "Drop Off"}</Text>
							</TouchableOpacity>
						);
					})}
				</View>
				<TouchableOpacity style={[styles.todayChip, todayOnly && styles.todayChipOn]} onPress={() => setTodayOnly(!todayOnly)} activeOpacity={0.85}
					accessibilityRole="switch" accessibilityState={{ checked: todayOnly }} accessibilityLabel="Only passengers riding today">
					<MaterialIcons name="today" size={15} color={todayOnly ? "#FFFFFF" : "#374151"} />
					<Text style={[styles.todayText, todayOnly && { color: "#FFFFFF" }]}>Today · {todayCount}</Text>
				</TouchableOpacity>
			</View>

			<View style={styles.mapBox}>
				<MapView
					ref={map}
					provider={PROVIDER_GOOGLE}
					style={StyleSheet.absoluteFill}
					initialRegion={spots[0] ? { ...spots[0].point, latitudeDelta: 0.1, longitudeDelta: 0.1 } : stops[0] ? { ...stops[0], latitudeDelta: 0.1, longitudeDelta: 0.1 } : FALLBACK}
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
						return (
							<Marker key={`${kind}_${s.key}_${active ? "on" : "off"}`} coordinate={s.point} anchor={{ x: 0.5, y: 0.5 }}
								zIndex={active ? 10 : 3} tracksViewChanges={tracks} onPress={() => setSelected(s.key)}>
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

				{spots.length || stops.length ? (
					<TouchableOpacity style={styles.round} onPress={() => { setSelected(""); fit(); }} activeOpacity={0.85}
						accessibilityRole="button" accessibilityLabel="Show everyone">
						<MaterialIcons name="zoom-out-map" size={20} color={PRIMARY} />
					</TouchableOpacity>
				) : null}

				{!spots.length ? (
					<View style={styles.mapNote}>
						<Text style={styles.mapNoteText}>
							{people.length ? `No ${kind === "pickup" ? "pick-up" : "drop-off"} place is set on the map yet.` : todayOnly ? "Nobody rides this journey today." : "No passengers on this bus yet."}
						</Text>
					</View>
				) : null}

				{/* The people at the tapped pin */}
				{spot ? (
					<View style={styles.spotCard}>
						<View style={styles.spotHeader}>
							<View style={[styles.spotDot, { backgroundColor: color }]} />
							<Text style={styles.spotPlace} numberOfLines={1}>{spot.place || "Unnamed place"}</Text>
							<Text style={styles.spotCount}>{spot.people.length}</Text>
							<TouchableOpacity hitSlop={10} onPress={() => setSelected("")} accessibilityRole="button" accessibilityLabel="Close">
								<MaterialIcons name="close" size={20} color="#9CA3AF" />
							</TouchableOpacity>
						</View>
						<ScrollView style={{ maxHeight: 180 }}>
							{spot.people.map((person, i) => (
								<View key={`${person.mobileNumber}_${i}`} style={styles.spotPerson}>
									{avatar(person, 38)}
									<View style={{ flex: 1 }}>
										<Text style={styles.personName} numberOfLines={1}>{person.name}</Text>
										<Text style={styles.personMobile}>{person.mobileNumber || "No mobile number"}{person.pending ? "  ·  Pending" : ""}</Text>
									</View>
									{person.mobileNumber ? (
										<TouchableOpacity style={styles.call} onPress={() => call(person.mobileNumber)} accessibilityRole="button" accessibilityLabel={`Call ${person.name}`}>
											<MaterialIcons name="call" size={18} color="#FFFFFF" />
										</TouchableOpacity>
									) : null}
								</View>
							))}
						</ScrollView>
					</View>
				) : null}
			</View>

			{/* Everyone, by place; tap one to go to them */}
			<ScrollView style={styles.list} contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: 16 + insets.bottom }}>
				<Text style={styles.listTitle}>
					{people.length} {people.length === 1 ? "PASSENGER" : "PASSENGERS"}{unplaced ? ` · ${unplaced} NOT ON THE MAP` : ""}
				</Text>
				{people.length > 1 && stops.length > 1 ? (
					<Text style={styles.orderNote}>
						{road ? "In the order the bus reaches them, along the road." : roadFailed ? "In the order along the stops: the road route couldn't be loaded." : "In the order along the stops, until the road order loads…"}
					</Text>
				) : null}
				{people.length ? (
					<View style={styles.card}>
						{people.map((person, i) => {
							const active = !!person.point && spotKey(person.point) === selected;
							return (
								<TouchableOpacity key={`${person.mobileNumber}_${i}`} style={[styles.row, i > 0 && styles.rowBorder, active && styles.rowActive]}
									activeOpacity={0.7} disabled={!person.point} onPress={() => goTo(person)} accessibilityRole="button"
									accessibilityLabel={`${numberOf(person) ? `${numberOf(person)}. ` : ""}${person.name}, ${person.place || "no place set"}`}>
									<View style={[styles.rowNumber, { backgroundColor: person.point ? (person.offRoute ? "#9CA3AF" : color) : "#E5E7EB" }]}>
										<Text style={[styles.rowNumberText, !person.point && { color: "#9CA3AF" }]}>{numberOf(person) || "–"}</Text>
									</View>
									{avatar(person, 40)}
									<View style={{ flex: 1 }}>
										<View style={styles.nameRow}>
											<Text style={styles.personName} numberOfLines={1}>{person.name}</Text>
											{person.pending ? <Text style={styles.pending}>Pending</Text> : null}
											{person.offRoute ? <Text style={styles.offRoute}>Off route</Text> : null}
										</View>
										<Text style={styles.personMobile}>{person.mobileNumber || "No mobile number"}</Text>
										<View style={styles.placeRow}>
											<View style={[styles.spotDot, { backgroundColor: person.point ? color : "#D1D5DB" }]} />
											<Text style={styles.personPlace} numberOfLines={1}>{person.place || "Place not set"}{person.point ? "" : " · not on the map"}</Text>
										</View>
									</View>
									{person.mobileNumber ? (
										<TouchableOpacity style={styles.callSmall} onPress={() => call(person.mobileNumber)} hitSlop={6}
											accessibilityRole="button" accessibilityLabel={`Call ${person.name}`}>
											<MaterialIcons name="call" size={18} color={START} />
										</TouchableOpacity>
									) : null}
								</TouchableOpacity>
							);
						})}
					</View>
				) : (
					<Text style={styles.empty}>{todayOnly ? "Nobody rides this journey today." : "No passengers on this bus yet."}</Text>
				)}
			</ScrollView>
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
	todayChip: { flexDirection: "row", alignItems: "center", gap: 5, height: 36, paddingHorizontal: 12, borderRadius: 18, borderWidth: 1, borderColor: "#E5E7EB", backgroundColor: "#FFFFFF" },
	todayChipOn: { backgroundColor: PRIMARY, borderColor: PRIMARY },
	todayText: { fontSize: 13, fontWeight: "700", color: "#374151" },

	mapBox: { flex: 3 },
	pin: { minWidth: 30, height: 30, paddingHorizontal: 6, borderRadius: 15, borderWidth: 2.5, borderColor: "#FFFFFF", alignItems: "center", justifyContent: "center", ...shadow },
	pinWrap: { paddingTop: 6, paddingRight: 8 },
	pinBadge: { position: "absolute", top: 0, right: 0, minWidth: 18, height: 18, paddingHorizontal: 4, borderRadius: 9, borderWidth: 1.5, borderColor: "#FFFFFF", alignItems: "center", justifyContent: "center" },
	pinBadgeText: { fontSize: 10, fontWeight: "900", color: "#FFFFFF" },
	rowNumber: { width: 24, height: 24, borderRadius: 12, alignItems: "center", justifyContent: "center" },
	rowNumberText: { fontSize: 11, fontWeight: "900", color: "#FFFFFF" },
	orderNote: { marginTop: -4, marginBottom: 8, marginLeft: 4, fontSize: 12, color: "#6B7280" },
	offRoute: { fontSize: 10, fontWeight: "800", color: "#4B5563", backgroundColor: "#E5E7EB", borderRadius: 6, paddingHorizontal: 6, paddingVertical: 1, overflow: "hidden" },
	avatarPin: { borderRadius: 18, borderWidth: 3, backgroundColor: "#FFFFFF", ...shadow },
	pinActive: { transform: [{ scale: 1.2 }] },
	pinCount: { fontSize: 13, fontWeight: "900", color: "#FFFFFF" },
	flag: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center" },
	round: { position: "absolute", top: 12, right: 12, width: 40, height: 40, borderRadius: 20, backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center", ...shadow },
	mapNote: { position: "absolute", top: 12, left: 12, right: 64, padding: 10, borderRadius: 12, backgroundColor: "rgba(255,255,255,0.95)" },
	mapNoteText: { fontSize: 13, color: "#4B5563" },

	spotCard: { position: "absolute", left: 12, right: 12, bottom: 12, padding: 12, borderRadius: 16, backgroundColor: "#FFFFFF", ...shadow },
	spotHeader: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 6 },
	spotDot: { width: 10, height: 10, borderRadius: 5 },
	spotPlace: { flex: 1, fontSize: 15, fontWeight: "800", color: "#1E1B4B" },
	spotCount: { fontSize: 12, fontWeight: "800", color: PRIMARY, backgroundColor: "#EEF2FF", borderRadius: 10, paddingHorizontal: 8, paddingVertical: 1, overflow: "hidden" },
	spotPerson: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 6 },
	call: { width: 38, height: 38, borderRadius: 19, backgroundColor: START, alignItems: "center", justifyContent: "center" },

	list: { flex: 2, borderTopWidth: 1, borderTopColor: "#E5E7EB" },
	listTitle: { marginBottom: 8, marginLeft: 4, fontSize: 12, fontWeight: "800", color: "#6B7280", letterSpacing: 0.6 },
	card: { backgroundColor: "#FFFFFF", borderRadius: 16, paddingHorizontal: 10, borderWidth: 1, borderColor: "#EEF0F5" },
	row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10, paddingHorizontal: 4, borderRadius: 12 },
	rowBorder: { borderTopWidth: 1, borderTopColor: "#F3F4F6" },
	rowActive: { backgroundColor: "#EEF2FF" },
	nameRow: { flexDirection: "row", alignItems: "center", gap: 6 },
	personName: { flexShrink: 1, fontSize: 15, fontWeight: "700", color: "#1E1B4B" },
	personMobile: { marginTop: 1, fontSize: 13, color: "#4B5563" },
	pending: { fontSize: 10, fontWeight: "800", color: "#92400E", backgroundColor: "#FEF3C7", borderRadius: 6, paddingHorizontal: 6, paddingVertical: 1, overflow: "hidden" },
	placeRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 3 },
	personPlace: { flex: 1, fontSize: 12, color: "#6B7280" },
	callSmall: { width: 36, height: 36, borderRadius: 18, backgroundColor: "#D1FAE5", alignItems: "center", justifyContent: "center" },
	empty: { marginTop: 20, textAlign: "center", fontSize: 14, color: "#6B7280" },
});
