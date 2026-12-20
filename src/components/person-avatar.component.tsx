import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Image } from "expo-image";
import { BASE_URL } from "../config";

// Same colour for the same person every time.
const AVATAR_COLORS = ["#4F46E5", "#0E7490", "#047857", "#B45309", "#BE185D", "#6D28D9", "#1D4ED8", "#B91C1C"];

const avatarColor = (key: string): string => {
	let hash = 0;
	for (let i = 0; i < key.length; i++) hash = (hash * 31 + key.charCodeAt(i)) | 0;
	return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
};

const initials = (name: string): string =>
	(name || "?").trim().split(/\s+/).slice(0, 2).map(part => part[0]?.toUpperCase() || "").join("") || "?";

// A user's profile photo, falling back to their initials when there is none.
export const PersonAvatar = ({ name, mobileNumber, size = 48 }: { name?: string; mobileNumber?: string; size?: number }): React.ReactElement => {
	const [failed, setFailed] = useState(false);
	const url = mobileNumber ? BASE_URL + "/users/" + mobileNumber + "/profile-photo.jpg" : "";
	return (
		<View style={[
			styles.avatar,
			{ width: size, height: size, borderRadius: size / 2, backgroundColor: avatarColor(mobileNumber || name || "") },
		]}>
			<Text style={[styles.text, { fontSize: Math.round(size * 0.36) }]}>{initials(name || "")}</Text>
			{!!url && !failed && (
				<Image source={url} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} onError={() => setFailed(true)} />
			)}
		</View>
	);
};

const styles = StyleSheet.create({
	avatar: {
		alignItems: "center",
		justifyContent: "center",
		overflow: "hidden",
	},
	text: {
		color: "#FFFFFF",
		fontWeight: "800",
	},
});
