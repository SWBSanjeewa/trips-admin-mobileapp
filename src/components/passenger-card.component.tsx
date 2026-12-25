import React from "react";
import { Linking, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";

import { PersonAvatar } from "./person-avatar.component";

export type PassengerKind = "pickup" | "dropoff";

export const PICK_UP_COLOR = "#0E7490";
export const DROP_OFF_COLOR = "#B45309";
export const kindColor = (k: PassengerKind) => (k === "pickup" ? PICK_UP_COLOR : DROP_OFF_COLOR);
// Solid pale versions of the colours: cards sit on the map, so nothing on them may let the map show through.
const KIND_TINT: Record<PassengerKind, string> = { pickup: "#E3F1F4", dropoff: "#F8ECE1" };

// The height of a card; a row of them needs this much room.
export const PASSENGER_CARD_HEIGHT = 128;
export const PASSENGER_CARD_GAP = 10;

export type PassengerCardProps = {
	name: string;
	mobileNumber: string;
	place: string;
	kind: PassengerKind;
	onMap: boolean; // their place is set on the map
	number?: number; // the pin's number, in road order
	pending?: boolean;
	offRoute?: boolean;
	passed?: boolean; // the bus is already past their place
	showKind?: boolean; // "Pick up" / "Drop off" tag, when both kinds are listed
	note?: string; // e.g. "1.2 km ahead"
	alert?: boolean; // the bus is close: shown so it can't be missed
	active?: boolean;
	width: number;
	onPress?: () => void;
};

const call = (mobileNumber: string) => Linking.openURL(`tel:${mobileNumber}`).catch(() => {});

/** One passenger getting on or off: number, photo, name, mobile, a call button, tags and the place. */
export const PassengerCard = (p: PassengerCardProps): React.ReactElement => {
	const color = kindColor(p.kind);
	const numberColor = !p.onMap ? "#E5E7EB" : p.offRoute || p.passed ? "#9CA3AF" : color;
	return (
		<TouchableOpacity style={[styles.card, { width: p.width }, p.active && { borderColor: color }, p.passed && styles.passed,
			p.alert && { borderColor: color, borderWidth: 3, backgroundColor: KIND_TINT[p.kind] }]} activeOpacity={0.85}
			disabled={!p.onMap || !p.onPress} onPress={p.onPress} accessibilityRole="button"
			accessibilityLabel={`${p.number ? `${p.number}. ` : ""}${p.name}, ${p.kind === "pickup" ? "pick up" : "drop off"} at ${p.place || "no place set"}${p.passed ? ", passed" : ""}${p.note ? `, ${p.note}` : ""}`}>
			<View style={styles.top}>
				<View style={[styles.number, { backgroundColor: numberColor }]}>
					<Text style={[styles.numberText, !p.onMap && { color: "#9CA3AF" }]}>{p.number || "–"}</Text>
				</View>
				<PersonAvatar name={p.name} mobileNumber={p.mobileNumber} size={44} />
				<View style={styles.flex}>
					<Text style={styles.name} numberOfLines={1}>{p.name}</Text>
					<Text style={styles.mobile} numberOfLines={1}>{p.mobileNumber || "No mobile number"}</Text>
				</View>
				{p.mobileNumber ? (
					<TouchableOpacity style={styles.call} onPress={() => call(p.mobileNumber)} hitSlop={6}
						accessibilityRole="button" accessibilityLabel={`Call ${p.name}`}>
						<MaterialIcons name="call" size={18} color="#FFFFFF" />
					</TouchableOpacity>
				) : null}
			</View>
			<View style={styles.tags}>
				{p.showKind ? (
					<View style={[styles.kind, { backgroundColor: KIND_TINT[p.kind] }]}>
						<MaterialIcons name={p.kind === "pickup" ? "login" : "logout"} size={12} color={color} />
						<Text style={[styles.kindText, { color }]}>{p.kind === "pickup" ? "Pick up" : "Drop off"}</Text>
					</View>
				) : null}
				{p.passed ? <Text style={styles.grey}>Passed</Text> : null}
				{p.pending ? <Text style={styles.pending}>Pending</Text> : null}
				{p.offRoute ? <Text style={styles.grey}>Off route</Text> : null}
				{p.note ? <Text style={[styles.note, p.alert && { color, fontWeight: "900" }]} numberOfLines={1}>{p.note}</Text> : null}
			</View>
			<View style={styles.placeRow}>
				<View style={[styles.dot, { backgroundColor: p.onMap ? color : "#D1D5DB" }]} />
				<Text style={styles.place} numberOfLines={1}>{p.place || "Place not set"}{p.onMap ? "" : " · not on the map"}</Text>
			</View>
		</TouchableOpacity>
	);
};

const shadow = { shadowColor: "#1E1B4B", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.12, shadowRadius: 6, elevation: 3 };

const styles = StyleSheet.create({
	card: { height: PASSENGER_CARD_HEIGHT, padding: 12, borderRadius: 18, backgroundColor: "#FFFFFF", borderWidth: 2, borderColor: "transparent", gap: 6, ...shadow },
	// Passed: a solid grey card, still easy to read.
	passed: { backgroundColor: "#F3F4F6" },
	flex: { flex: 1 },
	top: { flexDirection: "row", alignItems: "center", gap: 10 },
	number: { width: 24, height: 24, borderRadius: 12, alignItems: "center", justifyContent: "center" },
	numberText: { fontSize: 11, fontWeight: "900", color: "#FFFFFF" },
	name: { flexShrink: 1, fontSize: 15, fontWeight: "700", color: "#1E1B4B" },
	mobile: { marginTop: 1, fontSize: 13, color: "#4B5563" },
	call: { width: 38, height: 38, borderRadius: 19, backgroundColor: "#047857", alignItems: "center", justifyContent: "center" },
	tags: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 22 },
	kind: { flexDirection: "row", alignItems: "center", gap: 3, paddingHorizontal: 7, height: 22, borderRadius: 11 },
	kindText: { fontSize: 11, fontWeight: "800" },
	pending: { fontSize: 10, fontWeight: "800", color: "#92400E", backgroundColor: "#FEF3C7", borderRadius: 6, paddingHorizontal: 6, paddingVertical: 1, overflow: "hidden" },
	grey: { fontSize: 10, fontWeight: "800", color: "#4B5563", backgroundColor: "#E5E7EB", borderRadius: 6, paddingHorizontal: 6, paddingVertical: 1, overflow: "hidden" },
	note: { flexShrink: 1, fontSize: 12, fontWeight: "700", color: "#1E1B4B" },
	placeRow: { flexDirection: "row", alignItems: "center", gap: 6 },
	dot: { width: 10, height: 10, borderRadius: 5 },
	place: { flex: 1, fontSize: 12, color: "#6B7280" },
});
