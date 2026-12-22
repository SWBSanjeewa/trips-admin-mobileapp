import React, { useCallback, useRef, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useStore } from "mobx-store-provider";
import { format } from "date-fns";

import AppStore from "../../../store/AppStore";
import { Account, AccountTransaction, fetchAccount, formatMoney, TransactionStatus } from "../../../services/account";

const PRIMARY = "#4F46E5";

// Card top-ups from before bank transfers, by status.
const STATUS: Record<TransactionStatus, { label: string; color: string; bg: string; icon: any }> = {
	STARTED: { label: "Not paid", color: "#6B7280", bg: "#F3F4F6", icon: "schedule" },
	PENDING: { label: "Waiting for confirmation", color: "#B45309", bg: "#FEF3C7", icon: "schedule" },
	PAID: { label: "Paid", color: "#047857", bg: "#D1FAE5", icon: "add" },
	FAILED: { label: "Failed", color: "#DC2626", bg: "#FEE2E2", icon: "close" },
	CANCELLED: { label: "Cancelled", color: "#6B7280", bg: "#F3F4F6", icon: "close" },
	CHARGEDBACK: { label: "Returned to the card", color: "#DC2626", bg: "#FEE2E2", icon: "undo" },
};

const TOUR_PAYMENT = { label: "Paid from balance", color: "#1E1B4B", bg: "#EEF2FF", icon: "remove" as any };
const BANK_TRANSFER = { label: "Added", color: "#047857", bg: "#D1FAE5", icon: "account-balance" as any };
const REVERSAL = { label: "Corrected", color: "#DC2626", bg: "#FEE2E2", icon: "undo" as any };
const TOUR_REFUND = { label: "Returned", color: "#047857", bg: "#D1FAE5", icon: "undo" as any };

const errorMessage = (err: any): string => err?.response?.data?.message || "Please check your connection and try again.";

/** The user's balance, the way to top it up, and what went in and out. */
const AccountPage = (): React.ReactElement => {
	const appStore = useStore(AppStore);
	const navigation = useNavigation<any>();
	const insets = useSafeAreaInsets();

	const [account, setAccount] = useState<Account | null>(null);
	const [loadError, setLoadError] = useState("");
	const shown = useRef(false);

	const load = async () => {
		try {
			const data = await fetchAccount(appStore.user.accessToken);
			if (!shown.current) return;
			setAccount(data);
			setLoadError("");
		} catch (err) {
			console.log(err);
			if (shown.current) setLoadError(errorMessage(err));
		}
	};

	// Again after coming back from the top-up page.
	useFocusEffect(useCallback(() => {
		shown.current = true;
		load();
		return () => { shown.current = false; };
	}, []));

	if (!account) {
		return (
			<View style={styles.center}>
				{loadError ? (
					<>
						<MaterialIcons name="cloud-off" size={36} color="#9CA3AF" />
						<Text style={styles.centerTitle}>Could not load your account</Text>
						<Text style={styles.centerText}>{loadError}</Text>
						<TouchableOpacity style={styles.retryButton} onPress={() => { setLoadError(""); load(); }} accessibilityRole="button">
							<Text style={styles.retryText}>Try again</Text>
						</TouchableOpacity>
					</>
				) : <ActivityIndicator color={PRIMARY} />}
			</View>
		);
	}

	const renderTransaction = (item: AccountTransaction, index: number) => {
		const isRefund = item.type === "TourRefund";
		const isTransfer = item.type === "BankTransfer";
		const isReversal = item.type === "BankTransferReversal";
		// Money out.
		const isPayment = item.type === "TourPayment" || isReversal;
		const status = item.type === "TourPayment" ? TOUR_PAYMENT : isRefund ? TOUR_REFUND : isTransfer ? BANK_TRANSFER : isReversal ? REVERSAL : STATUS[item.status] || STATUS.PENDING;
		const title = item.type === "TourPayment" ? "Tour booking" : isRefund ? "Tour refund" : isTransfer ? "Bank transfer" : isReversal ? "Bank transfer correction"
			: `Top up${item.method ? ` · ${item.method}` : ""}`;
		return (
			<View key={item.id} style={[styles.row, index > 0 && styles.rowBorder]}>
				<View style={[styles.rowIcon, { backgroundColor: status.bg }]}>
					<MaterialIcons name={status.icon} size={18} color={status.color} />
				</View>
				<View style={styles.rowTexts}>
					<Text style={styles.rowTitle}>{title}</Text>
					{!!item.description && <Text style={styles.rowDate} numberOfLines={1}>{item.description}</Text>}
					<Text style={styles.rowDate}>{format(new Date(item.createdTime), "d MMM yyyy, h:mm a")}</Text>
				</View>
				<View style={styles.rowEnd}>
					<Text style={[styles.rowAmount, item.status !== "PAID" ? styles.rowAmountUnpaid : { color: isPayment ? "#1E1B4B" : "#047857" }]}>
						{item.status !== "PAID" ? "" : isPayment ? "- " : "+ "}{formatMoney(Math.abs(item.amount), item.currency)}
					</Text>
					<Text style={[styles.rowStatus, { color: status.color }]}>{status.label}</Text>
				</View>
			</View>
		);
	};

	return (
		<View style={styles.screen}>
			<ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}>
				<LinearGradient colors={["#4F46E5", "#7C3AED"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.balanceCard}>
					<Text style={styles.balanceLabel}>Current balance</Text>
					<Text style={styles.balance} numberOfLines={1} adjustsFontSizeToFit>{formatMoney(account.balance, account.currency)}</Text>
					{account.testMoney && <Text style={styles.testText}>Test money</Text>}
				</LinearGradient>

				{!!loadError && <Text style={styles.staleText}>This balance may be out of date. {loadError}</Text>}

				<TouchableOpacity style={styles.button} onPress={() => navigation.navigate("TopUp")} activeOpacity={0.85} accessibilityRole="button">
					<MaterialIcons name="account-balance" size={18} color="#FFFFFF" />
					<Text style={styles.buttonText}>Top up by bank transfer</Text>
				</TouchableOpacity>

				<View style={styles.card}>
					<Text style={styles.cardTitle}>History</Text>
					{account.transactions.length
						? account.transactions.map(renderTransaction)
						: <Text style={styles.cardText}>Nothing yet</Text>}
				</View>
			</ScrollView>
		</View>
	);
};

export default AccountPage;

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: "#F5F7FF" },
	content: { padding: 16 },
	center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 32, backgroundColor: "#F5F7FF" },
	centerTitle: { marginTop: 12, fontSize: 16, fontWeight: "700", color: "#1E1B4B" },
	centerText: { marginTop: 6, fontSize: 14, lineHeight: 20, color: "#6B7280", textAlign: "center" },
	retryButton: { marginTop: 16, paddingHorizontal: 20, paddingVertical: 12, borderRadius: 12, backgroundColor: "#EEF2FF" },
	retryText: { fontSize: 14, fontWeight: "700", color: PRIMARY },
	balanceCard: { borderRadius: 22, padding: 22, marginBottom: 16 },
	balanceLabel: { fontSize: 13, color: "#E0E7FF" },
	balance: { marginTop: 6, fontSize: 32, fontWeight: "800", color: "#FFFFFF" },
	testText: { marginTop: 8, fontSize: 12, fontWeight: "700", color: "#E0E7FF" },
	staleText: { marginBottom: 14, fontSize: 13, lineHeight: 18, color: "#B45309" },
	card: {
		backgroundColor: "#FFFFFF",
		borderRadius: 18,
		padding: 16,
		marginBottom: 16,
		shadowColor: "#312E81",
		shadowOffset: { width: 0, height: 4 },
		shadowOpacity: 0.08,
		shadowRadius: 12,
		elevation: 2,
	},
	cardTitle: { fontSize: 16, fontWeight: "700", color: "#1E1B4B" },
	cardText: { marginTop: 8, fontSize: 14, color: "#6B7280" },
	button: { flexDirection: "row", minHeight: 50, marginBottom: 16, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: PRIMARY },
	buttonText: { marginLeft: 8, fontSize: 16, fontWeight: "700", color: "#FFFFFF" },
	row: { flexDirection: "row", alignItems: "center", paddingVertical: 12 },
	rowBorder: { borderTopWidth: 1, borderTopColor: "#F3F4F6" },
	rowIcon: { width: 36, height: 36, borderRadius: 11, alignItems: "center", justifyContent: "center" },
	rowTexts: { flex: 1, marginHorizontal: 12 },
	rowTitle: { fontSize: 14, fontWeight: "600", color: "#1E1B4B" },
	rowDate: { marginTop: 2, fontSize: 12, color: "#6B7280" },
	rowEnd: { alignItems: "flex-end", maxWidth: "48%" },
	rowAmount: { fontSize: 14, fontWeight: "700" },
	rowAmountUnpaid: { color: "#6B7280" },
	rowStatus: { marginTop: 2, fontSize: 12, textAlign: "right" },
});
