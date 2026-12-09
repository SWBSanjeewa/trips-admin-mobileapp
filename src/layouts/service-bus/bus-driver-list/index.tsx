import { TopNavigation, TopNavigationAction } from "@ui-kitten/components";
import React from "react";
import { useRoute } from "@react-navigation/native";
import { StyleSheet, View, ScrollView, Text as RNText, TouchableOpacity, Linking } from "react-native";
import AppStore from "../../../store/AppStore";
import { observer } from "mobx-react";
import { useStore } from "mobx-store-provider";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { SafeAreaLayout } from "../../../components/safe-area-layout.component";
import { PlusOutlineIcon } from "../../../components/icons";
import { BackButton } from "../../../components/back-button.component";
import { PersonAvatar } from "../../../components/person-avatar.component";

const PRIMARY = "#4F46E5";

const BusDriversList = ({ navigation }): React.ReactElement => {

	const route = useRoute<any>();
	const readOnly = !!route.params?.readOnly;

	const appStore = useStore(AppStore);
	const drivers: any[] = appStore.bus.drivers.slice();

	const renderBackAction = (): React.ReactElement => (
		<BackButton onPress={navigation.goBack} />
	);

	const onAddPress = (): void => {
		navigation.navigate("BusDriversAdd");
	};

	const renderAddAction = (): React.ReactElement => (
		<TopNavigationAction icon={PlusOutlineIcon} onPress={onAddPress} />
	);

	const onCallPress = (number: string) => {
		Linking.openURL("tel:" + number).catch(() => {});
	};

	const onMessagePress = (number: string) => {
		Linking.openURL("sms:" + number).catch(() => {});
	};

	const renderItem = (info: any, index: number): React.ReactElement => (
		<View key={info.mobileNumber || "driver_" + index} style={styles.card}>
			<PersonAvatar name={info.name} mobileNumber={info.mobileNumber} size={52} />
			<View style={styles.cardBody}>
				<View style={styles.nameRow}>
					<RNText style={styles.name} numberOfLines={1}>{info.name || "Unnamed driver"}</RNText>
				</View>
				<View style={styles.roleRow}>
					<MaterialIcons name="badge" size={13} color="#B45309" />
					<RNText style={styles.role}>Driver</RNText>
					{!!info.mobileNumber && <RNText style={styles.phone}> · {info.mobileNumber}</RNText>}
				</View>
			</View>
			{!!info.mobileNumber && (
				<View style={styles.actions}>
					<TouchableOpacity
						style={[styles.actionButton, styles.messageButton]}
						onPress={() => onMessagePress(info.mobileNumber)}
						hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
						accessibilityRole="button"
						accessibilityLabel={`Message ${info.name}`}>
						<MaterialIcons name="chat-bubble-outline" size={17} color={PRIMARY} />
					</TouchableOpacity>
					<TouchableOpacity
						style={[styles.actionButton, styles.callButton]}
						onPress={() => onCallPress(info.mobileNumber)}
						hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
						accessibilityRole="button"
						accessibilityLabel={`Call ${info.name}`}>
						<MaterialIcons name="call" size={17} color="#047857" />
					</TouchableOpacity>
				</View>
			)}
		</View>
	);

	return (
		<SafeAreaLayout style={styles.screen} insets="top">
			<TopNavigation
				title={props => (
					<RNText {...props} style={{fontWeight: "500", fontSize: 18}}>Bus Drivers</RNText>
				)}
				accessoryLeft={renderBackAction}
				accessoryRight={readOnly ? undefined : renderAddAction} />

			<ScrollView style={styles.screen} contentContainerStyle={styles.content}>
				{/* Summary */}
				<View style={styles.summary}>
					<View style={styles.summaryIcon}>
						<MaterialIcons name="badge" size={22} color="#B45309" />
					</View>
					<View style={{ flex: 1 }}>
						<RNText style={styles.summaryValue}>{drivers.length} {drivers.length === 1 ? "driver" : "drivers"}</RNText>
						{!!appStore.bus.title && <RNText style={styles.summaryLabel} numberOfLines={1}>{appStore.bus.title}</RNText>}
					</View>
					{!!appStore.bus.registrationNumber && (
						<View style={styles.plate}>
							<RNText style={styles.plateText}>{appStore.bus.registrationNumber}</RNText>
						</View>
					)}
				</View>

				{drivers.map(renderItem)}

				{drivers.length === 0 && (
					<View style={styles.emptyState}>
						<View style={styles.emptyIcon}>
							<MaterialIcons name="badge" size={40} color="#B45309" />
						</View>
						<RNText style={styles.emptyTitle}>No drivers yet</RNText>
						<RNText style={styles.emptySubtitle}>
							{readOnly ? "Drivers assigned to this bus will show here." : "Add a driver so passengers know who's driving."}
						</RNText>
						{!readOnly && (
							<TouchableOpacity style={styles.emptyButton} onPress={onAddPress} activeOpacity={0.85} accessibilityRole="button">
								<MaterialIcons name="person-add-alt-1" size={18} color="#FFFFFF" />
								<RNText style={styles.emptyButtonText}>Add Driver</RNText>
							</TouchableOpacity>
						)}
					</View>
				)}
			</ScrollView>
		</SafeAreaLayout>
	);
};

const styles = StyleSheet.create({
	screen: {
		flex: 1,
		backgroundColor: "#F5F7FF",
	},
	content: {
		padding: 14,
		paddingBottom: 32,
	},

	// Summary
	summary: {
		flexDirection: "row",
		alignItems: "center",
		backgroundColor: "#FFFFFF",
		borderRadius: 18,
		padding: 14,
		marginBottom: 4,
		shadowColor: "#312E81",
		shadowOffset: { width: 0, height: 4 },
		shadowOpacity: 0.08,
		shadowRadius: 10,
		elevation: 3,
	},
	summaryIcon: {
		width: 44,
		height: 44,
		borderRadius: 14,
		backgroundColor: "#FEF3C7",
		alignItems: "center",
		justifyContent: "center",
		marginRight: 12,
	},
	summaryValue: {
		fontSize: 17,
		fontWeight: "800",
		color: "#1E1B4B",
	},
	summaryLabel: {
		fontSize: 13,
		color: "#6B7280",
		marginTop: 1,
	},
	plate: {
		backgroundColor: "#FDE047",
		borderColor: "#1F2937",
		borderWidth: 1.5,
		borderRadius: 6,
		paddingVertical: 3,
		paddingHorizontal: 8,
		marginLeft: 8,
	},
	plateText: {
		color: "#111827",
		fontSize: 12,
		fontWeight: "800",
		letterSpacing: 0.8,
	},

	// Driver card
	card: {
		flexDirection: "row",
		alignItems: "center",
		backgroundColor: "#FFFFFF",
		borderRadius: 18,
		padding: 14,
		marginTop: 10,
		shadowColor: "#312E81",
		shadowOffset: { width: 0, height: 4 },
		shadowOpacity: 0.08,
		shadowRadius: 10,
		elevation: 3,
	},
	cardBody: {
		flex: 1,
		marginLeft: 12,
	},
	nameRow: {
		flexDirection: "row",
		alignItems: "center",
	},
	name: {
		flexShrink: 1,
		fontSize: 16,
		fontWeight: "800",
		color: "#111827",
	},
	roleRow: {
		flexDirection: "row",
		alignItems: "center",
		marginTop: 3,
	},
	role: {
		marginLeft: 4,
		fontSize: 13,
		fontWeight: "700",
		color: "#B45309",
	},
	phone: {
		flexShrink: 1,
		fontSize: 13,
		color: "#6B7280",
		letterSpacing: 0.3,
	},
	actions: {
		flexDirection: "row",
		marginLeft: 8,
	},
	actionButton: {
		width: 38,
		height: 38,
		borderRadius: 19,
		borderWidth: 1,
		alignItems: "center",
		justifyContent: "center",
		marginLeft: 8,
	},
	messageButton: {
		backgroundColor: "#EEF2FF",
		borderColor: "#C7D2FE",
	},
	callButton: {
		backgroundColor: "#ECFDF5",
		borderColor: "#A7F3D0",
	},

	// Empty
	emptyState: {
		alignItems: "center",
		paddingVertical: 50,
		paddingHorizontal: 30,
	},
	emptyIcon: {
		width: 80,
		height: 80,
		borderRadius: 40,
		backgroundColor: "#FEF3C7",
		alignItems: "center",
		justifyContent: "center",
		marginBottom: 16,
	},
	emptyTitle: {
		fontSize: 18,
		fontWeight: "800",
		color: "#1E1B4B",
	},
	emptySubtitle: {
		marginTop: 6,
		fontSize: 14,
		color: "#6B7280",
		textAlign: "center",
	},
	emptyButton: {
		flexDirection: "row",
		alignItems: "center",
		backgroundColor: PRIMARY,
		paddingVertical: 11,
		paddingHorizontal: 18,
		borderRadius: 12,
		marginTop: 18,
	},
	emptyButtonText: {
		color: "#FFFFFF",
		fontSize: 15,
		fontWeight: "700",
		marginLeft: 6,
	},
});

export default observer(BusDriversList);
