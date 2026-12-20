import React from "react";
import { StyleSheet, Text, View } from "react-native";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";

/** A tour's stops on one flowing line, "Colombo → Kandy → Ella", with the first and last in bold. */
export const RouteLine = ({ places }: { places: { place?: string }[] }): React.ReactElement | null => (
	places.length ? (
		<View style={styles.row}>
			<MaterialIcons name="route" size={16} color="#4F46E5" style={styles.icon} />
			<Text style={styles.text}>
				{places.map((stopping, i) => (
					<Text key={"stop_" + i}>
						{i > 0 && <Text style={styles.arrow}>  →  </Text>}
						<Text style={i === 0 || i === places.length - 1 ? styles.endpoint : undefined}>{stopping.place}</Text>
					</Text>
				))}
			</Text>
		</View>
	) : null
);

const styles = StyleSheet.create({
	row: { flexDirection: "row", alignItems: "flex-start" },
	icon: { marginTop: 1 },
	text: { flex: 1, marginLeft: 8, fontSize: 14, lineHeight: 20, color: "#6B7280" },
	endpoint: { color: "#1F2937", fontWeight: "700" },
	arrow: { color: "#A5B4FC", fontWeight: "700" },
});
