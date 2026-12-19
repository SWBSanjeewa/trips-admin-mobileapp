import React, { useCallback, useState } from "react";
import { ActivityIndicator, Alert, FlatList, RefreshControl, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { observer } from "mobx-react";
import { useStore } from "mobx-store-provider";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import axios from "axios";
import { format, isToday, isYesterday } from "date-fns";

import AppStore from "../../../../store/AppStore";

const PRIMARY = "#4F46E5";

const client = axios.create({ baseURL: "https://routes.lk:7007", timeout: 15000 });

type UserNotification = { _id: string; title: string; message?: string; read: boolean; createdAt: string };

const formatWhen = (value: string): string => {
	const date = new Date(value);
	if (isNaN(date.getTime())) return "";
	if (isToday(date)) return format(date, "h:mm a");
	if (isYesterday(date)) return `Yesterday, ${format(date, "h:mm a")}`;
	return format(date, "d MMM yyyy, h:mm a");
};

/** The signed-in user's notifications, newest first; tapping one marks it as read. */
const Notifications = (): React.ReactElement => {

	const appStore = useStore(AppStore);

	const [notifications, setNotifications] = useState<UserNotification[]>([]);
	const [loading, setLoading] = useState(true);
	const [refreshing, setRefreshing] = useState(false);
	const [error, setError] = useState("");

	const headers = () => ({ Accept: "application/json", token: appStore.user.accessToken });

	const load = useCallback(async () => {
		try {
			const response = await client.get("/notifications", { headers: headers() });
			if (!Array.isArray(response.data?.notifications)) throw new Error("Unexpected reply");
			setNotifications(response.data.notifications);
			setError("");
		} catch (err: any) {
			console.log("Could not load notifications", err);
			setError(err?.response?.status === 401
				? "Please sign in again to see your notifications."
				: "Couldn't load your notifications. Tap to try again.");
		} finally {
			setLoading(false);
		}
	}, []);

	useFocusEffect(useCallback(() => {
		load();
	}, [load]));

	const onRefresh = async () => {
		setRefreshing(true);
		await load();
		setRefreshing(false);
	};

	// Marks one notification as read, or all of them when no id is given.
	const markRead = async (id?: string) => {
		try {
			await client.put(id ? `/notifications/${id}/read` : "/notifications/read", {}, { headers: headers() });
			setNotifications((current) => current.map((n) => (!id || n._id === id ? { ...n, read: true } : n)));
		} catch (err) {
			console.log("Could not mark as read", err);
			Alert.alert("Not saved", "Couldn't mark as read. Please try again.");
		}
	};

	const unread = notifications.filter((n) => !n.read).length;

	const renderItem = ({ item }: { item: UserNotification }) => (
		<TouchableOpacity
			style={[styles.card, !item.read && styles.cardUnread]}
			onPress={() => markRead(item._id)}
			disabled={item.read}
			activeOpacity={0.8}
			accessibilityRole="button"
			accessibilityLabel={`${item.read ? "" : "Unread. "}${item.title}. ${item.message || ""} ${formatWhen(item.createdAt)}`}
			accessibilityHint={item.read ? undefined : "Marks it as read"}>
			<View style={[styles.icon, item.read && styles.iconRead]}>
				<MaterialIcons name={item.read ? "notifications-none" : "notifications"} size={20} color={item.read ? "#9CA3AF" : PRIMARY} />
			</View>
			<View style={styles.body}>
				<Text style={[styles.title, item.read && styles.titleRead]}>{item.title}</Text>
				{item.message ? <Text style={styles.message}>{item.message}</Text> : null}
				<Text style={styles.when}>{formatWhen(item.createdAt)}</Text>
			</View>
			{item.read ? null : <View style={styles.unreadDot} />}
		</TouchableOpacity>
	);

	if (loading) {
		return (
			<View style={styles.center}>
				<ActivityIndicator size="large" color={PRIMARY} />
			</View>
		);
	}

	return (
		<FlatList
			style={styles.screen}
			contentContainerStyle={styles.content}
			data={notifications}
			keyExtractor={(item) => item._id}
			renderItem={renderItem}
			refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={PRIMARY} />}
			ListHeaderComponent={
				<>
					{error ? (
						<TouchableOpacity style={styles.errorBanner} onPress={onRefresh} activeOpacity={0.8} accessibilityRole="button">
							<MaterialIcons name="cloud-off" size={18} color="#DC2626" />
							<Text style={styles.errorText}>{error}</Text>
						</TouchableOpacity>
					) : null}
					{unread > 0 ? (
						<View style={styles.toolbar}>
							<Text style={styles.unreadCount}>{unread} UNREAD</Text>
							<TouchableOpacity onPress={() => markRead()} hitSlop={8} activeOpacity={0.7} accessibilityRole="button">
								<Text style={styles.markAll}>Mark all as read</Text>
							</TouchableOpacity>
						</View>
					) : null}
				</>
			}
			ListEmptyComponent={error ? null : (
				<View style={styles.empty}>
					<View style={styles.emptyIcon}>
						<MaterialIcons name="notifications-none" size={36} color={PRIMARY} />
					</View>
					<Text style={styles.emptyTitle}>No notifications yet</Text>
					<Text style={styles.emptyText}>New notifications will show up here.</Text>
				</View>
			)}
		/>
	);
};

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: "#F5F7FF" },
	content: { flexGrow: 1, padding: 16, paddingTop: 8, paddingBottom: 32 },
	center: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: "#F5F7FF" },

	errorBanner: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 12, backgroundColor: "#FEF2F2", borderColor: "#FECACA", borderWidth: 1, borderRadius: 14, padding: 12 },
	errorText: { flex: 1, fontSize: 13, fontWeight: "600", color: "#DC2626" },

	toolbar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginHorizontal: 4, marginBottom: 10 },
	unreadCount: { fontSize: 12, fontWeight: "700", color: "#6B7280", letterSpacing: 0.8 },
	markAll: { fontSize: 13, fontWeight: "700", color: PRIMARY },

	card: {
		flexDirection: "row", alignItems: "flex-start", marginBottom: 10, backgroundColor: "#fff", borderRadius: 18, padding: 16,
		borderWidth: 1, borderColor: "#fff",
		shadowColor: "#312E81", shadowOpacity: 0.08, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 3,
	},
	cardUnread: { borderColor: "#C7D2FE" },
	icon: { width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center", marginRight: 12, backgroundColor: "#EEF2FF" },
	iconRead: { backgroundColor: "#F3F4F6" },
	body: { flex: 1 },
	title: { fontSize: 15, fontWeight: "800", color: "#1E1B4B" },
	titleRead: { fontWeight: "600", color: "#4B5563" },
	message: { marginTop: 3, fontSize: 14, lineHeight: 20, color: "#4B5563" },
	when: { marginTop: 6, fontSize: 12, color: "#6B7280" },
	unreadDot: { width: 9, height: 9, borderRadius: 5, marginLeft: 8, marginTop: 6, backgroundColor: PRIMARY },

	empty: { flex: 1, alignItems: "center", justifyContent: "center", paddingBottom: 80 },
	emptyIcon: { width: 72, height: 72, borderRadius: 24, alignItems: "center", justifyContent: "center", backgroundColor: "#E0E7FF" },
	emptyTitle: { marginTop: 16, fontSize: 17, fontWeight: "800", color: "#1E1B4B" },
	emptyText: { marginTop: 4, fontSize: 14, color: "#6B7280" },
});

export default observer(Notifications);
