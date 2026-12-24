import React, { useCallback, useRef, useState } from "react";
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { observer } from "mobx-react";
import { useStore } from "mobx-store-provider";
import axios from "axios";
import { format, parseISO } from "date-fns";

import AppStore from "../../../store/AppStore";
import { BASE_URL } from "../../../config";

const PRIMARY = "#4F46E5";
const INK = "#1E1B4B";
const MUTED = "#6B7280";
const GREEN = "#16A34A";
const client = axios.create({ baseURL: BASE_URL, timeout: 20000 });

type Bucket = { key: string; count: number };
type Stats = {
	generatedAt: string;
	users: { total: number; admins: number; new7Days: number; new30Days: number; byMonth: Bucket[] };
	transport: { services: number; vehicles: number; serviceBuses: number; busesWithDrivers: number; routeBuses: number };
	passengers: { people: number; accepted: number; pending: number; left: number };
	live: { now: { busId: string; title: string; journeyType: string; startedBy: string; secondsAgo: number }[]; journeysToday: number; journeys7Days: number };
	tours: { tours: number; schedules: number; upcoming: number; byStatus: { status: string; count: number }[] };
	bookings: { total: number; byStatus: { status: string; count: number; seats: number }[]; byDay: Bucket[] };
	money: { currency: string; testMoney: boolean; toppedUp: number; tourPayments: number; tourPaymentCount: number; refunds: number; netTourIncome: number };
};

const number = (n: number) => (n || 0).toLocaleString("en-US");
const money = (currency: string, n: number) => `${currency} ${(n || 0).toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
const BOOKING_LABELS: Record<string, string> = { PENDING: "Pending", CONFIRMED: "Confirmed", CANCEL: "Cancelled" };

/** A number with what it counts, and a smaller line under it. */
const Tile = ({ icon, color, tint, label, value, sub }: { icon: any; color: string; tint: string; label: string; value: string; sub?: string }) => (
	<View style={styles.tile} accessible accessibilityLabel={`${label}: ${value}${sub ? `, ${sub}` : ""}`}>
		<View style={[styles.tileIcon, { backgroundColor: tint }]}>
			<MaterialIcons name={icon} size={18} color={color} />
		</View>
		<Text style={styles.tileValue} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
		<Text style={styles.tileLabel} numberOfLines={1}>{label}</Text>
		{sub ? <Text style={styles.tileSub} numberOfLines={1}>{sub}</Text> : null}
	</View>
);

/**
 * Columns for counts over time, one colour. The highest and the latest are labelled; tapping a column shows its own.
 * Every column is listed for screen readers.
 */
const Columns = ({ data, label, height = 120 }: { data: Bucket[]; label: (key: string) => string; height?: number }) => {
	const [picked, setPicked] = useState<number | null>(null);
	const max = Math.max(1, ...data.map((d) => d.count));
	const top = data.reduce((best, d, i) => (d.count > data[best].count ? i : best), 0);
	const lastIndex = data.length - 1;
	const shown = picked ?? lastIndex;
	return (
		<View accessible accessibilityLabel={data.map((d) => `${label(d.key)}: ${d.count}`).join(", ")}>
			<Text style={styles.chartReadout}>
				<Text style={styles.chartReadoutValue}>{number(data[shown]?.count || 0)}</Text>  {data[shown] ? label(data[shown].key) : ""}
			</Text>
			<View style={[styles.columns, { height }]}>
				{data.map((d, i) => {
					const h = d.count ? Math.max(4, (d.count / max) * (height - 18)) : 0;
					const marked = i === top && d.count > 0 && i !== shown;
					return (
						<TouchableOpacity key={d.key} style={styles.columnHit} activeOpacity={0.7} onPress={() => setPicked(i === picked ? null : i)}>
							{marked ? <Text style={styles.columnLabel}>{number(d.count)}</Text> : null}
							<View style={[styles.column, { height: h, backgroundColor: PRIMARY, opacity: picked === null || i === picked ? 1 : 0.35 }]} />
						</TouchableOpacity>
					);
				})}
			</View>
			<View style={styles.axis}>
				<Text style={styles.axisText}>{data[0] ? label(data[0].key) : ""}</Text>
				<Text style={styles.axisText}>{data[lastIndex] ? label(data[lastIndex].key) : ""}</Text>
			</View>
		</View>
	);
};

/** A labelled share of a whole, as a thin bar with its count. */
const ShareRow = ({ label, count, total, sub }: { label: string; count: number; total: number; sub?: string }) => (
	<View style={styles.shareRow} accessible accessibilityLabel={`${label}: ${count}${sub ? `, ${sub}` : ""}`}>
		<View style={styles.shareTop}>
			<Text style={styles.shareLabel}>{label}</Text>
			<Text style={styles.shareCount}>{number(count)}{sub ? <Text style={styles.shareSub}>  {sub}</Text> : null}</Text>
		</View>
		<View style={styles.shareTrack}>
			{count > 0 ? <View style={[styles.shareFill, { width: `${Math.max(2, (count / Math.max(1, total)) * 100)}%` }]} /> : null}
		</View>
	</View>
);

const Section = ({ title, children, right }: { title: string; children: React.ReactNode; right?: React.ReactNode }) => (
	<View style={styles.section}>
		<View style={styles.sectionHead}>
			<Text style={styles.sectionTitle}>{title}</Text>
			{right}
		</View>
		{children}
	</View>
);

/** Numbers about the whole app, for admins. */
const AdminDashboard = (): React.ReactElement => {
	const appStore = useStore(AppStore);
	const insets = useSafeAreaInsets();
	const [stats, setStats] = useState<Stats | null>(null);
	const [loading, setLoading] = useState(true);
	const [refreshing, setRefreshing] = useState(false);
	const [error, setError] = useState("");
	const mounted = useRef(true);
	React.useEffect(() => () => { mounted.current = false; }, []);

	const load = useCallback(async () => {
		try {
			const today = format(new Date(), "yyyy-MM-dd");
			const response = await client.get(`/stats?today=${today}&tzOffset=${new Date().getTimezoneOffset()}`, {
				headers: { Accept: "application/json", token: appStore.user.accessToken },
			});
			if (!mounted.current) return;
			setStats(response.data);
			setError("");
		} catch (err: any) {
			if (mounted.current) setError(err?.response?.data?.message || "Couldn't reach the server.");
		} finally {
			if (mounted.current) { setLoading(false); setRefreshing(false); }
		}
	}, []);
	useFocusEffect(useCallback(() => { load(); }, [load]));

	if (loading) {
		return <View style={styles.center}><ActivityIndicator color={PRIMARY} /><Text style={styles.centerText}>Working out the numbers…</Text></View>;
	}
	if (!stats) {
		return (
			<View style={styles.center}>
				<MaterialIcons name="cloud-off" size={32} color="#9CA3AF" />
				<Text style={styles.centerText}>{error || "No numbers yet."}</Text>
				<TouchableOpacity style={styles.retry} onPress={() => { setLoading(true); load(); }} accessibilityRole="button">
					<Text style={styles.retryText}>Try again</Text>
				</TouchableOpacity>
			</View>
		);
	}

	const { users, transport, passengers, live, tours, bookings } = stats;
	const m = stats.money;
	const seats = (status: string) => bookings.byStatus.find((b) => b.status === status)?.seats || 0;
	const statusesInUse = tours.byStatus.filter((s) => s.count > 0);

	return (
		<ScrollView
			style={styles.screen}
			contentContainerStyle={{ padding: 16, paddingBottom: 24 + insets.bottom, gap: 14 }}
			refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={PRIMARY} />}>

			<Text style={styles.updated}>
				Updated {format(parseISO(stats.generatedAt), "h:mm a")} · pull down to refresh{error ? ` · ${error}` : ""}
			</Text>

			{/* Live now */}
			<View style={[styles.live, live.now.length ? styles.liveOn : null]}>
				<View style={styles.liveHead}>
					<View style={[styles.liveDot, live.now.length ? { backgroundColor: GREEN } : null]} />
					<Text style={styles.liveTitle}>{live.now.length ? `${live.now.length} live now` : "Nobody is live now"}</Text>
					<Text style={styles.liveSub}>{number(live.journeysToday)} today · {number(live.journeys7Days)} in 7 days</Text>
				</View>
				{live.now.map((l) => (
					<View key={`${l.busId}_${l.journeyType}`} style={styles.liveRow}>
						<MaterialIcons name={l.journeyType === "ReturnJourney" ? "west" : "east"} size={16} color={GREEN} />
						<Text style={styles.liveBus} numberOfLines={1}>{l.title}</Text>
						<Text style={styles.liveAgo}>{l.journeyType === "ReturnJourney" ? "Return" : "Journey"} · {l.secondsAgo < 10 ? "now" : `${l.secondsAgo}s ago`}</Text>
					</View>
				))}
			</View>

			{/* Headline numbers */}
			<View style={styles.grid}>
				<Tile icon="people" color={PRIMARY} tint="#EEF2FF" label="Users" value={number(users.total)} sub={`+${number(users.new7Days)} this week · ${number(users.admins)} admin${users.admins === 1 ? "" : "s"}`} />
				<Tile icon="airline-seat-recline-normal" color="#0E7490" tint="#CFFAFE" label="Passengers" value={number(passengers.people)} sub={`${number(passengers.pending)} waiting to be accepted`} />
				<Tile icon="directions-bus" color="#047857" tint="#D1FAE5" label="Service buses" value={number(transport.serviceBuses)} sub={`${number(transport.busesWithDrivers)} with a driver`} />
				<Tile icon="alt-route" color="#B45309" tint="#FEF3C7" label="Route buses" value={number(transport.routeBuses)} />
				<Tile icon="business" color="#059669" tint="#D1FAE5" label="Transport services" value={number(transport.services)} sub={`${number(transport.vehicles)} vehicles`} />
				<Tile icon="tour" color="#BE185D" tint="#FCE7F3" label="Tours" value={number(tours.tours)} sub={`${number(tours.upcoming)} upcoming schedule${tours.upcoming === 1 ? "" : "s"}`} />
			</View>

			<Section title="New users by month" right={<Text style={styles.sectionNote}>+{number(users.new30Days)} in 30 days</Text>}>
				<Columns data={users.byMonth} label={(k) => format(parseISO(`${k}-01`), "MMM yyyy")} />
			</Section>

			<Section title="Tour bookings, last 14 days" right={<Text style={styles.sectionNote}>{number(bookings.total)} in all</Text>}>
				<Columns data={bookings.byDay} label={(k) => format(parseISO(k), "EEE d MMM")} height={100} />
			</Section>

			<Section title="Bookings">
				{bookings.byStatus.map((b) => (
					<ShareRow key={b.status} label={BOOKING_LABELS[b.status] || b.status} count={b.count} total={bookings.total}
						sub={`${number(seats(b.status))} seat${seats(b.status) === 1 ? "" : "s"}`} />
				))}
			</Section>

			<Section title="Tour schedules" right={<Text style={styles.sectionNote}>{number(tours.schedules)} in all</Text>}>
				{statusesInUse.length ? statusesInUse.map((s) => (
					<ShareRow key={s.status} label={s.status} count={s.count} total={tours.schedules} />
				)) : <Text style={styles.empty}>No schedules yet.</Text>}
			</Section>

			<Section title="Service bus passengers">
				<ShareRow label="Accepted" count={passengers.accepted} total={passengers.accepted + passengers.pending + passengers.left} />
				<ShareRow label="Waiting" count={passengers.pending} total={passengers.accepted + passengers.pending + passengers.left} />
				<ShareRow label="Left or turned down" count={passengers.left} total={passengers.accepted + passengers.pending + passengers.left} />
			</Section>

			<Section title="Money" right={m.testMoney ? <Text style={styles.testBadge}>TEST MONEY</Text> : null}>
				<View style={styles.moneyRow}><Text style={styles.moneyLabel}>Topped up by bank transfer</Text><Text style={styles.moneyValue}>{money(m.currency, m.toppedUp)}</Text></View>
				<View style={styles.moneyRow}><Text style={styles.moneyLabel}>Paid for tours ({number(m.tourPaymentCount)})</Text><Text style={styles.moneyValue}>{money(m.currency, m.tourPayments)}</Text></View>
				<View style={styles.moneyRow}><Text style={styles.moneyLabel}>Refunded</Text><Text style={styles.moneyValue}>− {money(m.currency, m.refunds)}</Text></View>
				<View style={[styles.moneyRow, styles.moneyTotal]}><Text style={styles.moneyTotalLabel}>Tour income after refunds</Text><Text style={styles.moneyTotalValue}>{money(m.currency, m.netTourIncome)}</Text></View>
			</Section>
		</ScrollView>
	);
};

export default observer(AdminDashboard);

const shadow = { shadowColor: INK, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 6, elevation: 1 };

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: "#F5F7FF" },
	center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 10, padding: 24, backgroundColor: "#F5F7FF" },
	centerText: { fontSize: 14, color: MUTED, textAlign: "center" },
	retry: { paddingHorizontal: 18, height: 40, borderRadius: 12, backgroundColor: PRIMARY, justifyContent: "center" },
	retryText: { color: "#FFFFFF", fontWeight: "800" },
	updated: { fontSize: 12, color: MUTED },

	live: { padding: 14, borderRadius: 16, backgroundColor: "#FFFFFF", gap: 8, ...shadow },
	liveOn: { borderWidth: 1, borderColor: "#BBF7D0" },
	liveHead: { flexDirection: "row", alignItems: "center", gap: 8 },
	liveDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: "#D1D5DB" },
	liveTitle: { fontSize: 16, fontWeight: "800", color: INK },
	liveSub: { flex: 1, textAlign: "right", fontSize: 12, color: MUTED },
	liveRow: { flexDirection: "row", alignItems: "center", gap: 8 },
	liveBus: { flex: 1, fontSize: 14, fontWeight: "700", color: "#374151" },
	liveAgo: { fontSize: 12, color: MUTED },

	grid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
	tile: { width: "47%", flexGrow: 1, padding: 14, borderRadius: 16, backgroundColor: "#FFFFFF", ...shadow },
	tileIcon: { width: 32, height: 32, borderRadius: 10, alignItems: "center", justifyContent: "center", marginBottom: 10 },
	tileValue: { fontSize: 26, fontWeight: "800", color: INK },
	tileLabel: { fontSize: 13, fontWeight: "700", color: "#374151", marginTop: 2 },
	tileSub: { fontSize: 12, color: MUTED, marginTop: 2 },

	section: { padding: 14, borderRadius: 16, backgroundColor: "#FFFFFF", gap: 10, ...shadow },
	sectionHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
	sectionTitle: { fontSize: 15, fontWeight: "800", color: INK },
	sectionNote: { fontSize: 12, color: MUTED },
	empty: { fontSize: 13, color: MUTED },

	chartReadout: { fontSize: 12, color: MUTED },
	chartReadoutValue: { fontSize: 18, fontWeight: "800", color: INK },
	columns: { flexDirection: "row", alignItems: "flex-end", gap: 2, borderBottomWidth: 1, borderBottomColor: "#E5E7EB" },
	columnHit: { flex: 1, height: "100%", justifyContent: "flex-end", alignItems: "center" },
	column: { width: "70%", maxWidth: 28, borderTopLeftRadius: 4, borderTopRightRadius: 4 },
	columnLabel: { fontSize: 10, fontWeight: "700", color: "#374151", marginBottom: 2 },
	axis: { flexDirection: "row", justifyContent: "space-between", marginTop: 4 },
	axisText: { fontSize: 11, color: "#9CA3AF" },

	shareRow: { gap: 5 },
	shareTop: { flexDirection: "row", justifyContent: "space-between" },
	shareLabel: { fontSize: 13, color: "#374151" },
	shareCount: { fontSize: 13, fontWeight: "800", color: INK },
	shareSub: { fontSize: 12, fontWeight: "400", color: MUTED },
	shareTrack: { height: 6, borderRadius: 3, backgroundColor: "#EEF0F5", overflow: "hidden" },
	shareFill: { height: 6, borderRadius: 3, backgroundColor: PRIMARY },

	testBadge: { fontSize: 10, fontWeight: "900", color: "#92400E", backgroundColor: "#FEF3C7", borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2, overflow: "hidden" },
	moneyRow: { flexDirection: "row", justifyContent: "space-between", gap: 10 },
	moneyLabel: { flex: 1, fontSize: 13, color: "#374151" },
	moneyValue: { fontSize: 13, fontWeight: "700", color: INK },
	moneyTotal: { borderTopWidth: 1, borderTopColor: "#EEF0F5", paddingTop: 10 },
	moneyTotalLabel: { flex: 1, fontSize: 14, fontWeight: "800", color: INK },
	moneyTotalValue: { fontSize: 15, fontWeight: "800", color: INK },
});
