import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Keyboard, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";

const PRIMARY = "#4F46E5";
export const FROM_COLOR = "#059669";
export const TO_COLOR = "#DC2626";

export const normal = (name: any): string => String(name ?? "").trim().toLowerCase();
// A bus matches when one of its stop lists has From, and To later on; with one stop given, when it stops there.
export const runsBetween = (lists: string[][], from: string, to: string): boolean => {
	const f = normal(from), t = normal(to);
	return lists.some((list) => {
		const names = list.map(normal);
		if (!t) return names.some((n) => n.includes(f));
		if (!f) return names.some((n) => n.includes(t));
		const i = names.findIndex((n) => n.includes(f));
		return i >= 0 && names.slice(i + 1).some((n) => n.includes(t));
	});
};

/** Up to six of `names` that contain what was typed, those starting with it first. */
export const suggestNames = (names: string[], q: string): string[] => {
	const typed = normal(q);
	const found = new Map<string, string>();
	names.forEach((name) => {
		const key = normal(name);
		if (key && key.includes(typed) && !found.has(key)) found.set(key, String(name).trim());
	});
	const first = (name: string) => (normal(name).startsWith(typed) ? 0 : 1);
	return [...found.values()].sort((a, b) => first(a) - first(b) || a.localeCompare(b)).slice(0, 6);
};

/** Stop names that match what was typed. */
export type StopSuggester = (typed: string) => Promise<string[]>;

/**
 * A stop name, with matching stops offered under it as you type. With onAnywhereChange, an "Anywhere" button
 * stands for any stop; while chosen, the field shows "Anywhere" and a tap on it goes back to typing.
 */
const StopField = ({ label, color, icon, example, value, onChange, suggest, anywhere = false, onAnywhereChange }: {
	label: string; color: string; icon: any; example: string; value: string; onChange: (value: string) => void; suggest: StopSuggester;
	anywhere?: boolean; onAnywhereChange?: (anywhere: boolean) => void;
}) => {
	const [focused, setFocused] = useState(false);
	const [suggestions, setSuggestions] = useState<string[]>([]);
	const [looking, setLooking] = useState(false);
	const asked = useRef("");

	// Asks a moment after typing stops; only the latest answer counts.
	useEffect(() => {
		const q = value.trim();
		if (!focused || anywhere || q.length < 2) {
			asked.current = "";
			setSuggestions([]);
			setLooking(false);
			return;
		}
		const timer = setTimeout(async () => {
			asked.current = q;
			setLooking(true);
			try {
				const names = (await suggest(q)).filter((name) => typeof name === "string" && name);
				if (asked.current !== q) return;
				// A stop already typed out in full needs no list.
				setSuggestions(names.length === 1 && names[0].toLowerCase() === q.toLowerCase() ? [] : names);
			} catch (err) {
				console.log("Stop suggestions", err);
				if (asked.current === q) setSuggestions([]);
			} finally {
				if (asked.current === q) setLooking(false);
			}
		}, 300);
		return () => clearTimeout(timer);
	}, [value, focused, anywhere]);

	const pick = (name: string) => {
		asked.current = "";
		setSuggestions([]);
		onChange(name);
		Keyboard.dismiss();
	};

	const chooseAnywhere = () => {
		asked.current = "";
		setSuggestions([]);
		onChange("");
		onAnywhereChange?.(true);
		Keyboard.dismiss();
	};

	if (anywhere) {
		return (
			<View style={styles.stopRow}>
				<View style={styles.stopMarker}>
					<MaterialIcons name={icon} size={18} color={color} />
				</View>
				<TouchableOpacity style={[styles.stopInputBox, styles.anywhereBox]} onPress={() => onAnywhereChange?.(false)} activeOpacity={0.8}
					accessibilityRole="button" accessibilityLabel={`${label}: anywhere. Tap to type a stop instead.`}>
					<Text style={styles.stopLabel}>{label}</Text>
					<View style={styles.anywhereValue}>
						<MaterialIcons name="public" size={16} color={PRIMARY} />
						<Text style={styles.anywhereText}>Anywhere</Text>
					</View>
				</TouchableOpacity>
				<TouchableOpacity style={styles.stopAction} onPress={() => onAnywhereChange?.(false)} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Type a ${label} stop instead`}>
					<MaterialIcons name="edit" size={17} color={PRIMARY} />
				</TouchableOpacity>
			</View>
		);
	}

	return (
		<View>
			<View style={styles.stopRow}>
				<View style={styles.stopMarker}>
					<MaterialIcons name={icon} size={18} color={color} />
				</View>
				<View style={[styles.stopInputBox, focused && styles.stopInputBoxFocused, !!onAnywhereChange && styles.stopInputBoxWithChip]}>
					<Text style={styles.stopLabel}>{label}</Text>
					<TextInput
						style={styles.stopInput}
						value={value}
						onChangeText={onChange}
						placeholder={`Type a stop, e.g. ${example}`}
						placeholderTextColor="#9CA3AF"
						autoCorrect={false}
						autoCapitalize="words"
						returnKeyType="done"
						onFocus={() => setFocused(true)}
						onBlur={() => setFocused(false)}
						accessibilityLabel={`${label} stop`} />
				</View>
				{looking ? (
					<ActivityIndicator style={styles.stopAction} size="small" color={PRIMARY} />
				) : value ? (
					<TouchableOpacity style={styles.stopAction} onPress={() => onChange("")} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Clear ${label}`}>
						<MaterialIcons name="cancel" size={18} color="#9CA3AF" />
					</TouchableOpacity>
				) : onAnywhereChange ? (
					<TouchableOpacity style={[styles.stopAction, styles.anywhereChip]} onPress={chooseAnywhere} hitSlop={6}
						accessibilityRole="button" accessibilityLabel={`${label} anywhere`}>
						<MaterialIcons name="public" size={13} color={PRIMARY} />
						<Text style={styles.anywhereChipText}>Anywhere</Text>
					</TouchableOpacity>
				) : null}
			</View>
			{focused && suggestions.length > 0 ? (
				<View style={styles.suggestions}>
					{suggestions.map((name) => (
						<TouchableOpacity key={name} style={styles.suggestion} onPress={() => pick(name)} activeOpacity={0.7} accessibilityRole="button">
							<MaterialIcons name="place" size={16} color="#9CA3AF" />
							<Text style={styles.suggestionText} numberOfLines={1}>{name}</Text>
						</TouchableOpacity>
					))}
				</View>
			) : null}
		</View>
	);
};

/**
 * From and To stops with a swap button and a Search button; `children` goes between the stops and the button.
 * With `anywhere` (and its onChange), each stop can also be Anywhere: any stop; both Anywhere searches everything.
 */
export type Anywhere = { from: boolean; to: boolean };
export const StopSearchPanel = ({ title, from, to, onFromChange, onToChange, suggest, onSearch, onClose, busy, buttonText, requireBoth = true, anywhere, onAnywhereChange, children }: {
	title: string; from: string; to: string; onFromChange: (v: string) => void; onToChange: (v: string) => void; suggest: StopSuggester;
	onSearch: () => void; onClose: () => void; busy?: boolean; buttonText: string;
	// Both stops are needed, or one is enough.
	requireBoth?: boolean;
	anywhere?: Anywhere; onAnywhereChange?: (anywhere: Anywhere) => void;
	children?: React.ReactNode;
}) => {
	const f = from.trim(), t = to.trim();
	const fromAny = !!anywhere?.from, toAny = !!anywhere?.to;
	const same = !!f && !!t && f.toLowerCase() === t.toLowerCase();
	const fromSet = !!f || fromAny, toSet = !!t || toAny;
	const canSearch = !same && (requireBoth ? fromSet && toSet : fromSet || toSet);
	const onSwap = () => {
		const old = from; onFromChange(to); onToChange(old);
		if (onAnywhereChange && fromAny !== toAny) onAnywhereChange({ from: toAny, to: fromAny });
	};
	const search = () => { if (!canSearch) return; Keyboard.dismiss(); onSearch(); };

	return (
		<View style={styles.panel}>
			<View style={styles.panelHeader}>
				<Text style={styles.panelTitle}>{title}</Text>
				<TouchableOpacity style={styles.panelClose} onPress={onClose} hitSlop={8} accessibilityRole="button" accessibilityLabel="Close search">
					<MaterialIcons name="close" size={18} color="#6B7280" />
				</TouchableOpacity>
			</View>
			<View style={styles.stops}>
				<View style={{ flex: 1 }}>
					<StopField label="From" color={FROM_COLOR} icon="trip-origin" example="Colombo" value={from} onChange={onFromChange} suggest={suggest}
						anywhere={fromAny} onAnywhereChange={onAnywhereChange ? (on) => onAnywhereChange({ from: on, to: toAny }) : undefined} />
					<View style={styles.connector} />
					<StopField label="To" color={TO_COLOR} icon="place" example="Kandy" value={to} onChange={onToChange} suggest={suggest}
						anywhere={toAny} onAnywhereChange={onAnywhereChange ? (on) => onAnywhereChange({ from: fromAny, to: on }) : undefined} />
				</View>
				<TouchableOpacity style={styles.swap} onPress={onSwap} disabled={!fromSet && !toSet} activeOpacity={0.8} accessibilityRole="button" accessibilityLabel="Swap From and To">
					<MaterialIcons name="swap-vert" size={22} color={PRIMARY} />
				</TouchableOpacity>
			</View>
			{same ? <Text style={styles.panelHint}>From and To must be different stops.</Text> : null}
			{children}
			<TouchableOpacity style={[styles.searchButton, !canSearch && styles.searchButtonOff]} onPress={search} disabled={!canSearch || busy}
				activeOpacity={0.85} accessibilityRole="button" accessibilityState={{ disabled: !canSearch }}>
				{busy ? <ActivityIndicator size="small" color="#FFFFFF" /> : <MaterialIcons name="search" size={20} color="#FFFFFF" />}
				<Text style={styles.searchButtonText}>{buttonText}</Text>
			</TouchableOpacity>
		</View>
	);
};

/** "3 routes found" and what was searched. The search panel's close button clears a search; `onClear` is for a filter set
 * while the panel is closed. */
export const SearchResultsHeader = ({ count, noun, searched, onClear }: { count: number; noun: [string, string]; searched?: string; onClear?: () => void }) => (
	<View style={styles.resultsHeader}>
		<View style={{ flex: 1 }}>
			<Text style={styles.resultsCount}>{count} {count === 1 ? noun[0] : noun[1]}{searched ? " found" : ""}</Text>
			{searched ? <Text style={styles.resultsFor} numberOfLines={1}>{searched}</Text> : null}
		</View>
		{onClear ? (
			<TouchableOpacity style={styles.clearLink} onPress={onClear} hitSlop={8} accessibilityRole="button">
				<MaterialIcons name="close" size={14} color={PRIMARY} />
				<Text style={styles.clearLinkText}>Clear</Text>
			</TouchableOpacity>
		) : null}
	</View>
);

const styles = StyleSheet.create({
	panel: {
		backgroundColor: "#FFFFFF", borderRadius: 18, padding: 14, marginBottom: 12,
		shadowColor: "#312E81", shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.08, shadowRadius: 10, elevation: 3,
	},
	panelHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 10 },
	panelTitle: { fontSize: 16, fontWeight: "800", color: "#1E1B4B" },
	panelClose: { width: 30, height: 30, borderRadius: 15, backgroundColor: "#F3F4F6", alignItems: "center", justifyContent: "center" },
	stops: { flexDirection: "row", alignItems: "center" },
	stopRow: { flexDirection: "row", alignItems: "center" },
	stopMarker: { width: 28, alignItems: "center" },
	stopInputBox: { flex: 1, borderRadius: 12, borderWidth: 1, borderColor: "#E4E9F2", backgroundColor: "#F7F9FC", paddingHorizontal: 12, paddingTop: 6, paddingBottom: 4, marginLeft: 6 },
	stopInputBoxFocused: { borderColor: PRIMARY, backgroundColor: "#FFFFFF" },
	stopLabel: { fontSize: 11, fontWeight: "700", color: "#6B7280", letterSpacing: 0.4, textTransform: "uppercase" },
	stopInput: { fontSize: 15, fontWeight: "600", color: "#111827", paddingVertical: 4, paddingHorizontal: 0, minHeight: 28 },
	stopAction: { position: "absolute", right: 10, top: 0, bottom: 0, justifyContent: "center" },
	stopInputBoxWithChip: { paddingRight: 96 },
	anywhereChip: { top: 12, bottom: 12, flexDirection: "row", alignItems: "center", gap: 3, paddingHorizontal: 8, borderRadius: 999, backgroundColor: "#EEF2FF" },
	anywhereChipText: { fontSize: 12, fontWeight: "700", color: PRIMARY },
	anywhereBox: { borderColor: "#C7D2FE", backgroundColor: "#EEF2FF" },
	anywhereValue: { flexDirection: "row", alignItems: "center", gap: 5, minHeight: 28, paddingVertical: 4 },
	anywhereText: { fontSize: 15, fontWeight: "700", color: PRIMARY },
	// The dotted line from the From marker down to the To marker.
	connector: { width: 0, height: 14, marginLeft: 13, borderLeftWidth: 2, borderColor: "#D1D5DB", borderStyle: "dotted" },
	suggestions: { marginLeft: 34, marginTop: 4, borderRadius: 12, borderWidth: 1, borderColor: "#EEF0F5", backgroundColor: "#FFFFFF", overflow: "hidden" },
	suggestion: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: "#F3F4F6" },
	suggestionText: { flex: 1, fontSize: 14, color: "#1F2937" },
	swap: { width: 40, height: 40, borderRadius: 20, marginLeft: 8, backgroundColor: "#EEF2FF", alignItems: "center", justifyContent: "center" },
	panelHint: { marginTop: 10, fontSize: 12, color: "#B45309" },
	searchButton: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, height: 48, borderRadius: 14, backgroundColor: PRIMARY, marginTop: 14 },
	searchButtonOff: { backgroundColor: "#A5B4FC" },
	searchButtonText: { fontSize: 15, fontWeight: "700", color: "#FFFFFF" },

	resultsHeader: { flexDirection: "row", alignItems: "center", marginBottom: 8, marginHorizontal: 4 },
	clearLink: { flexDirection: "row", alignItems: "center", gap: 2, paddingHorizontal: 10, height: 30, borderRadius: 15, backgroundColor: "#EEF2FF" },
	clearLinkText: { fontSize: 12, fontWeight: "700", color: PRIMARY },
	resultsCount: { fontSize: 13, fontWeight: "700", color: "#6B7280", letterSpacing: 0.3 },
	resultsFor: { marginTop: 2, fontSize: 15, fontWeight: "800", color: "#1E1B4B" },
});
