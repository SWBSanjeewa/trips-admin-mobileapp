import React, { memo, useCallback, useEffect, useRef, useState } from "react";
import { Text, View, StyleSheet } from "react-native";
import { MaterialIcons } from "@expo/vector-icons";
import { AutocompleteDropdown } from "react-native-autocomplete-dropdown";
import axios, { AxiosRequestConfig, RawAxiosRequestHeaders } from "axios";
import { BASE_URL } from "../config";

const PRIMARY = "#4F46E5";
const client = axios.create({ baseURL: BASE_URL });

export type SelectedTransportService = {
	_id: string;
	name: string;
	address?: string;
	officeNumber?: string;
	themeColor?: string;
};

type Props = {
	token: string;
	// The selected transport service's _id.
	value?: string;
	// Called with the chosen service, or null when cleared.
	onChange: (service: SelectedTransportService | null) => void;
	// Picks the first service when nothing is selected yet (the old Select's behaviour).
	autoSelectFirst?: boolean;
	// With autoSelectFirst: this service (the user's default) is picked first when there is one.
	preferId?: string;
	// Called once the first load finishes, with the number of services found (-1 on failure).
	onLoaded?: (count: number) => void;
	// Changing it loads the list again, e.g. after coming back from adding a service.
	reloadKey?: number;
	// After a reload, the service with this name is chosen: a new one may not be in the first 10 listed.
	pickName?: string;
};

const initials = (name: string) =>
	(name || "?").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();

/**
 * Searchable dropdown of transport services, styled like the vehicle dropdown.
 * Typing two or more letters also searches the server, which lists at most 10 services otherwise.
 */
export const TransportServiceSelectDropdown = memo(({ token, value, onChange, autoSelectFirst, preferId, onLoaded, reloadKey, pickName }: Props) => {

	const [services, setServices] = useState<SelectedTransportService[]>([]);
	// Services seen so far, so the selected one can still be shown after a search narrows the list.
	const known = useRef<Record<string, SelectedTransportService>>({});
	const [loading, setLoading] = useState(false);
	const [query, setQuery] = useState("");
	const [error, setError] = useState("");
	const [ready, setReady] = useState(false);
	const searchSeq = useRef(0);

	const config = (): AxiosRequestConfig => ({
		headers: { Accept: "application/json", token } as RawAxiosRequestHeaders,
	});

	const remember = (list: SelectedTransportService[]) => {
		list.forEach((s) => { known.current[s._id] = s; });
	};

	const fetchList = async (q: string): Promise<SelectedTransportService[]> => {
		const response = await client.get(`/transportServices/list`, { ...config(), params: q ? { q } : undefined });
		const list = Array.isArray(response.data) ? response.data.filter((s: any) => s && s._id) : [];
		remember(list);
		return list;
	};

	const initialLoad = async () => {
		setLoading(true);
		setError("");
		try {
			let list = await fetchList("");
			// The default service may not be among the first ones listed.
			let preferred = preferId ? list.find((s) => s._id === preferId) : undefined;
			if (preferId && !preferred && autoSelectFirst && !value) {
				try {
					const { data } = await client.get(`/transportServices/${preferId}`, config());
					if (data && data._id && data.name) {
						preferred = { _id: data._id, name: data.name, address: data.address, officeNumber: data.officeNumber, themeColor: data.themeColor } as SelectedTransportService;
						remember([preferred]);
						list = [preferred, ...list];
					}
				} catch (err) {
					console.log("Default transport service", err);
				}
			}
			setServices(list);
			if (autoSelectFirst && !value && list.length > 0) onChange(preferred || list[0]);
			onLoaded && onLoaded(list.length);
		} catch (err) {
			console.log(err);
			setError("Couldn't load transport services");
			onLoaded && onLoaded(-1);
		} finally {
			setLoading(false);
			setReady(true);
		}
	};

	useEffect(() => { initialLoad(); }, []);

	useEffect(() => {
		if (!reloadKey) return;
		(async () => {
			setLoading(true);
			setError("");
			try {
				const list = await fetchList("");
				const name = (pickName || "").trim();
				const found = name ? (await fetchList(name)).find((s) => (s.name || "").trim().toLowerCase() === name.toLowerCase()) : undefined;
				setServices(found && !list.some((s) => s._id === found._id) ? [found, ...list] : list);
				onLoaded && onLoaded(list.length || (found ? 1 : 0));
				if (found) onChange(found);
			} catch (err) {
				console.log(err);
				setError("Couldn't load transport services");
			} finally {
				setLoading(false);
			}
		})();
	}, [reloadKey]);

	const onChangeText = useCallback(async (text: string) => {
		setQuery(text);
		const q = text.trim();
		if (q.length < 2) return;
		const seq = ++searchSeq.current;
		setLoading(true);
		try {
			const list = await fetchList(q);
			if (seq === searchSeq.current) setServices((prev) => {
				const merged = [...prev];
				list.forEach((s) => { if (!merged.some((m) => m._id === s._id)) merged.push(s); });
				return merged;
			});
		} catch (err) {
			console.log(err);
		} finally {
			if (seq === searchSeq.current) setLoading(false);
		}
	}, []);

	const q = query.trim().toLowerCase();
	const filtered = q
		? services.filter((s) => `${s.name} ${s.address || ""}`.toLowerCase().includes(q))
		: services;
	const selected = (value && known.current[value]) || null;

	const onSelectItem = useCallback((item: any) => {
		if (!item) return;
		const service = known.current[item.id];
		if (service && service._id !== value) onChange(service);
	}, [value, onChange]);

	const onClear = useCallback(() => {
		setQuery("");
		onChange(null);
	}, [onChange]);

	const renderItem = (item: any) => {
		const s = known.current[item.id];
		if (!s) return null;
		const isSelected = s._id === value;
		const color = s.themeColor || PRIMARY;
		return (
			<View style={[styles.item, isSelected && styles.itemSelected]}>
				<View style={[styles.avatar, { backgroundColor: color }]}>
					<Text style={styles.avatarText}>{initials(s.name)}</Text>
				</View>
				<View style={styles.itemBody}>
					<Text style={styles.itemTitle} numberOfLines={1}>{s.name}</Text>
					{s.address || s.officeNumber ? (
						<View style={styles.metaRow}>
							{s.address ? (
								<>
									<MaterialIcons name="place" size={12} color="#9CA3AF" />
									<Text style={styles.metaText} numberOfLines={1}>{s.address}</Text>
								</>
							) : null}
							{s.officeNumber ? (
								<>
									<MaterialIcons name="call" size={12} color="#9CA3AF" style={{ marginLeft: s.address ? 6 : 0 }} />
									<Text style={styles.metaText} numberOfLines={1}>{s.officeNumber}</Text>
								</>
							) : null}
						</View>
					) : null}
				</View>
				{isSelected
					? <MaterialIcons name="check-circle" size={20} color={PRIMARY} />
					: <MaterialIcons name="chevron-right" size={20} color="#D1D5DB" />}
			</View>
		);
	};

	return (
		<View>
			<AutocompleteDropdown
				// Remount once loaded and when the selection changes so the selected name is shown.
				key={`${ready}_${value || ""}`}
				dataSet={filtered.map((s) => ({ id: s._id, title: s.name }))}
				initialValue={selected ? { id: selected._id, title: selected.name } : undefined}
				useFilter={false}
				closeOnBlur={false}
				clearOnFocus={false}
				showChevron
				loading={loading}
				onChangeText={onChangeText}
				onSelectItem={onSelectItem}
				onClear={onClear}
				inputHeight={44}
				inputContainerStyle={styles.inputContainer}
				LeftComponent={
					<View style={styles.leftIcon}>
						{selected ? (
							<View style={[styles.dot, { backgroundColor: selected.themeColor || PRIMARY }]} />
						) : (
							<MaterialIcons name="search" size={20} color="#9CA3AF" />
						)}
					</View>
				}
				textInputProps={{
					placeholder: "Search transport services",
					placeholderTextColor: "#9CA3AF",
					autoCorrect: false,
					autoCapitalize: "none",
					style: styles.textInput,
				}}
				rightButtonsContainerStyle={styles.rightButtons}
				ChevronIconComponent={<MaterialIcons name="keyboard-arrow-down" size={22} color="#6B7280" />}
				ClearIconComponent={<MaterialIcons name="cancel" size={18} color="#9CA3AF" />}
				suggestionsListMaxHeight={300}
				suggestionsListContainerStyle={styles.suggestionsList}
				renderItem={renderItem}
				ItemSeparatorComponent={<View style={styles.separator} />}
				EmptyResultComponent={
					<View style={styles.empty}>
						<MaterialIcons name="search-off" size={22} color="#9CA3AF" />
						<Text style={styles.emptyText}>No transport services found</Text>
						<Text style={styles.emptyHint}>Type at least 2 letters to search</Text>
					</View>
				}
			/>
			{error ? <Text style={styles.error} onPress={initialLoad}>{error}. Tap to retry.</Text> : null}
		</View>
	);
});

const styles = StyleSheet.create({
	inputContainer: { backgroundColor: "#F7F9FC", borderRadius: 10, borderWidth: 1, borderColor: "#E4E9F2" },
	leftIcon: { justifyContent: "center", paddingLeft: 12 },
	dot: { width: 12, height: 12, borderRadius: 6, marginHorizontal: 4 },
	textInput: { fontSize: 14, color: "#111827", paddingLeft: 8 },
	rightButtons: { right: 6, height: 44, alignSelf: "center" },
	suggestionsList: {
		backgroundColor: "#FFFFFF",
		borderRadius: 12,
		borderWidth: 1,
		borderColor: "#EEF0F5",
		marginTop: 6,
		paddingVertical: 4,
		shadowColor: "#1E1B4B",
		shadowOffset: { width: 0, height: 8 },
		shadowOpacity: 0.12,
		shadowRadius: 16,
		elevation: 8,
	},
	item: { flexDirection: "row", alignItems: "center", paddingHorizontal: 12, paddingVertical: 10 },
	itemSelected: { backgroundColor: "#EEF2FF" },
	avatar: { width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center", marginRight: 12 },
	avatarText: { color: "#FFFFFF", fontSize: 14, fontWeight: "800" },
	itemBody: { flex: 1, marginRight: 8 },
	itemTitle: { fontSize: 14, fontWeight: "600", color: "#111827" },
	metaRow: { flexDirection: "row", alignItems: "center", marginTop: 3, gap: 3 },
	metaText: { fontSize: 12, color: "#6B7280", flexShrink: 1 },
	separator: { height: 1, backgroundColor: "#F3F4F6", marginLeft: 64 },
	empty: { alignItems: "center", paddingVertical: 18 },
	emptyText: { fontSize: 14, fontWeight: "600", color: "#374151", marginTop: 6 },
	emptyHint: { fontSize: 12, color: "#9CA3AF", marginTop: 2 },
	error: { marginTop: 6, fontSize: 12, color: "#DC2626" },
});
