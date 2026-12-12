import React from "react";
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { observer } from "mobx-react";
import { useStore } from "mobx-store-provider";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import AppStore from "../../../store/AppStore";
import { stopTime } from "./stop-time";

const PRIMARY = "#4F46E5";

// Running days are stored as "2,3,4,5,6" with 1 = Sunday.
const DAYS = [
	{ day: 1, letter: "S", name: "Sunday" },
	{ day: 2, letter: "M", name: "Monday" },
	{ day: 3, letter: "T", name: "Tuesday" },
	{ day: 4, letter: "W", name: "Wednesday" },
	{ day: 5, letter: "T", name: "Thursday" },
	{ day: 6, letter: "F", name: "Friday" },
	{ day: 7, letter: "S", name: "Saturday" },
];
const PRESETS = [
	{ label: "Weekdays", value: "2,3,4,5,6" },
	{ label: "Weekend", value: "1,7" },
	{ label: "Every day", value: "1,2,3,4,5,6,7" },
];
const parseDays = (value?: string): number[] =>
	(value || "").split(",").map((d) => parseInt(d, 10)).filter((d) => d >= 1 && d <= 7).sort((a, b) => a - b);

const hasPosition = (stop: any): boolean => !!Number(stop.latitude) && !!Number(stop.longitude);

type Props = { navigation: any; journeyType: "Journey" | "ReturnJourney" };

/**
 * The running days and stops of a bus's journey or return journey. Changes go straight into the store;
 * Edit Bus saves them, Add Bus sends them when the bus is created.
 */
const JourneyStops = ({ navigation, journeyType }: Props): React.ReactElement => {

	const bus = useStore(AppStore).bus;
	const insets = useSafeAreaInsets();
	const isReturn = journeyType === "ReturnJourney";
	const journey = isReturn ? bus.returnJourney : bus.journey;
	const color = isReturn ? "#0E7490" : "#047857";
	const tint = isReturn ? "#CFFAFE" : "#D1FAE5";

	const stops: any[] = journey.stoppings.slice();
	const days = parseDays(journey.runningDays);
	const first = stops[0];
	const last = stops.length > 1 ? stops[stops.length - 1] : undefined;
	const times = [stopTime(first), stopTime(last)].filter(Boolean).join(" – ");

	const setDays = (value: string) =>
		isReturn ? bus.setReturnJourneyRunningDays(value) : bus.setJourneyRunningDays(value);

	const onDayPress = (day: number) =>
		setDays((days.includes(day) ? days.filter((d) => d !== day) : [...days, day]).sort((a, b) => a - b).join(","));

	const onAddPress = () => navigation.navigate("BusStoppingAddScreen", { journeyType });

	const onStopPress = (stop: any, index: number) =>
		navigation.navigate("BusStoppingEditScreen", {
			id: "stopping-edit", journeyType, returnRoute: journeyType, index,
			oldLatitude: stop.latitude, oldLongitude: stop.longitude,
			place: stop.place, latitude: stop.latitude, longitude: stop.longitude, time: stop.time,
		});

	// The return journey visits the stopping locations in the opposite order.
	const onCopyPress = () => {
		const places: string[] = bus.stoppings.map((s: any) => s.place);
		if (isReturn) places.reverse();
		places.forEach((place) =>
			isReturn
				? bus.addReturnJourneyStopping(place, undefined, undefined, "")
				: bus.addJourneyStopping(place, undefined, undefined, ""));
	};

	const renderStop = (stop: any, index: number) => {
		const isFirst = index === 0;
		const isLast = stops.length > 1 && index === stops.length - 1;
		const time = stopTime(stop);
		const missing = [!time && "time", !hasPosition(stop) && "map location"].filter(Boolean).join(" and ");
		return (
			<TouchableOpacity
				key={index}
				style={styles.stopRow}
				activeOpacity={0.7}
				onPress={() => onStopPress(stop, index)}
				accessibilityRole="button"
				accessibilityLabel={`Edit stop ${index + 1}, ${stop.place}${time ? `, ${time}` : ""}`}>
				<View style={styles.rail}>
					<View style={[styles.railLine, { backgroundColor: isFirst ? "transparent" : tint }]} />
					<View style={[styles.dot, { borderColor: color }, (isFirst || isLast) && { backgroundColor: color }]}>
						<Text style={[styles.dotText, { color: isFirst || isLast ? "#fff" : color }]}>{index + 1}</Text>
					</View>
					<View style={[styles.railLine, { backgroundColor: index === stops.length - 1 ? "transparent" : tint }]} />
				</View>
				<View style={styles.stopBody}>
					<Text style={styles.stopName} numberOfLines={1}>{stop.place || "Unnamed stop"}</Text>
					{missing ? (
						<Text style={styles.stopWarn}>Set the {missing}</Text>
					) : isFirst || isLast ? (
						<Text style={styles.stopMeta}>{isFirst ? "Start" : "End"}</Text>
					) : null}
				</View>
				{time ? (
					<View style={styles.timePill}>
						<MaterialIcons name="schedule" size={13} color="#4B5563" />
						<Text style={styles.timeText}>{time}</Text>
					</View>
				) : null}
				<MaterialIcons name="chevron-right" size={22} color="#9CA3AF" />
			</TouchableOpacity>
		);
	};

	return (
		<View style={styles.screen}>
			<ScrollView style={styles.screen} contentContainerStyle={styles.content}>

				{/* Summary */}
				<View style={styles.summary}>
					<View style={[styles.summaryIcon, { backgroundColor: tint }]}>
						<MaterialIcons name={isReturn ? "u-turn-left" : "arrow-forward"} size={22} color={color} />
					</View>
					<View style={{ flex: 1 }}>
						<Text style={styles.summaryTitle} numberOfLines={2}>
							{first ? `${first.place}${last ? ` → ${last.place}` : ""}` : "No stops yet"}
						</Text>
						<Text style={styles.summaryText} numberOfLines={1}>
							{[`${stops.length} ${stops.length === 1 ? "stop" : "stops"}`, times].filter(Boolean).join(" · ")}
						</Text>
					</View>
				</View>

				{/* Running days */}
				<Text style={styles.sectionTitle}>RUNNING DAYS</Text>
				<View style={styles.card}>
					<View style={styles.days}>
						{DAYS.map(({ day, letter, name }) => {
							const active = days.includes(day);
							return (
								<TouchableOpacity
									key={day}
									style={[styles.day, active && styles.dayActive]}
									activeOpacity={0.8}
									onPress={() => onDayPress(day)}
									accessibilityRole="checkbox"
									accessibilityLabel={name}
									accessibilityState={{ checked: active }}>
									<Text style={[styles.dayText, active && styles.dayTextActive]}>{letter}</Text>
								</TouchableOpacity>
							);
						})}
					</View>
					<View style={styles.presets}>
						{PRESETS.map((preset) => {
							const active = days.join(",") === preset.value;
							return (
								<TouchableOpacity
									key={preset.value}
									style={[styles.preset, active && styles.presetActive]}
									activeOpacity={0.8}
									onPress={() => setDays(preset.value)}
									accessibilityRole="button"
									accessibilityState={{ selected: active }}>
									<Text style={[styles.presetText, active && { color: PRIMARY }]}>{preset.label}</Text>
								</TouchableOpacity>
							);
						})}
					</View>
					{days.length === 0 ? <Text style={styles.daysWarn}>Choose at least one day this journey runs.</Text> : null}
				</View>

				{/* Stops */}
				<Text style={styles.sectionTitle}>STOPS</Text>
				{stops.length > 0 ? (
					<View style={[styles.card, styles.stopsCard]}>{stops.map(renderStop)}</View>
				) : (
					<View style={[styles.card, styles.empty]}>
						<View style={[styles.emptyIcon, { backgroundColor: tint }]}>
							<MaterialIcons name="add-location-alt" size={30} color={color} />
						</View>
						<Text style={styles.emptyTitle}>No stops yet</Text>
						<Text style={styles.emptyText}>Add each stop in travel order, with its time.</Text>
						{bus.stoppings.length > 0 ? (
							<TouchableOpacity style={styles.copyBtn} activeOpacity={0.85} onPress={onCopyPress} accessibilityRole="button">
								<MaterialIcons name="content-copy" size={16} color={PRIMARY} />
								<Text style={styles.copyText}>
									Copy {bus.stoppings.length} stopping {bus.stoppings.length === 1 ? "location" : "locations"}{isReturn ? " in reverse" : ""}
								</Text>
							</TouchableOpacity>
						) : null}
					</View>
				)}
				{stops.length === 1 ? <Text style={styles.hint}>Add at least one more stop.</Text> : null}
			</ScrollView>

			<View style={[styles.footer, { paddingBottom: 12 + insets.bottom }]}>
				<TouchableOpacity style={styles.primaryBtn} activeOpacity={0.85} onPress={onAddPress} accessibilityRole="button">
					<MaterialIcons name="add-location-alt" size={20} color="#fff" />
					<Text style={styles.primaryBtnText}>Add Stop</Text>
				</TouchableOpacity>
			</View>
		</View>
	);
};

const shadow = {
	shadowColor: "#312E81",
	shadowOpacity: 0.08,
	shadowRadius: 10,
	shadowOffset: { width: 0, height: 4 },
	elevation: 3,
};

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: "#F5F7FF" },
	content: { padding: 16, paddingBottom: 24 },
	sectionTitle: { marginTop: 18, marginBottom: 8, marginLeft: 4, fontSize: 12, fontWeight: "700", color: "#6B7280", letterSpacing: 0.8 },
	card: { backgroundColor: "#fff", borderRadius: 18, padding: 16, ...shadow },

	summary: { flexDirection: "row", alignItems: "center", backgroundColor: "#fff", borderRadius: 18, padding: 14, ...shadow },
	summaryIcon: { width: 44, height: 44, borderRadius: 14, alignItems: "center", justifyContent: "center", marginRight: 12 },
	summaryTitle: { fontSize: 16, fontWeight: "800", color: "#1E1B4B" },
	summaryText: { fontSize: 13, color: "#6B7280", marginTop: 2 },

	days: { flexDirection: "row", justifyContent: "space-between" },
	day: { width: 38, height: 38, borderRadius: 19, backgroundColor: "#F3F4F6", alignItems: "center", justifyContent: "center" },
	dayActive: { backgroundColor: PRIMARY },
	dayText: { fontSize: 14, fontWeight: "700", color: "#6B7280" },
	dayTextActive: { color: "#fff" },
	presets: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 14 },
	preset: { borderRadius: 999, borderWidth: 1, borderColor: "#E4E9F2", backgroundColor: "#F7F9FC", paddingHorizontal: 12, paddingVertical: 7 },
	presetActive: { borderColor: PRIMARY, backgroundColor: "#EEF2FF" },
	presetText: { fontSize: 13, fontWeight: "600", color: "#374151" },
	daysWarn: { marginTop: 10, fontSize: 12, fontWeight: "600", color: "#B45309" },

	stopsCard: { paddingVertical: 6, paddingHorizontal: 12 },
	stopRow: { flexDirection: "row", alignItems: "center", minHeight: 60 },
	rail: { width: 28, alignSelf: "stretch", alignItems: "center" },
	railLine: { flex: 1, width: 3 },
	dot: { width: 26, height: 26, borderRadius: 13, borderWidth: 2, backgroundColor: "#fff", alignItems: "center", justifyContent: "center" },
	dotText: { fontSize: 11, fontWeight: "800" },
	stopBody: { flex: 1, marginHorizontal: 12 },
	stopName: { fontSize: 15, fontWeight: "700", color: "#1E1B4B" },
	stopMeta: { fontSize: 12, color: "#6B7280", marginTop: 1 },
	stopWarn: { fontSize: 12, fontWeight: "600", color: "#B45309", marginTop: 1 },
	timePill: { flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: "#F3F4F6", borderRadius: 999, paddingHorizontal: 9, paddingVertical: 4, marginRight: 4 },
	timeText: { fontSize: 12, fontWeight: "700", color: "#374151" },

	empty: { alignItems: "center", paddingVertical: 28 },
	emptyIcon: { width: 64, height: 64, borderRadius: 32, alignItems: "center", justifyContent: "center", marginBottom: 12 },
	emptyTitle: { fontSize: 16, fontWeight: "800", color: "#1E1B4B" },
	emptyText: { fontSize: 13, color: "#6B7280", marginTop: 4, textAlign: "center" },
	copyBtn: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 16, backgroundColor: "#EEF2FF", borderRadius: 999, paddingHorizontal: 16, paddingVertical: 10 },
	copyText: { fontSize: 13, fontWeight: "700", color: PRIMARY },
	hint: { marginTop: 10, marginLeft: 4, fontSize: 12, fontWeight: "600", color: "#B45309" },

	footer: { paddingHorizontal: 16, paddingTop: 12, backgroundColor: "#F5F7FF", borderTopWidth: 1, borderTopColor: "#E5E7EB" },
	primaryBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, backgroundColor: PRIMARY, borderRadius: 16, paddingVertical: 15 },
	primaryBtnText: { color: "#fff", fontSize: 16, fontWeight: "700" },
});

export default observer(JourneyStops);
