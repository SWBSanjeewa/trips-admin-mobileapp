import React from "react";
import { StyleSheet, Text, View } from "react-native";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";

// The passenger's answer to being added to the bus.
export const STATUS_BADGES: Record<string, { text: string; icon: keyof typeof MaterialIcons.glyphMap; color: string; background: string }> = {
	PENDING: { text: "Pending", icon: "schedule", color: "#B45309", background: "#FEF3C7" },
	ACCEPTED: { text: "Accepted", icon: "check-circle", color: "#047857", background: "#D1FAE5" },
	REJECTED: { text: "Rejected", icon: "cancel", color: "#DC2626", background: "#FEE2E2" },
	UNSUBSCRIBE: { text: "Unsubscribed", icon: "remove-circle", color: "#4B5563", background: "#F3F4F6" },
};

// Shows nothing when the passenger has no status.
export const PassengerStatusBadge = ({ status }: { status?: string }): React.ReactElement | null => {
	const badge = STATUS_BADGES[status || ""];
	if (!badge) return null;
	return (
		<View style={[styles.badge, { backgroundColor: badge.background }]}>
			<MaterialIcons name={badge.icon} size={12} color={badge.color} />
			<Text style={[styles.text, { color: badge.color }]}>{badge.text}</Text>
		</View>
	);
};

const styles = StyleSheet.create({
	badge: {
		flexDirection: "row",
		alignItems: "center",
		alignSelf: "flex-start",
		gap: 4,
		marginTop: 5,
		borderRadius: 999,
		paddingVertical: 2,
		paddingHorizontal: 8,
	},
	text: {
		fontSize: 11,
		fontWeight: "700",
	},
});
