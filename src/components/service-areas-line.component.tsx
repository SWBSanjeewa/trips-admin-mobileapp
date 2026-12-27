import React from "react";
import { StyleSheet, Text, View } from "react-native";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";

type Area = { place?: string };

/** "Galle, Matara +2": the first places of a list of service areas. */
export const serviceAreasText = (areas: Area[] = [], shown = 2): string => {
	const places = areas.map((a) => (a?.place || "").trim()).filter(Boolean);
	return places.length <= shown ? places.join(", ") : `${places.slice(0, shown).join(", ")} +${places.length - shown}`;
};

type Props = {
	areas?: Area[];
	/** Put before the places, e.g. "Service" or "Vehicle". */
	label?: string;
	/** Shown when there are none; nothing is shown when left out. */
	emptyText?: string;
	shown?: number;
	style?: any;
};

/** A one-line list of service areas, with a place pin. */
export const ServiceAreasLine = ({ areas = [], label, emptyText, shown = 2, style }: Props): React.ReactElement | null => {
	const text = serviceAreasText(areas, shown);
	if (!text && !emptyText) return null;
	return (
		<View style={[styles.row, style]} accessible accessibilityLabel={`${label ? label + " service areas" : "Service areas"}: ${text || emptyText}`}>
			<MaterialIcons name="place" size={13} color={text ? "#047857" : "#9CA3AF"} />
			{!!label && <Text style={styles.label}>{label}:</Text>}
			<Text style={[styles.text, !text && styles.empty]} numberOfLines={1}>{text || emptyText}</Text>
		</View>
	);
};

const styles = StyleSheet.create({
	row: { flexDirection: "row", alignItems: "center", gap: 3, marginTop: 3 },
	label: { fontSize: 12, fontWeight: "700", color: "#065F46" },
	text: { flexShrink: 1, fontSize: 12, color: "#047857" },
	empty: { color: "#9CA3AF" },
});
