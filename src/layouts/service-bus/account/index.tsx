import React, { useCallback, useRef, useState } from "react";
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { useFocusEffect, useNavigation, useRoute } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useStore } from "mobx-store-provider";
import { format } from "date-fns";

import AppStore from "../../../store/AppStore";
import { Account, AccountTransaction, fetchAccount, fetchTopUp, formatMoney, startTopUp, TransactionStatus } from "../../../services/account";

const PRIMARY = "#4F46E5";
const QUICK_AMOUNTS = [500, 1000, 2500, 5000];
// PayHere usually confirms within seconds of the customer coming back.
const CHECKS = 10;
const CHECK_EVERY_MS = 2000;

const STATUS: Record<TransactionStatus, { label: string; color: string; bg: string; icon: any }> = {
	STARTED: { label: "Not paid", color: "#6B7280", bg: "#F3F4F6", icon: "schedule" },
	PENDING: { label: "Waiting for confirmation", color: "#B45309", bg: "#FEF3C7", icon: "schedule" },
	PAID: { label: "Paid", color: "#047857", bg: "#D1FAE5", icon: "add" },
	FAILED: { label: "Failed", color: "#DC2626", bg: "#FEE2E2", icon: "close" },
	CANCELLED: { label: "Cancelled", color: "#6B7280", bg: "#F3F4F6", icon: "close" },
	CHARGEDBACK: { label: "Returned to the card", color: "#DC2626", bg: "#FEE2E2", icon: "undo" },
};

const TOUR_PAYMENT = { label: "Paid from balance", color: "#1E1B4B", bg: "#EEF2FF", icon: "remove" as any };
const TOUR_REFUND = { label: "Returned", color: "#047857", bg: "#D1FAE5", icon: "undo" as any };

const errorMessage = (err: any): string => err?.response?.data?.message || "Please check your connection and try again.";

/** The user's balance, topping it up by card, and what went in and out. */
const AccountPage = (): React.ReactElement => {
	const appStore = useStore(AppStore);
	const navigation = useNavigation<any>();
	const route = useRoute<any>();
	const insets = useSafeAreaInsets();

	const [account, setAccount] = useState<Account | null>(null);
	const [loadError, setLoadError] = useState("");
	const [amountText, setAmountText] = useState("1000");
	const [email, setEmail] = useState("");
	const emailEdited = useRef(false);
	const [formError, setFormError] = useState("");
	const [starting, setStarting] = useState(false);
	const [confirming, setConfirming] = useState(false);

	const shown = useRef(false);
	// The top-up whose payment page was opened and whose result isn't known yet.
	const openTopUp = useRef("");
	const returnedTopUp = useRef("");
	returnedTopUp.current = route.params?.returnedTopUp || "";

	const load = async () => {
		try {
			const data = await fetchAccount(appStore.user.accessToken);
			if (!shown.current) return;
			setAccount(data);
			setLoadError("");
			if (!emailEdited.current) setEmail(data.email || "");
		} catch (err) {
			console.log(err);
			if (shown.current) setLoadError(errorMessage(err));
		}
	};

	// After the payment page closes: what does the server say? Waits only when PayHere sent the customer back.
	const checkTopUp = async (id: string, wait: boolean) => {
		let topUp: AccountTransaction | null = null;
		setConfirming(wait);
		for (let check = 0; check < (wait ? CHECKS : 1); check++) {
			if (check) await new Promise((resolve) => setTimeout(resolve, CHECK_EVERY_MS));
			if (!shown.current) break;
			try {
				topUp = await fetchTopUp(appStore.user.accessToken, id);
			} catch (err) {
				console.log(err);
			}
			if (topUp && topUp.status !== "STARTED" && topUp.status !== "PENDING") break;
		}
		setConfirming(false);
		if (!shown.current) return;
		await load();
		if (topUp?.status === "PAID") Alert.alert("Top up successful", `${formatMoney(topUp.amount, topUp.currency)} was added to your account.`);
		else if (topUp?.status === "FAILED") Alert.alert("Payment failed", "The card payment didn't go through, so your balance hasn't changed.");
		else if (wait && topUp?.status !== "CANCELLED") {
			Alert.alert("Waiting for confirmation", "The payment isn't confirmed yet. Your balance will update once it is, so please don't pay again.");
		}
	};

	useFocusEffect(useCallback(() => {
		shown.current = true;
		const id = openTopUp.current;
		openTopUp.current = "";
		if (id) checkTopUp(id, returnedTopUp.current === id);
		else load();
		return () => { shown.current = false; };
	}, []));

	const amount = Number(amountText) || 0;
	const limits = account?.topUp;

	const onTopUpPress = async () => {
		if (!limits) return;
		if (amount < limits.min || amount > limits.max) {
			setFormError(`Enter an amount from ${formatMoney(limits.min)} to ${formatMoney(limits.max)}`);
			return;
		}
		if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
			setFormError("Enter a valid email address for the receipt");
			return;
		}
		setFormError("");
		setStarting(true);
		try {
			const { id, checkoutUrl } = await startTopUp(appStore.user.accessToken, amount, email.trim());
			if (!shown.current) return;
			openTopUp.current = id;
			navigation.navigate("TopUpPayment", { id, checkoutUrl });
		} catch (err) {
			console.log(err);
			if (shown.current) Alert.alert("Could not start the payment", errorMessage(err));
		} finally {
			setStarting(false);
		}
	};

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

	const busy = starting || confirming;

	const renderTransaction = (item: AccountTransaction, index: number) => {
		const isPayment = item.type === "TourPayment";
		const isRefund = item.type === "TourRefund";
		const status = isPayment ? TOUR_PAYMENT : isRefund ? TOUR_REFUND : STATUS[item.status] || STATUS.PENDING;
		const title = isPayment ? "Tour booking" : isRefund ? "Tour refund" : `Top up${item.method ? ` · ${item.method}` : ""}`;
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
		<KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === "ios" ? "padding" : undefined} keyboardVerticalOffset={insets.top + 56}>
			<ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}>
				<LinearGradient colors={["#4F46E5", "#7C3AED"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.balanceCard}>
					<Text style={styles.balanceLabel}>Current balance</Text>
					<Text style={styles.balance} numberOfLines={1} adjustsFontSizeToFit>{formatMoney(account.balance, account.currency)}</Text>
					{confirming && (
						<View style={styles.confirming}>
							<ActivityIndicator size="small" color="#FFFFFF" />
							<Text style={styles.confirmingText}>Confirming your payment…</Text>
						</View>
					)}
				</LinearGradient>

				{!!loadError && <Text style={styles.staleText}>This balance may be out of date. {loadError}</Text>}

				<View style={styles.card}>
					<Text style={styles.cardTitle}>Top up by card</Text>
					{account.topUp.enabled ? (
						<>
							{account.topUp.sandbox && (
								<View style={styles.notice}>
									<MaterialIcons name="science" size={16} color="#B45309" />
									<Text style={styles.noticeText}>Test mode: no real money is taken. Use a PayHere test card.</Text>
								</View>
							)}
							<Text style={styles.inputLabel}>Amount</Text>
							<View style={styles.amountBox}>
								<Text style={styles.currency}>{account.currency}</Text>
								<TextInput
									style={styles.amountInput}
									value={amountText}
									onChangeText={(text) => { setAmountText(text.replace(/\D/g, "").replace(/^0+/, "").slice(0, 6)); setFormError(""); }}
									placeholder="0"
									placeholderTextColor="#9CA3AF"
									keyboardType="number-pad"
									editable={!busy}
									accessibilityLabel="Top up amount in rupees"
								/>
							</View>
							<View style={styles.chips}>
								{QUICK_AMOUNTS.map((quick) => (
									<TouchableOpacity
										key={quick}
										style={[styles.chip, amount === quick && styles.chipSelected]}
										onPress={() => { setAmountText(String(quick)); setFormError(""); }}
										disabled={busy}
										accessibilityRole="button"
										accessibilityState={{ selected: amount === quick }}>
										<Text style={[styles.chipText, amount === quick && styles.chipTextSelected]}>{quick.toLocaleString("en-US")}</Text>
									</TouchableOpacity>
								))}
							</View>
							<Text style={styles.inputLabel}>Email for the receipt</Text>
							<TextInput
								style={styles.input}
								value={email}
								onChangeText={(text) => { emailEdited.current = true; setEmail(text); setFormError(""); }}
								placeholder="name@example.com"
								placeholderTextColor="#9CA3AF"
								keyboardType="email-address"
								autoCapitalize="none"
								autoCorrect={false}
								editable={!busy}
							/>
							{!!formError && <Text style={styles.errorText}>{formError}</Text>}
							<TouchableOpacity style={[styles.button, busy && { opacity: 0.6 }]} onPress={onTopUpPress} disabled={busy} activeOpacity={0.85} accessibilityRole="button">
								{starting ? <ActivityIndicator size="small" color="#FFFFFF" /> : (
									<>
										<MaterialIcons name="credit-card" size={18} color="#FFFFFF" />
										<Text style={styles.buttonText}>{amount ? `Top up ${formatMoney(amount, account.currency)}` : "Top up"}</Text>
									</>
								)}
							</TouchableOpacity>
							<View style={styles.secure}>
								<MaterialIcons name="lock-outline" size={14} color="#6B7280" />
								<Text style={styles.secureText}>You enter your card on PayHere's secure page. We never see or store it.</Text>
							</View>
						</>
					) : (
						<Text style={styles.cardText}>Card payments aren't available yet.</Text>
					)}
				</View>

				<View style={styles.card}>
					<Text style={styles.cardTitle}>History</Text>
					{account.transactions.length
						? account.transactions.map(renderTransaction)
						: <Text style={styles.cardText}>No top-ups yet</Text>}
				</View>
			</ScrollView>
		</KeyboardAvoidingView>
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
	confirming: { flexDirection: "row", alignItems: "center", marginTop: 12 },
	confirmingText: { marginLeft: 8, fontSize: 13, color: "#FFFFFF" },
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
	notice: { flexDirection: "row", marginTop: 12, padding: 10, borderRadius: 12, backgroundColor: "#FEF3C7" },
	noticeText: { flex: 1, marginLeft: 8, fontSize: 13, lineHeight: 18, color: "#B45309" },
	inputLabel: { marginTop: 14, marginBottom: 6, fontSize: 12, fontWeight: "700", color: "#6B7280" },
	amountBox: { flexDirection: "row", alignItems: "center", borderWidth: 1, borderColor: "#E5E7EB", borderRadius: 12, paddingHorizontal: 14, backgroundColor: "#F9FAFB" },
	currency: { fontSize: 16, fontWeight: "700", color: "#6B7280" },
	amountInput: { flex: 1, marginLeft: 10, paddingVertical: 12, fontSize: 22, fontWeight: "700", color: "#1E1B4B" },
	chips: { flexDirection: "row", marginTop: 10, marginHorizontal: -4 },
	chip: { flex: 1, minHeight: 40, marginHorizontal: 4, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: "#EEF2FF" },
	chipSelected: { backgroundColor: PRIMARY },
	chipText: { fontSize: 14, fontWeight: "700", color: PRIMARY },
	chipTextSelected: { color: "#FFFFFF" },
	input: { borderWidth: 1, borderColor: "#E5E7EB", borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16, color: "#1E1B4B", backgroundColor: "#F9FAFB" },
	errorText: { marginTop: 8, fontSize: 13, color: "#DC2626" },
	button: { flexDirection: "row", minHeight: 50, marginTop: 16, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: PRIMARY },
	buttonText: { marginLeft: 8, fontSize: 16, fontWeight: "700", color: "#FFFFFF" },
	secure: { flexDirection: "row", marginTop: 12 },
	secureText: { flex: 1, marginLeft: 6, fontSize: 12, lineHeight: 17, color: "#6B7280" },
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
