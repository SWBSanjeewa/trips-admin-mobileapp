import React, { useCallback, useState } from "react";
import { ActivityIndicator, ScrollView, Share, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useFocusEffect, useRoute } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useStore } from "mobx-store-provider";

import AppStore from "../../../store/AppStore";
import { Account, fetchAccount, formatMoney } from "../../../services/account";

const PRIMARY = "#4F46E5";

const errorMessage = (err: any): string => err?.response?.data?.message || "Please check your connection and try again.";

/** How to top up: the company's bank account, and the user's mobile number as the transfer's reference. */
const TopUp = (): React.ReactElement => {
	const appStore = useStore(AppStore);
	const insets = useSafeAreaInsets();
	// What is missing to confirm a booking, when opened from there.
	const needed: number = Number(useRoute<any>().params?.amount) || 0;
	const [account, setAccount] = useState<Account | null>(null);
	const [loadError, setLoadError] = useState("");

	const load = async (isActive: () => boolean = () => true) => {
		setLoadError("");
		try {
			const data = await fetchAccount(appStore.user.accessToken);
			if (isActive()) setAccount(data);
		} catch (err) {
			console.log(err);
			if (isActive()) setLoadError(errorMessage(err));
		}
	};

	useFocusEffect(useCallback(() => {
		let active = true;
		load(() => active);
		return () => { active = false; };
	}, []));

	if (!account) {
		return (
			<View style={styles.center}>
				{loadError ? (
					<>
						<MaterialIcons name="cloud-off" size={36} color="#9CA3AF" />
						<Text style={styles.centerTitle}>Could not load the bank details</Text>
						<Text style={styles.centerText}>{loadError}</Text>
						<TouchableOpacity style={styles.retryButton} onPress={() => load()} accessibilityRole="button">
							<Text style={styles.retryText}>Try again</Text>
						</TouchableOpacity>
					</>
				) : <ActivityIndicator color={PRIMARY} />}
			</View>
		);
	}

	const { bank, reference } = account.bankTransfer;
	const yourReference = reference || appStore.user.mobileNumber || "";
	const referenceText = yourReference || "your mobile number";

	const onSharePress = () => {
		if (!bank) return;
		Share.share({ message: [
			`Bank: ${bank.bankName}`,
			bank.branch ? `Branch: ${bank.branch}` : "",
			`Account name: ${bank.accountName}`,
			`Account number: ${bank.accountNumber}`,
			`Reference: ${referenceText}`,
		].filter(Boolean).join("\n") }).catch((err) => console.log(err));
	};

	const renderDetail = (label: string, value: string, large = false) => (
		<View style={styles.detail}>
			<Text style={styles.detailLabel}>{label}</Text>
			<Text style={[styles.detailValue, large && styles.detailLarge]} selectable>{value}</Text>
		</View>
	);

	const steps = [
		"Open your bank's app or online banking, or go to a bank branch or deposit machine.",
		`Transfer the amount you want to add to the account above${needed > 0 ? `: at least ${formatMoney(needed, account.currency)} to confirm your booking` : ""}.`,
		`Enter your mobile number, ${referenceText}, as the sender reference (also called remarks or narration). This is how we know the money is yours.`,
		"Once the money reaches our account, we add it to your balance. You can see it on your Account page.",
	];

	return (
		<ScrollView style={styles.screen} contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}>
			{needed > 0 && (
				<View style={styles.notice}>
					<MaterialIcons name="info-outline" size={18} color="#B45309" />
					<Text style={styles.noticeText}>You need {formatMoney(needed, account.currency)} more to confirm your booking.</Text>
				</View>
			)}

			<View style={styles.card}>
				<View style={styles.cardHead}>
					<Text style={styles.cardTitle}>Bank account</Text>
					{bank && (
						<TouchableOpacity style={styles.share} onPress={onSharePress} hitSlop={8} accessibilityRole="button" accessibilityLabel="Share the bank details">
							<MaterialIcons name="share" size={16} color={PRIMARY} />
							<Text style={styles.shareText}>Share</Text>
						</TouchableOpacity>
					)}
				</View>
				{bank ? (
					<>
						{renderDetail("Bank", bank.bankName)}
						{!!bank.branch && renderDetail("Branch", bank.branch)}
						{renderDetail("Account name", bank.accountName)}
						{renderDetail("Account number", bank.accountNumber, true)}
						<Text style={styles.hint}>Press and hold a detail to copy it.</Text>
					</>
				) : (
					<Text style={styles.cardText}>Top-ups aren't available yet. Please try again later.</Text>
				)}
			</View>

			{bank && (
				<>
					<View style={[styles.card, styles.referenceCard]}>
						<Text style={styles.referenceLabel}>Your sender reference</Text>
						<Text style={styles.reference} selectable>{referenceText}</Text>
						<Text style={styles.referenceNote}>Always use this, or we can't tell who sent the money.</Text>
					</View>

					<View style={styles.card}>
						<Text style={styles.cardTitle}>How to top up</Text>
						{steps.map((step, index) => (
							<View key={index} style={styles.step}>
								<View style={styles.stepNumber}><Text style={styles.stepNumberText}>{index + 1}</Text></View>
								<Text style={styles.stepText}>{step}</Text>
							</View>
						))}
					</View>
				</>
			)}
		</ScrollView>
	);
};

export default TopUp;

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: "#F5F7FF" },
	content: { padding: 16 },
	center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 32, backgroundColor: "#F5F7FF" },
	centerTitle: { marginTop: 12, fontSize: 16, fontWeight: "700", color: "#1E1B4B" },
	centerText: { marginTop: 6, fontSize: 14, lineHeight: 20, color: "#6B7280", textAlign: "center" },
	retryButton: { marginTop: 16, paddingHorizontal: 20, paddingVertical: 12, borderRadius: 12, backgroundColor: "#EEF2FF" },
	retryText: { fontSize: 14, fontWeight: "700", color: PRIMARY },
	notice: { flexDirection: "row", alignItems: "center", marginBottom: 16, padding: 12, borderRadius: 14, backgroundColor: "#FEF3C7" },
	noticeText: { flex: 1, marginLeft: 8, fontSize: 14, lineHeight: 19, fontWeight: "600", color: "#B45309" },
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
	cardHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
	cardTitle: { fontSize: 16, fontWeight: "700", color: "#1E1B4B" },
	cardText: { marginTop: 8, fontSize: 14, lineHeight: 20, color: "#6B7280" },
	share: { flexDirection: "row", alignItems: "center", paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10, backgroundColor: "#EEF2FF" },
	shareText: { marginLeft: 4, fontSize: 13, fontWeight: "700", color: PRIMARY },
	detail: { marginTop: 12 },
	detailLabel: { fontSize: 12, fontWeight: "700", color: "#6B7280" },
	detailValue: { marginTop: 2, fontSize: 16, fontWeight: "600", color: "#1E1B4B" },
	detailLarge: { fontSize: 22, fontWeight: "800", letterSpacing: 1 },
	hint: { marginTop: 12, fontSize: 12, color: "#6B7280" },
	referenceCard: { backgroundColor: "#EEF2FF", shadowOpacity: 0 },
	referenceLabel: { fontSize: 13, fontWeight: "700", color: PRIMARY },
	reference: { marginTop: 4, fontSize: 26, fontWeight: "800", letterSpacing: 1, color: "#1E1B4B" },
	referenceNote: { marginTop: 6, fontSize: 13, lineHeight: 18, color: "#4B5563" },
	step: { flexDirection: "row", marginTop: 14 },
	stepNumber: { width: 26, height: 26, borderRadius: 13, alignItems: "center", justifyContent: "center", backgroundColor: PRIMARY },
	stepNumberText: { fontSize: 13, fontWeight: "800", color: "#FFFFFF" },
	stepText: { flex: 1, marginLeft: 12, fontSize: 14, lineHeight: 20, color: "#374151" },
});
