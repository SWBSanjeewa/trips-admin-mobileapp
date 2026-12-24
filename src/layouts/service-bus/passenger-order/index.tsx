import React, { useEffect, useState } from "react";
import { ActivityIndicator, Linking, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useRoute } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { observer } from "mobx-react";
import { useStore } from "mobx-store-provider";

import AppStore from "../../../store/AppStore";
import { PersonAvatar } from "../../../components/person-avatar.component";
import { formatDistance } from "../../../app/road-route";
import { PassengerOrder, loadPassengerOrder, passengerKey } from "../../../app/passenger-order";

const PRIMARY = "#4F46E5";
const PICK_UP = "#0E7490";
const DROP_OFF = "#B45309";
// Further than this from the route, a place is listed apart, after the rest.
const OFF_ROUTE_METRES = 1500;
// Passengers who have left the bus, or were turned down.
const LEFT = ["REJECTED", "UNSUBSCRIBE"];

type Kind = "pickup" | "dropoff";
type Show = "all" | Kind;
type LatLng = { latitude: number; longitude: number };
// One passenger getting on or off somewhere.
type Stop = { kind: Kind; name: string; mobileNumber: string; place: string; point: LatLng | null; pending: boolean; along: number; offRoute: boolean };
// The people getting on or off at one place, in the order the bus comes to it.
type Group = { key: string; place: string; along: number; stops: Stop[] };

const pointOf = (latitude: any, longitude: any): LatLng | null => {
	const lat = Number(latitude), lng = Number(longitude);
	return Number.isFinite(lat) && Number.isFinite(lng) && !(lat === 0 && lng === 0) ? { latitude: lat, longitude: lng } : null;
};
// About 10 m apart counts as the same place.
const spotKey = (p: LatLng) => `${p.latitude.toFixed(4)},${p.longitude.toFixed(4)}`;
const ridesOn = (weekdays: string, date: Date) => (weekdays || "").split(",").map((d) => parseInt(d, 10)).includes(date.getDay() + 1);
const call = (mobileNumber: string) => Linking.openURL(`tel:${mobileNumber}`).catch(() => {});

/** A journey's passengers in the order the bus reaches them: where each gets on and where each gets off. */
const PassengerOrderList = (): React.ReactElement => {
	const appStore = useStore(AppStore);
	const insets = useSafeAreaInsets();
	const params: any = useRoute().params || {};
	const isReturn = params.journeyType === "ReturnJourney";
	const prefix = isReturn ? "returnJourney" : "journey";
	const [show, setShow] = useState<Show>("all");
	const [todayOnly, setTodayOnly] = useState(false);

	// The order saved by the Pick Up page, or worked out and saved here when stops or places changed.
	const journey: any = isReturn ? appStore.bus.returnJourney : appStore.bus.journey;
	const stops = ((journey?.stoppings || []) as any[]).map((s) => pointOf(s.latitude, s.longitude)).filter(Boolean) as LatLng[];
	const passengers: any[] = (appStore.bus.passengers || []) as any[];
	const [order, setOrder] = useState<PassengerOrder | null>(null);
	const [failed, setFailed] = useState(false);
	const stopsKey = stops.map((p) => `${p.latitude},${p.longitude}`).join("|");
	const placesKey = passengers.map((p) => `${passengerKey(p)}:${p[`${prefix}StartLatitude`]},${p[`${prefix}StartLongitude`]}:${p[`${prefix}EndLatitude`]},${p[`${prefix}EndLongitude`]}`).join("|");
	useEffect(() => {
		setOrder(null);
		setFailed(false);
		let active = true;
		loadPassengerOrder(appStore.bus.objectId, isReturn ? "ReturnJourney" : "Journey", appStore.user.accessToken, stops, passengers)
			.then((o) => active && setOrder(o))
			.catch((err) => { console.log("Passenger order", err?.message); if (active) setFailed(true); });
		return () => { active = false; };
	}, [stopsKey, placesKey, isReturn]);

	const today = new Date();
	const riding = passengers.filter((p) => !LEFT.includes(p.status));
	const todayCount = riding.filter((p) => ridesOn(p[`${prefix}Weekdays`], today)).length;
	const shown = todayOnly ? riding.filter((p) => ridesOn(p[`${prefix}Weekdays`], today)) : riding;

	const all: Stop[] = [];
	shown.forEach((p) => {
		(["pickup", "dropoff"] as Kind[]).forEach((kind) => {
			if (show !== "all" && show !== kind) return;
			const field = `${prefix}${kind === "pickup" ? "Start" : "End"}`;
			const point = pointOf(p[`${field}Latitude`], p[`${field}Longitude`]);
			const placed = point && order ? order[kind].get(passengerKey(p)) : undefined;
			all.push({
				kind, point, name: p.name || p.mobileNumber || "Passenger", mobileNumber: p.mobileNumber || "", place: p[field] || "",
				pending: p.status === "PENDING", along: placed?.along ?? 0, offRoute: !!placed && placed.off > OFF_ROUTE_METRES,
			});
		});
	});
	// Along the road; at the same place, people get off before others get on.
	const onRoute = all.filter((s) => s.point && !s.offRoute)
		.sort((a, b) => a.along - b.along || (a.kind === b.kind ? a.name.localeCompare(b.name) : a.kind === "dropoff" ? -1 : 1));
	const groups: Group[] = [];
	onRoute.forEach((s) => {
		const key = spotKey(s.point as LatLng);
		const last = groups[groups.length - 1];
		if (last && last.key === key) last.stops.push(s);
		else groups.push({ key, place: s.place, along: s.along, stops: [s] });
	});
	const offRoute = all.filter((s) => s.point && s.offRoute).sort((a, b) => a.name.localeCompare(b.name));
	const unplaced = all.filter((s) => !s.point).sort((a, b) => a.name.localeCompare(b.name));

	const note = !order ? "Putting them in order along the road…"
		: order.road ? "In the order the bus reaches them, along the road."
		: "In the order along the stops: the road route couldn't be loaded.";

	const row = (s: Stop, i: number, showPlace: boolean) => {
		const tone = s.kind === "pickup" ? PICK_UP : DROP_OFF;
		return (
			<View key={`${s.kind}_${s.mobileNumber}_${s.name}_${i}`} style={[styles.person, i > 0 && styles.personBorder]}
				accessible accessibilityLabel={`${s.kind === "pickup" ? "Pick up" : "Drop off"} ${s.name}${showPlace && s.place ? `, ${s.place}` : ""}`}>
				<PersonAvatar name={s.name} mobileNumber={s.mobileNumber} size={40} />
				<View style={styles.flex}>
					<View style={styles.nameRow}>
						<Text style={styles.name} numberOfLines={1}>{s.name}</Text>
						{s.pending ? <Text style={styles.pending}>Pending</Text> : null}
					</View>
					<Text style={styles.mobile}>{s.mobileNumber || "No mobile number"}</Text>
					{showPlace ? <Text style={styles.personPlace} numberOfLines={1}>{s.place || "Place not set"}</Text> : null}
				</View>
				<View style={[styles.kind, { backgroundColor: tone + "14" }]}>
					<MaterialIcons name={s.kind === "pickup" ? "login" : "logout"} size={13} color={tone} />
					<Text style={[styles.kindText, { color: tone }]}>{s.kind === "pickup" ? "Pick up" : "Drop off"}</Text>
				</View>
				{s.mobileNumber ? (
					<TouchableOpacity style={styles.call} onPress={() => call(s.mobileNumber)} hitSlop={6}
						accessibilityRole="button" accessibilityLabel={`Call ${s.name}`}>
						<MaterialIcons name="call" size={18} color="#047857" />
					</TouchableOpacity>
				) : null}
			</View>
		);
	};

	return (
		<View style={styles.screen}>
			<View style={styles.filters}>
				<View style={styles.segment}>
					{(["all", "pickup", "dropoff"] as Show[]).map((k) => {
						const active = k === show;
						const c = k === "pickup" ? PICK_UP : k === "dropoff" ? DROP_OFF : PRIMARY;
						return (
							<TouchableOpacity key={k} style={[styles.segmentItem, active && { backgroundColor: c }]} onPress={() => setShow(k)} activeOpacity={0.85}
								accessibilityRole="radio" accessibilityState={{ selected: active }}>
								<Text style={[styles.segmentText, { color: active ? "#FFFFFF" : c }]}>{k === "all" ? "All" : k === "pickup" ? "Pick Up" : "Drop Off"}</Text>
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

			<ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 24 + insets.bottom, gap: 10 }}>
				<View style={styles.noteRow}>
					{!order && !failed ? <ActivityIndicator size="small" color={PRIMARY} /> : null}
					<Text style={styles.note}>{failed ? "Couldn't put them in order. Go back and open the page again." : note}</Text>
				</View>

				{!shown.length ? (
					<Text style={styles.empty}>{todayOnly ? "Nobody rides this journey today." : "No passengers on this bus yet."}</Text>
				) : null}

				{/* Until the order comes, the places along the route aren't listed, so they don't jump around. */}
				{order ? groups.map((g, gi) => (
					<View key={`${g.key}_${gi}`} style={styles.group}>
						<View style={styles.groupHead}>
							<View style={styles.number}><Text style={styles.numberText}>{gi + 1}</Text></View>
							<View style={styles.flex}>
								<Text style={styles.place} numberOfLines={2}>{g.place || "Unnamed place"}</Text>
								<Text style={styles.along}>
									{order?.road ? `${formatDistance(g.along)} from the start · ` : ""}
									{[g.stops.filter((s) => s.kind === "pickup").length ? `${g.stops.filter((s) => s.kind === "pickup").length} on` : "",
										g.stops.filter((s) => s.kind === "dropoff").length ? `${g.stops.filter((s) => s.kind === "dropoff").length} off` : ""].filter(Boolean).join(", ")}
								</Text>
							</View>
						</View>
						{g.stops.map((s, i) => row(s, i, false))}
					</View>
				)) : null}

				{order && offRoute.length ? (
					<>
						<Text style={styles.sectionTitle}>OFF THE ROUTE · {offRoute.length}</Text>
						<Text style={styles.sectionNote}>More than {formatDistance(OFF_ROUTE_METRES)} from the road the bus takes.</Text>
						<View style={styles.group}>{offRoute.map((s, i) => row(s, i, true))}</View>
					</>
				) : null}

				{unplaced.length ? (
					<>
						<Text style={styles.sectionTitle}>PLACE NOT ON THE MAP · {unplaced.length}</Text>
						<View style={styles.group}>{unplaced.map((s, i) => row(s, i, true))}</View>
					</>
				) : null}
			</ScrollView>
		</View>
	);
};

export default observer(PassengerOrderList);

const shadow = { shadowColor: "#1E1B4B", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 6, elevation: 1 };

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: "#F5F7FF" },
	flex: { flex: 1 },

	filters: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 16, paddingVertical: 10, backgroundColor: "#FFFFFF", borderBottomWidth: 1, borderBottomColor: "#EEF0F5" },
	segment: { flex: 1, flexDirection: "row", padding: 3, borderRadius: 12, backgroundColor: "#F3F4F6" },
	segmentItem: { flex: 1, alignItems: "center", justifyContent: "center", height: 36, borderRadius: 10 },
	segmentText: { fontSize: 13, fontWeight: "800" },
	todayChip: { flexDirection: "row", alignItems: "center", gap: 5, height: 36, paddingHorizontal: 12, borderRadius: 18, borderWidth: 1, borderColor: "#E5E7EB", backgroundColor: "#FFFFFF" },
	todayChipOn: { backgroundColor: PRIMARY, borderColor: PRIMARY },
	todayText: { fontSize: 13, fontWeight: "700", color: "#374151" },

	noteRow: { flexDirection: "row", alignItems: "center", gap: 8 },
	note: { flex: 1, fontSize: 12, color: "#6B7280" },
	empty: { fontSize: 14, color: "#6B7280", textAlign: "center", marginTop: 24 },

	group: { borderRadius: 16, backgroundColor: "#FFFFFF", paddingHorizontal: 12, paddingVertical: 4, ...shadow },
	groupHead: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: "#EEF0F5" },
	number: { width: 28, height: 28, borderRadius: 14, backgroundColor: "#1E1B4B", alignItems: "center", justifyContent: "center" },
	numberText: { fontSize: 12, fontWeight: "900", color: "#FFFFFF" },
	place: { fontSize: 15, fontWeight: "800", color: "#1E1B4B" },
	along: { fontSize: 12, color: "#6B7280", marginTop: 1 },

	person: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 10 },
	personBorder: { borderTopWidth: 1, borderTopColor: "#F3F4F6" },
	nameRow: { flexDirection: "row", alignItems: "center", gap: 6 },
	name: { flexShrink: 1, fontSize: 15, fontWeight: "700", color: "#1E1B4B" },
	pending: { fontSize: 10, fontWeight: "800", color: "#92400E", backgroundColor: "#FEF3C7", borderRadius: 6, paddingHorizontal: 6, paddingVertical: 1, overflow: "hidden" },
	mobile: { fontSize: 13, color: "#6B7280", marginTop: 1 },
	personPlace: { fontSize: 12, color: "#6B7280", marginTop: 1 },
	kind: { flexDirection: "row", alignItems: "center", gap: 3, paddingHorizontal: 7, height: 24, borderRadius: 12 },
	kindText: { fontSize: 11, fontWeight: "800" },
	call: { width: 36, height: 36, borderRadius: 18, backgroundColor: "#D1FAE5", alignItems: "center", justifyContent: "center" },

	sectionTitle: { marginTop: 8, fontSize: 12, fontWeight: "800", color: "#6B7280", letterSpacing: 0.4 },
	sectionNote: { marginTop: -6, fontSize: 12, color: "#9CA3AF" },
});
