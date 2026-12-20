import { TopNavigation } from "@ui-kitten/components";
import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { observer } from "mobx-react";
import { useStore } from "mobx-store-provider";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import axios, { AxiosRequestConfig, RawAxiosRequestHeaders } from "axios";

import AppStore from "../../../store/AppStore";
import { SafeAreaLayout } from "../../../components/safe-area-layout.component";
import { BackButton } from "../../../components/back-button.component";
import { PersonAvatar } from "../../../components/person-avatar.component";
import { BASE_URL } from "../../../config";

const PRIMARY = "#4F46E5";
const client = axios.create({ baseURL: BASE_URL, timeout: 30000 });

type Person = { name: string; mobileNumber: string };

const normalizeNumber = (n?: string): string => (n || "").replace(/[^+\d]+/g, "");

/**
 * Chooses a bus's drivers from its transport service's drivers. Tapping a driver adds or removes them
 * in the store straight away; Edit Bus saves the change, Add Bus sends it when the bus is created.
 */
const BusDriversAdd = ({ navigation }): React.ReactElement => {

	const appStore = useStore(AppStore);
	const bus = appStore.bus;
	const insets = useSafeAreaInsets();

	const [loading, setLoading] = useState(true);
	const [failed, setFailed] = useState(false);
	const [serviceDrivers, setServiceDrivers] = useState<Person[]>([]);
	const [query, setQuery] = useState("");

	// Drivers on the bus when the page opened. They stay listed after being removed, so a tap can undo it.
	const initialDrivers = useRef<Person[]>(
		bus.drivers.map((d: any) => ({ name: d.name, mobileNumber: d.mobileNumber })));

	const load = async () => {
		if (!bus.transportServiceId) { setLoading(false); return; }
		setLoading(true);
		setFailed(false);
		const config: AxiosRequestConfig = {
			headers: { Accept: "application/json", token: appStore.user.accessToken } as RawAxiosRequestHeaders,
		};
		try {
			const { data } = await client.get(`/transportServices/${bus.transportServiceId}`, config);
			// The server sends {} when this user can't open the transport service.
			if (!Array.isArray(data?.drivers)) throw new Error("No drivers in the response");
			setServiceDrivers(data.drivers.map((d: any) => ({ name: d.name || "", mobileNumber: d.mobileNumber || "" })));
		} catch (err) {
			console.log(err);
			setFailed(true);
		} finally {
			setLoading(false);
		}
	};

	useEffect(() => { load(); }, []);

	const onBus = (person: Person): any => {
		const number = normalizeNumber(person.mobileNumber);
		return number ? bus.drivers.find((d: any) => normalizeNumber(d.mobileNumber) === number) : undefined;
	};

	const onToggle = (person: Person) => {
		const assigned = onBus(person);
		if (assigned) bus.deleteDriver(assigned.mobileNumber);
		else bus.addDriver(person.name, person.mobileNumber);
	};

	const inService = new Set(serviceDrivers.map((d) => normalizeNumber(d.mobileNumber)));
	// Only known once the service's drivers have loaded.
	const others = loading || failed ? [] : initialDrivers.current.filter((d) => !inService.has(normalizeNumber(d.mobileNumber)));

	const q = query.trim().toLowerCase();
	const matches = (d: Person) => !q || d.name.toLowerCase().includes(q) || d.mobileNumber.includes(q);
	const shown = serviceDrivers.filter(matches);
	const shownOthers = others.filter(matches);
	const count = bus.drivers.length;

	const renderDriver = (person: Person, index: number, note?: string) => {
		const selected = !!onBus(person);
		// Drivers are told apart by number, so one without a number can't be assigned.
		const disabled = !normalizeNumber(person.mobileNumber);
		return (
			<TouchableOpacity
				key={`${person.mobileNumber}_${index}`}
				style={[styles.card, selected && styles.cardSelected, disabled && { opacity: 0.6 }]}
				activeOpacity={0.85}
				disabled={disabled}
				onPress={() => onToggle(person)}
				accessibilityRole="checkbox"
				accessibilityState={{ checked: selected, disabled }}
				accessibilityLabel={`${person.name || "Unnamed driver"}, ${person.mobileNumber || "no mobile number"}`}>
				<PersonAvatar name={person.name} mobileNumber={person.mobileNumber} size={48} />
				<View style={styles.cardBody}>
					<Text style={styles.name} numberOfLines={1}>{person.name || "Unnamed driver"}</Text>
					<Text style={styles.phone} numberOfLines={1}>{person.mobileNumber || "No mobile number"}</Text>
					{note ? <Text style={styles.note}>{note}</Text> : null}
				</View>
				<View style={[styles.check, selected && styles.checkSelected]}>
					{selected ? <MaterialIcons name="check" size={18} color="#fff" /> : null}
				</View>
			</TouchableOpacity>
		);
	};

	const renderMessage = (
		icon: keyof typeof MaterialIcons.glyphMap, title: string, text: string, action?: { label: string; onPress: () => void }
	) => (
		<View style={styles.message}>
			<View style={styles.messageIcon}>
				<MaterialIcons name={icon} size={36} color="#B45309" />
			</View>
			<Text style={styles.messageTitle}>{title}</Text>
			<Text style={styles.messageText}>{text}</Text>
			{action ? (
				<TouchableOpacity style={styles.messageBtn} activeOpacity={0.85} onPress={action.onPress} accessibilityRole="button">
					<MaterialIcons name="refresh" size={18} color={PRIMARY} />
					<Text style={styles.messageBtnText}>{action.label}</Text>
				</TouchableOpacity>
			) : null}
		</View>
	);

	const renderList = () => {
		if (loading) {
			return (
				<View style={styles.message}>
					<ActivityIndicator size="large" color={PRIMARY} />
					<Text style={[styles.messageText, { marginTop: 12 }]}>Loading drivers…</Text>
				</View>
			);
		}
		if (!bus.transportServiceId) {
			return renderMessage("business", "No transport service", "Choose a transport service for this bus first.");
		}
		if (failed) {
			return renderMessage("cloud-off", "Couldn't load drivers", "Please check your connection and try again.", { label: "Try again", onPress: load });
		}
		if (serviceDrivers.length === 0 && others.length === 0) {
			return renderMessage("badge", "No drivers in this service", "Add drivers on the transport service's Drivers page, then choose them here.");
		}
		if (shown.length === 0 && shownOthers.length === 0) {
			return renderMessage("search-off", "No matches", `No driver matches “${query.trim()}”.`);
		}
		return (
			<>
				{shown.length > 0 ? <Text style={styles.sectionTitle}>TRANSPORT SERVICE DRIVERS</Text> : null}
				{shown.map((d, i) => renderDriver(d, i))}
				{shownOthers.length > 0 ? <Text style={styles.sectionTitle}>OTHER DRIVERS ON THIS BUS</Text> : null}
				{shownOthers.map((d, i) => renderDriver(d, i, "Not in this transport service"))}
			</>
		);
	};

	return (
		<SafeAreaLayout style={styles.screen} insets="top">
			<TopNavigation
				style={{ backgroundColor: "#F5F7FF" }}
				title={props => (
					<Text {...props} style={{ fontWeight: "600", fontSize: 18, color: "#1E1B4B" }}>Choose Drivers</Text>
				)}
				accessoryLeft={() => <BackButton onPress={navigation.goBack} />} />

			<ScrollView
				style={styles.screen}
				contentContainerStyle={styles.content}
				keyboardShouldPersistTaps="handled">

				{/* Summary */}
				<View style={styles.summary}>
					<View style={styles.summaryIcon}>
						<MaterialIcons name="badge" size={22} color="#B45309" />
					</View>
					<View style={{ flex: 1 }}>
						<Text style={styles.summaryValue}>
							{count === 0 ? "No drivers chosen" : `${count} ${count === 1 ? "driver" : "drivers"} chosen`}
						</Text>
						<Text style={styles.summaryLabel} numberOfLines={1}>{bus.title || bus.transportServiceName || "Tap a driver to add them"}</Text>
					</View>
					{bus.registrationNumber ? (
						<View style={styles.plate}><Text style={styles.plateText}>{bus.registrationNumber}</Text></View>
					) : null}
				</View>

				{!loading && !failed && serviceDrivers.length + others.length > 5 ? (
					<View style={styles.searchBox}>
						<MaterialIcons name="search" size={20} color="#9CA3AF" />
						<TextInput
							style={styles.searchInput}
							value={query}
							onChangeText={setQuery}
							placeholder="Search name or number"
							placeholderTextColor="#9CA3AF"
							autoCorrect={false}
							autoCapitalize="none"
							selectionColor={PRIMARY}
							cursorColor={PRIMARY}
							accessibilityLabel="Search drivers" />
						{query ? (
							<TouchableOpacity onPress={() => setQuery("")} hitSlop={8} accessibilityLabel="Clear search">
								<MaterialIcons name="cancel" size={18} color="#9CA3AF" />
							</TouchableOpacity>
						) : null}
					</View>
				) : null}

				{renderList()}
			</ScrollView>

			<View style={[styles.footer, { paddingBottom: 12 + insets.bottom }]}>
				<TouchableOpacity style={styles.primaryBtn} activeOpacity={0.85} onPress={navigation.goBack} accessibilityRole="button">
					<MaterialIcons name="check-circle" size={20} color="#fff" />
					<Text style={styles.primaryBtnText}>Done</Text>
				</TouchableOpacity>
			</View>
		</SafeAreaLayout>
	);
};

const shadow = {
	shadowColor: "#312E81",
	shadowOpacity: 0.08,
	shadowRadius: 10,
	shadowOffset: { width: 0, height: 4 },
	elevation: 3,
};

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: "#F5F7FF" },
	content: { padding: 16, paddingBottom: 24 },

	summary: { flexDirection: "row", alignItems: "center", backgroundColor: "#fff", borderRadius: 18, padding: 14, ...shadow },
	summaryIcon: { width: 44, height: 44, borderRadius: 14, backgroundColor: "#FEF3C7", alignItems: "center", justifyContent: "center", marginRight: 12 },
	summaryValue: { fontSize: 16, fontWeight: "800", color: "#1E1B4B" },
	summaryLabel: { fontSize: 13, color: "#6B7280", marginTop: 1 },
	plate: { backgroundColor: "#FDE047", borderRadius: 4, paddingHorizontal: 6, paddingVertical: 1, borderWidth: 1, borderColor: "#1E1B4B", marginLeft: 8 },
	plateText: { fontSize: 12, fontWeight: "800", color: "#1E1B4B", letterSpacing: 0.4 },

	searchBox: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: "#fff", borderRadius: 14, borderWidth: 1, borderColor: "#E4E9F2", paddingHorizontal: 12, marginTop: 12 },
	searchInput: { flex: 1, height: 44, fontSize: 14, color: "#111827" },

	sectionTitle: { marginTop: 18, marginBottom: 8, marginLeft: 4, fontSize: 12, fontWeight: "700", color: "#6B7280", letterSpacing: 0.8 },

	card: { flexDirection: "row", alignItems: "center", backgroundColor: "#fff", borderRadius: 18, borderWidth: 1.5, borderColor: "transparent", padding: 12, marginBottom: 10, ...shadow },
	cardSelected: { borderColor: PRIMARY },
	cardBody: { flex: 1, marginHorizontal: 12 },
	name: { fontSize: 15, fontWeight: "700", color: "#1E1B4B" },
	phone: { fontSize: 13, color: "#6B7280", marginTop: 2, letterSpacing: 0.3 },
	note: { fontSize: 12, fontWeight: "600", color: "#B45309", marginTop: 3 },
	check: { width: 28, height: 28, borderRadius: 14, borderWidth: 2, borderColor: "#D1D5DB", alignItems: "center", justifyContent: "center" },
	checkSelected: { backgroundColor: PRIMARY, borderColor: PRIMARY },

	message: { alignItems: "center", paddingVertical: 48, paddingHorizontal: 24 },
	messageIcon: { width: 76, height: 76, borderRadius: 38, backgroundColor: "#FEF3C7", alignItems: "center", justifyContent: "center", marginBottom: 14 },
	messageTitle: { fontSize: 17, fontWeight: "800", color: "#1E1B4B" },
	messageText: { marginTop: 6, fontSize: 14, color: "#6B7280", textAlign: "center" },
	messageBtn: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 16, backgroundColor: "#EEF2FF", borderRadius: 999, paddingHorizontal: 16, paddingVertical: 10 },
	messageBtnText: { fontSize: 14, fontWeight: "700", color: PRIMARY },

	footer: { paddingHorizontal: 16, paddingTop: 12, backgroundColor: "#F5F7FF", borderTopWidth: 1, borderTopColor: "#E5E7EB" },
	primaryBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, backgroundColor: PRIMARY, borderRadius: 16, paddingVertical: 15 },
	primaryBtnText: { color: "#fff", fontSize: 16, fontWeight: "700" },
});

export default observer(BusDriversAdd);
