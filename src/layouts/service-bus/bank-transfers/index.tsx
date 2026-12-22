import React, { useCallback, useRef, useState } from "react";
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useStore } from "mobx-store-provider";
import { format } from "date-fns";

import AppStore from "../../../store/AppStore";
import { AccountUser, Credit, creditBankTransfer, fetchCredits, findAccountUsers, formatMoney, newCreditId, reverseCredit } from "../../../services/account";

const PRIMARY = "#4F46E5";
const SEARCH_DELAY_MS = 400;

const errorMessage = (err: any): string => err?.response?.data?.message || "Please check your connection and try again.";

/** For admins: adds money that users transferred to the bank to their balance, and lists the latest credits. */
const BankTransfers = (): React.ReactElement => {
	const appStore = useStore(AppStore);
	const insets = useSafeAreaInsets();
	const token: string = appStore.user.accessToken;

	const [search, setSearch] = useState("");
	const [users, setUsers] = useState<AccountUser[] | null>(null);
	const [searching, setSearching] = useState(false);
	const [searchError, setSearchError] = useState("");
	const [user, setUser] = useState<AccountUser | null>(null);
	const [amountText, setAmountText] = useState("");
	const [bankReference, setBankReference] = useState("");
	const [note, setNote] = useState("");
	const [formError, setFormError] = useState("");
	const [saving, setSaving] = useState(false);
	const [credits, setCredits] = useState<Credit[] | null>(null);
	const [creditsError, setCreditsError] = useState("");
	const [reversing, setReversing] = useState("");

	// One id per credit: sending it again after a lost answer adds nothing more.
	const creditId = useRef(newCreditId());
	const latestSearch = useRef(0);
	const searchTimer = useRef<any>(null);
	const shown = useRef(false);

	const loadCredits = async () => {
		try {
			const list = await fetchCredits(token);
			if (shown.current) { setCredits(list); setCreditsError(""); }
		} catch (err) {
			console.log(err);
			if (shown.current) setCreditsError(errorMessage(err));
		}
	};

	useFocusEffect(useCallback(() => {
		shown.current = true;
		loadCredits();
		return () => { shown.current = false; clearTimeout(searchTimer.current); };
	}, []));

	const runSearch = async (text: string) => {
		const thisSearch = ++latestSearch.current;
		setSearching(true);
		try {
			const found = await findAccountUsers(token, text);
			if (thisSearch === latestSearch.current) { setUsers(found); setSearchError(""); }
		} catch (err) {
			console.log(err);
			if (thisSearch === latestSearch.current) { setUsers(null); setSearchError(errorMessage(err)); }
		} finally {
			if (thisSearch === latestSearch.current) setSearching(false);
		}
	};

	const onSearchChange = (text: string) => {
		setSearch(text);
		setUser(null);
		clearTimeout(searchTimer.current);
		const enough = /^[\d\s+()-]+$/.test(text.trim()) ? text.replace(/\D/g, "").length >= 3 : text.trim().length >= 2;
		if (!enough) {
			latestSearch.current++;
			setUsers(null);
			setSearching(false);
			setSearchError("");
			return;
		}
		searchTimer.current = setTimeout(() => runSearch(text.trim()), SEARCH_DELAY_MS);
	};

	const amount = Number(amountText) || 0;

	const resetForm = () => {
		creditId.current = newCreditId();
		setUser(null);
		setUsers(null);
		setSearch("");
		setAmountText("");
		setBankReference("");
		setNote("");
	};

	const save = async (allowDuplicate = false) => {
		if (!user) return;
		setSaving(true);
		try {
			const { credit, balance } = await creditBankTransfer(token, {
				id: creditId.current, userId: user.userId, amount, bankReference: bankReference.trim(), note: note.trim(), allowDuplicate,
			});
			resetForm();
			Alert.alert("Credited", `${formatMoney(credit.amount, credit.currency)} was added for ${user.name || user.mobileNumber}. Their balance is now ${formatMoney(balance, credit.currency)}.`);
			loadCredits();
		} catch (err: any) {
			console.log(err);
			const duplicate: Credit | undefined = err?.response?.data?.duplicate;
			if (duplicate) {
				Alert.alert(
					"Already credited?",
					`Reference ${duplicate.bankReference} was credited to ${duplicate.name || duplicate.mobileNumber} on ${format(new Date(duplicate.createdTime), "d MMM yyyy, h:mm a")}: ${formatMoney(duplicate.amount, duplicate.currency)}. Credit it again only if it is a different transfer.`,
					[
						{ text: "Don't credit", style: "cancel" },
						{ text: "Credit again", style: "destructive", onPress: () => save(true) },
					],
				);
			} else {
				Alert.alert("Could not credit", errorMessage(err));
			}
		} finally {
			setSaving(false);
		}
	};

	const onCreditPress = () => {
		if (!user) return;
		if (!(amount > 0) || !/^\d+(\.\d{1,2})?$/.test(amountText)) {
			setFormError("Enter the amount that reached the bank account");
			return;
		}
		if (!bankReference.trim()) {
			setFormError("Enter the reference shown on the bank statement");
			return;
		}
		setFormError("");
		Alert.alert(
			`Credit ${formatMoney(amount)}?`,
			`${formatMoney(amount)} will be added to the balance of ${user.name || "this user"} (${user.mobileNumber}). Check that the transfer has reached the bank account.`,
			[
				{ text: "Cancel", style: "cancel" },
				{ text: "Credit", onPress: () => save() },
			],
		);
	};

	const reverse = async (credit: Credit) => {
		setReversing(credit.id);
		try {
			await reverseCredit(token, credit.id);
			await loadCredits();
		} catch (err) {
			console.log(err);
			Alert.alert("Could not undo", errorMessage(err));
		} finally {
			setReversing("");
		}
	};

	const onReversePress = (credit: Credit) => {
		Alert.alert(
			"Undo this credit?",
			`${formatMoney(credit.amount, credit.currency)} will be taken back from ${credit.name || credit.mobileNumber}. Use this only for a credit made by mistake. If they have spent it, their balance goes below zero.`,
			[
				{ text: "Keep", style: "cancel" },
				{ text: "Undo credit", style: "destructive", onPress: () => reverse(credit) },
			],
		);
	};

	const renderUser = (item: AccountUser, index: number) => (
		<TouchableOpacity key={item.userId} style={[styles.userRow, index > 0 && styles.rowBorder]} onPress={() => { setUser(item); setFormError(""); }} accessibilityRole="button">
			<View style={styles.userIcon}><MaterialIcons name="person-outline" size={18} color={PRIMARY} /></View>
			<View style={styles.flex}>
				<Text style={styles.userName} numberOfLines={1}>{item.name || "No name"}</Text>
				<Text style={styles.userNumber}>{item.mobileNumber}</Text>
			</View>
			<Text style={styles.userBalance}>{formatMoney(item.balance)}</Text>
		</TouchableOpacity>
	);

	const renderCredit = (item: Credit, index: number) => (
		<View key={item.id} style={[styles.creditRow, index > 0 && styles.rowBorder]}>
			<View style={styles.flex}>
				<Text style={[styles.userName, item.reversed && styles.reversed]} numberOfLines={1}>{item.name || item.mobileNumber}</Text>
				<Text style={styles.userNumber} numberOfLines={1}>{item.bankReference ? `Ref ${item.bankReference} · ` : ""}{format(new Date(item.createdTime), "d MMM, h:mm a")}</Text>
				{!!item.note && <Text style={styles.userNumber} numberOfLines={2}>{item.note}</Text>}
			</View>
			<View style={styles.creditEnd}>
				<Text style={[styles.creditAmount, item.reversed && styles.reversed]}>{formatMoney(item.amount, item.currency)}</Text>
				{item.reversed ? <Text style={styles.reversedText}>Undone</Text> : (
					<TouchableOpacity onPress={() => onReversePress(item)} disabled={!!reversing} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Undo the credit to ${item.name || item.mobileNumber}`}>
						{reversing === item.id ? <ActivityIndicator size="small" color="#DC2626" /> : <Text style={styles.undoText}>Undo</Text>}
					</TouchableOpacity>
				)}
			</View>
		</View>
	);

	return (
		<KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === "ios" ? "padding" : undefined} keyboardVerticalOffset={insets.top + 56}>
			<ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}>
				<View style={styles.card}>
					<Text style={styles.cardTitle}>Credit a bank transfer</Text>
					<Text style={styles.cardText}>Users put their mobile number as the reference. Find them by it, or by name.</Text>

					{user ? (
						<View style={styles.selected}>
							<View style={styles.flex}>
								<Text style={styles.userName}>{user.name || "No name"}</Text>
								<Text style={styles.userNumber}>{user.mobileNumber} · balance {formatMoney(user.balance)}</Text>
							</View>
							<TouchableOpacity onPress={() => setUser(null)} disabled={saving} hitSlop={8} accessibilityRole="button">
								<Text style={styles.changeText}>Change</Text>
							</TouchableOpacity>
						</View>
					) : (
						<>
							<Text style={styles.inputLabel}>User</Text>
							<View style={styles.searchBox}>
								<MaterialIcons name="search" size={20} color="#9CA3AF" />
								<TextInput
									style={styles.searchInput}
									value={search}
									onChangeText={onSearchChange}
									placeholder="Mobile number or name"
									placeholderTextColor="#9CA3AF"
									autoCorrect={false}
									autoCapitalize="none"
									returnKeyType="search"
								/>
								{searching && <ActivityIndicator size="small" color={PRIMARY} />}
							</View>
							{!!searchError && <Text style={styles.errorText}>{searchError}</Text>}
							{users && (users.length
								? <View style={styles.results}>{users.map(renderUser)}</View>
								: <Text style={styles.cardText}>No user found</Text>)}
						</>
					)}

					{user && (
						<>
							<Text style={styles.inputLabel}>Amount received</Text>
							<View style={styles.amountBox}>
								<Text style={styles.currency}>LKR</Text>
								<TextInput
									style={styles.amountInput}
									value={amountText}
									onChangeText={(text) => { setAmountText(text.replace(/[^\d.]/g, "").replace(/^0+(?=\d)/, "")); setFormError(""); }}
									placeholder="0.00"
									placeholderTextColor="#9CA3AF"
									keyboardType="decimal-pad"
									editable={!saving}
								/>
							</View>
							<Text style={styles.inputLabel}>Bank reference</Text>
							<TextInput
								style={styles.input}
								value={bankReference}
								onChangeText={(text) => { setBankReference(text); setFormError(""); }}
								placeholder="As shown on the bank statement"
								placeholderTextColor="#9CA3AF"
								autoCorrect={false}
								maxLength={100}
								editable={!saving}
							/>
							<Text style={styles.inputLabel}>Note (optional, only for admins)</Text>
							<TextInput
								style={styles.input}
								value={note}
								onChangeText={setNote}
								placeholder="For example, date of the transfer"
								placeholderTextColor="#9CA3AF"
								maxLength={300}
								editable={!saving}
							/>
							{!!formError && <Text style={styles.errorText}>{formError}</Text>}
							<TouchableOpacity style={[styles.button, saving && { opacity: 0.6 }]} onPress={onCreditPress} disabled={saving} activeOpacity={0.85} accessibilityRole="button">
								{saving ? <ActivityIndicator size="small" color="#FFFFFF" /> : (
									<>
										<MaterialIcons name="add-card" size={18} color="#FFFFFF" />
										<Text style={styles.buttonText}>{amount > 0 ? `Credit ${formatMoney(amount)}` : "Credit"}</Text>
									</>
								)}
							</TouchableOpacity>
						</>
					)}
				</View>

				<View style={styles.card}>
					<Text style={styles.cardTitle}>Latest credits</Text>
					{credits ? (credits.length ? credits.map(renderCredit) : <Text style={styles.cardText}>No credits yet</Text>)
						: creditsError ? (
							<TouchableOpacity onPress={loadCredits} accessibilityRole="button">
								<Text style={styles.errorText}>Could not load the credits. {creditsError} Tap to try again.</Text>
							</TouchableOpacity>
						) : <ActivityIndicator style={{ marginTop: 12 }} color={PRIMARY} />}
				</View>
			</ScrollView>
		</KeyboardAvoidingView>
	);
};

export default BankTransfers;

const styles = StyleSheet.create({
	flex: { flex: 1 },
	screen: { flex: 1, backgroundColor: "#F5F7FF" },
	content: { padding: 16 },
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
	cardText: { marginTop: 6, fontSize: 13, lineHeight: 18, color: "#6B7280" },
	inputLabel: { marginTop: 14, marginBottom: 6, fontSize: 12, fontWeight: "700", color: "#6B7280" },
	searchBox: { flexDirection: "row", alignItems: "center", borderWidth: 1, borderColor: "#E5E7EB", borderRadius: 12, paddingHorizontal: 12, backgroundColor: "#F9FAFB" },
	searchInput: { flex: 1, marginLeft: 8, paddingVertical: 12, fontSize: 16, color: "#1E1B4B" },
	results: { marginTop: 8 },
	userRow: { flexDirection: "row", alignItems: "center", paddingVertical: 10 },
	rowBorder: { borderTopWidth: 1, borderTopColor: "#F3F4F6" },
	userIcon: { width: 34, height: 34, borderRadius: 10, alignItems: "center", justifyContent: "center", marginRight: 10, backgroundColor: "#EEF2FF" },
	userName: { fontSize: 15, fontWeight: "600", color: "#1E1B4B" },
	userNumber: { marginTop: 2, fontSize: 13, color: "#6B7280" },
	userBalance: { marginLeft: 8, fontSize: 13, fontWeight: "600", color: "#6B7280" },
	selected: { flexDirection: "row", alignItems: "center", marginTop: 14, padding: 12, borderRadius: 12, backgroundColor: "#EEF2FF" },
	changeText: { marginLeft: 8, fontSize: 14, fontWeight: "700", color: PRIMARY },
	amountBox: { flexDirection: "row", alignItems: "center", borderWidth: 1, borderColor: "#E5E7EB", borderRadius: 12, paddingHorizontal: 14, backgroundColor: "#F9FAFB" },
	currency: { fontSize: 16, fontWeight: "700", color: "#6B7280" },
	amountInput: { flex: 1, marginLeft: 10, paddingVertical: 12, fontSize: 22, fontWeight: "700", color: "#1E1B4B" },
	input: { borderWidth: 1, borderColor: "#E5E7EB", borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16, color: "#1E1B4B", backgroundColor: "#F9FAFB" },
	errorText: { marginTop: 8, fontSize: 13, lineHeight: 18, color: "#DC2626" },
	button: { flexDirection: "row", minHeight: 50, marginTop: 16, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: "#047857" },
	buttonText: { marginLeft: 8, fontSize: 16, fontWeight: "700", color: "#FFFFFF" },
	creditRow: { flexDirection: "row", alignItems: "center", paddingVertical: 12 },
	creditEnd: { alignItems: "flex-end", marginLeft: 8 },
	creditAmount: { fontSize: 15, fontWeight: "700", color: "#047857" },
	reversed: { color: "#9CA3AF", textDecorationLine: "line-through" },
	reversedText: { marginTop: 2, fontSize: 12, fontWeight: "600", color: "#9CA3AF" },
	undoText: { marginTop: 2, fontSize: 13, fontWeight: "700", color: "#DC2626" },
});
