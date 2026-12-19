import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";

const PRIMARY = "#4F46E5";

// Running days are stored as "2,3,4,5,6" with 1 = Sunday.
const WEEKDAY_LETTERS = ["S", "M", "T", "W", "T", "F", "S"];
const WEEKDAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export const parseDays = (value?: string | null): number[] =>
	(value || "").split(",").map(d => parseInt(d, 10)).filter(d => d >= 1 && d <= 7);

export type Place = { id: string; name?: string | null; latitude?: number | null; longitude?: number | null };

type JourneyCardProps = {
	title: string;
	icon: keyof typeof MaterialIcons.glyphMap;
	color: string;
	background: string;
	pickup: Place;
	dropOff: Place;
	days: number[];
	onPlacePress: (place: Place) => void;
	// Set on the edit page: places can be chosen and days switched on and off.
	onDaysChange?: (days: number[]) => void;
	// Shown at the right of the title, e.g. whether the last change is saved.
	accessory?: React.ReactNode;
};

const PlaceRow = ({ label, place, color, last, editable, onPress }: { label: string; place: Place; color: string; last?: boolean; editable?: boolean; onPress: (place: Place) => void }): React.ReactElement => {
	const canPress = editable || (!!place.name && !!place.latitude && !!place.longitude);
	const emptyText = editable ? `Choose ${label.toLowerCase()} place` : "Not set yet";
	return (
		<TouchableOpacity
			style={styles.placeRow}
			activeOpacity={0.7}
			disabled={!canPress}
			onPress={() => onPress(place)}
			accessibilityRole={canPress ? "button" : "text"}
			accessibilityLabel={`${label}, ${place.name || "not set yet"}`}
			accessibilityHint={editable ? "Opens the map to choose a place" : canPress ? "Shows this place on the map" : undefined}>
			<View style={styles.track}>
				<View style={[styles.trackLine, last ? styles.trackLineEnd : styles.trackLineStart]} />
				<View style={[styles.trackDot, { borderColor: color }, last && { backgroundColor: color }]} />
			</View>
			<View style={styles.placeInfo}>
				<Text style={styles.placeLabel}>{label}</Text>
				<Text style={[styles.placeName, !place.name && (editable ? styles.choose : styles.notSet)]} numberOfLines={2}>{place.name || emptyText}</Text>
			</View>
			{canPress ? <MaterialIcons name={!editable ? "map" : place.name ? "edit-location-alt" : "add-location-alt"} size={20} color={PRIMARY} /> : null}
		</TouchableOpacity>
	);
};

export const JourneyCard = ({ title, icon, color, background, pickup, dropOff, days, onPlacePress, onDaysChange, accessory }: JourneyCardProps): React.ReactElement => (
	<View style={styles.card}>
		<View style={styles.cardHeader}>
			<View style={[styles.cardIcon, { backgroundColor: background }]}>
				<MaterialIcons name={icon} size={20} color={color} />
			</View>
			<Text style={[styles.cardTitle, { flex: 1 }]}>{title}</Text>
			{accessory}
		</View>

		<PlaceRow label="Pickup" place={pickup} color={color} editable={!!onDaysChange} onPress={onPlacePress} />
		<PlaceRow label="Drop-off" place={dropOff} color={color} last editable={!!onDaysChange} onPress={onPlacePress} />

		<View style={styles.divider} />
		<Text style={styles.placeLabel}>Travel days</Text>
		<View
			style={styles.days}
			accessible={!onDaysChange}
			accessibilityLabel={onDaysChange ? undefined : `Travels ${WEEKDAY_NAMES.filter((_, i) => days.includes(i + 1)).join(", ") || "no days"}`}>
			{WEEKDAY_LETTERS.map((letter, i) => {
				const active = days.includes(i + 1);
				return (
					<TouchableOpacity
						key={WEEKDAY_NAMES[i]}
						style={[styles.day, onDaysChange && styles.dayEditable, active && { backgroundColor: onDaysChange ? color : background }]}
						activeOpacity={0.7}
						hitSlop={4}
						disabled={!onDaysChange}
						onPress={() => onDaysChange?.(active ? days.filter(d => d !== i + 1) : [...days, i + 1].sort())}
						accessibilityRole="checkbox"
						accessibilityState={{ checked: active }}
						accessibilityLabel={WEEKDAY_NAMES[i]}>
						<Text style={[styles.dayText, active && { color: onDaysChange ? "#FFFFFF" : color, fontWeight: "700" }]}>{letter}</Text>
					</TouchableOpacity>
				);
			})}
		</View>
	</View>
);

const styles = StyleSheet.create({
	card: {
		backgroundColor: "#FFFFFF",
		borderRadius: 18,
		padding: 16,
		shadowColor: "#312E81",
		shadowOpacity: 0.08,
		shadowRadius: 10,
		shadowOffset: { width: 0, height: 4 },
		elevation: 3,
	},
	cardIcon: { width: 36, height: 36, borderRadius: 12, alignItems: "center", justifyContent: "center" },
	cardTitle: { fontSize: 16, fontWeight: "700", color: "#1E1B4B" },
	cardHeader: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 8 },
	placeRow: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 56 },
	track: { width: 36, alignSelf: "stretch", alignItems: "center", justifyContent: "center" },
	trackLine: { position: "absolute", width: 2, backgroundColor: "#E5E7EB" },
	trackLineStart: { top: "50%", bottom: 0 },
	trackLineEnd: { top: 0, bottom: "50%" },
	trackDot: { width: 14, height: 14, borderRadius: 7, borderWidth: 3, backgroundColor: "#FFFFFF" },
	placeInfo: { flex: 1, paddingVertical: 8 },
	placeLabel: { fontSize: 12, fontWeight: "600", color: "#6B7280" },
	placeName: { fontSize: 15, fontWeight: "600", color: "#1E1B4B", marginTop: 2 },
	notSet: { fontWeight: "400", color: "#6B7280" },
	divider: { height: 1, backgroundColor: "#EEF0F6", marginTop: 8, marginBottom: 12 },
	days: { flexDirection: "row", justifyContent: "space-between", marginTop: 8 },
	day: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", backgroundColor: "#F3F4F6" },
	dayText: { fontSize: 13, fontWeight: "500", color: "#6B7280" },
	choose: { color: PRIMARY },
	dayEditable: { width: 38, height: 38, borderRadius: 19 },
});
