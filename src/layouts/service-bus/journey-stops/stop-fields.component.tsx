import React, { useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import DateTimePickerModal from "react-native-modal-datetime-picker";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { format } from "date-fns";

import { toDate } from "./stop-time";

type Props = {
	place?: string;
	latitude?: number;
	longitude?: number;
	time: string;
	/** Where the time picker opens when the stop has no time yet. */
	suggestedTime?: string;
	showErrors: boolean;
	onLocationPress: () => void;
	onTimeChange: (time: string) => void;
};

/** The location and time rows shared by the Add and Edit Stopping pages. */
export const StopFields = ({ place, latitude, longitude, time, suggestedTime, showErrors, onLocationPress, onTimeChange }: Props): React.ReactElement => {

	const [pickerVisible, setPickerVisible] = useState(false);
	const hasPosition = !!Number(latitude) && !!Number(longitude);

	const onTimeConfirm = (date: Date) => {
		setPickerVisible(false);
		onTimeChange(format(date, "hh:mm a"));
	};

	return (
		<View style={styles.card}>
			<TouchableOpacity style={styles.row} activeOpacity={0.7} onPress={onLocationPress} accessibilityRole="button" accessibilityLabel={`Location, ${place || "not set"}`}>
				<View style={[styles.tile, { backgroundColor: "#EEF2FF" }]}>
					<MaterialIcons name="place" size={20} color="#4F46E5" />
				</View>
				<View style={styles.rowBody}>
					<Text style={styles.label}>Location</Text>
					<Text style={[styles.value, !place && styles.placeholder]} numberOfLines={2}>{place || "Choose on the map"}</Text>
					{showErrors && !place ? (
						<Text style={styles.error}>Choose a location</Text>
					) : place && !hasPosition ? (
						<Text style={styles.warn}>Not placed on the map yet</Text>
					) : null}
				</View>
				<MaterialIcons name="chevron-right" size={22} color="#9CA3AF" />
			</TouchableOpacity>
			<View style={styles.divider} />
			<TouchableOpacity style={styles.row} activeOpacity={0.7} onPress={() => setPickerVisible(true)} accessibilityRole="button" accessibilityLabel={`Time, ${time || "not set"}`}>
				<View style={[styles.tile, { backgroundColor: "#FEF3C7" }]}>
					<MaterialIcons name="schedule" size={20} color="#B45309" />
				</View>
				<View style={styles.rowBody}>
					<Text style={styles.label}>Time</Text>
					<Text style={[styles.value, !time && styles.placeholder]}>{time || "Choose a time"}</Text>
					{showErrors && !time ? <Text style={styles.error}>Choose a time</Text> : null}
				</View>
				<MaterialIcons name="chevron-right" size={22} color="#9CA3AF" />
			</TouchableOpacity>

			<DateTimePickerModal
				isVisible={pickerVisible}
				date={toDate(time || suggestedTime)}
				mode="time"
				onConfirm={onTimeConfirm}
				onCancel={() => setPickerVisible(false)} />
		</View>
	);
};

const styles = StyleSheet.create({
	card: {
		backgroundColor: "#fff", borderRadius: 18, paddingHorizontal: 14, paddingVertical: 4,
		shadowColor: "#312E81", shadowOpacity: 0.08, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 3,
	},
	row: { flexDirection: "row", alignItems: "center", minHeight: 60, paddingVertical: 10 },
	tile: { width: 36, height: 36, borderRadius: 10, alignItems: "center", justifyContent: "center" },
	rowBody: { flex: 1, marginHorizontal: 12 },
	label: { fontSize: 12, color: "#6B7280", marginBottom: 1 },
	value: { fontSize: 15, fontWeight: "700", color: "#1E1B4B" },
	placeholder: { fontWeight: "500", color: "#9CA3AF" },
	error: { fontSize: 12, fontWeight: "600", color: "#DC2626", marginTop: 2 },
	warn: { fontSize: 12, fontWeight: "600", color: "#B45309", marginTop: 2 },
	divider: { height: StyleSheet.hairlineWidth, backgroundColor: "#E5E7EB", marginLeft: 48 },
});
