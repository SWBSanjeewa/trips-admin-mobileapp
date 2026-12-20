import React, { useCallback, useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useStore } from "mobx-store-provider";

import AppStore from "../../../../store/AppStore";
import { Account, fetchAccount, formatMoney } from "../../../../services/account";

/** The user's balance on the Profile page; opens the Account page. */
export const BalanceCard = ({ onPress }: { onPress: () => void }): React.ReactElement => {
	const appStore = useStore(AppStore);
	const [account, setAccount] = useState<Account | null>(null);
	const [failed, setFailed] = useState(false);

	// Again after coming back from a top-up.
	useFocusEffect(useCallback(() => {
		let active = true;
		fetchAccount(appStore.user.accessToken)
			.then((data) => { if (active) { setAccount(data); setFailed(false); } })
			.catch((err) => { console.log(err); if (active) setFailed(true); });
		return () => { active = false; };
	}, []));

	// An old balance isn't shown as the current one.
	const balance = failed ? "Not available" : account ? formatMoney(account.balance, account.currency) : "…";

	return (
		<TouchableOpacity style={styles.card} onPress={onPress} activeOpacity={0.8} accessibilityRole="button" accessibilityLabel={`Account balance ${balance}`}>
			<View style={styles.icon}>
				<MaterialIcons name="account-balance-wallet" size={22} color="#047857" />
			</View>
			<View style={styles.texts}>
				<Text style={styles.label}>Account balance{account?.topUp.sandbox && account.topUp.enabled && !failed ? " (test)" : ""}</Text>
				<Text style={[styles.balance, failed && styles.unavailable]} numberOfLines={1} adjustsFontSizeToFit>{balance}</Text>
			</View>
			<View style={styles.topUp}>
				<MaterialIcons name="add" size={16} color="#FFFFFF" />
				<Text style={styles.topUpText}>Top up</Text>
			</View>
		</TouchableOpacity>
	);
};

const styles = StyleSheet.create({
	card: {
		flexDirection: "row",
		alignItems: "center",
		marginHorizontal: 14,
		marginTop: 14,
		padding: 16,
		borderRadius: 18,
		backgroundColor: "#FFFFFF",
		shadowColor: "#312E81",
		shadowOffset: { width: 0, height: 4 },
		shadowOpacity: 0.08,
		shadowRadius: 10,
		elevation: 2,
	},
	icon: { width: 44, height: 44, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: "#D1FAE5" },
	texts: { flex: 1, marginHorizontal: 12 },
	label: { fontSize: 12, color: "#6B7280" },
	balance: { marginTop: 2, fontSize: 20, fontWeight: "800", color: "#1E1B4B" },
	unavailable: { fontSize: 15, fontWeight: "600", color: "#6B7280" },
	topUp: { flexDirection: "row", alignItems: "center", minHeight: 38, paddingHorizontal: 12, borderRadius: 12, backgroundColor: "#4F46E5" },
	topUpText: { marginLeft: 3, fontSize: 14, fontWeight: "700", color: "#FFFFFF" },
});
