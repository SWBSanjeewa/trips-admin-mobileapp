import React, { memo, useCallback, useState } from "react";
import { Text, View, StyleSheet } from "react-native";
import { MaterialIcons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { AutocompleteDropdown } from "react-native-autocomplete-dropdown";
import { getSeatLayoutCapacity } from "../app/seat-layout-capacity";
import { seatLayoutPhotoUrl } from "./vehicle-select-dropdown.component";

const PRIMARY = "#4F46E5";

export const seatLayoutKey = (l: any): string => l?.id || l?._id || "";

type Props = {
	// The layouts to offer (already loaded by the screen).
	layouts: any[];
	// The selected layout id; "" for none.
	value?: string;
	onChange: (layoutId: string) => void;
};

const describe = (l: any) =>
	`${Number(l.noOfColumnsLeft) || 0}+${Number(l.noOfColumnsRight) || 0} · ${Number(l.noOfRows) || 0} rows`;

/**
 * Searchable seat layout dropdown, styled like the vehicle and vehicle type dropdowns.
 * A seat layout is optional, so the clear button removes the selection.
 */
export const SeatLayoutSelectDropdown = memo(({ layouts, value, onChange }: Props) => {

	const [query, setQuery] = useState("");
	const [failedPhotos, setFailedPhotos] = useState<string[]>([]);

	const q = query.trim().toLowerCase();
	const filtered = q
		? layouts.filter((l) => `${l.title || ""} ${describe(l)} ${getSeatLayoutCapacity(l)}`.toLowerCase().includes(q))
		: layouts;
	const selected = value ? layouts.find((l) => seatLayoutKey(l) === value) || null : null;

	const onSelectItem = useCallback((item: any) => {
		if (item?.id && item.id !== value) onChange(item.id);
	}, [value, onChange]);

	const onClear = useCallback(() => {
		if (value) onChange("");
	}, [value, onChange]);

	const renderThumb = (l: any) => {
		const uri = seatLayoutPhotoUrl(seatLayoutKey(l));
		if (!uri || failedPhotos.includes(uri)) {
			return (
				<View style={[styles.thumb, styles.thumbPlaceholder]}>
					<MaterialIcons name="event-seat" size={24} color="#A5B4FC" />
				</View>
			);
		}
		return (
			<Image
				source={{ uri }}
				style={styles.thumb}
				contentFit="cover"
				transition={120}
				onError={() => setFailedPhotos((prev) => (prev.includes(uri) ? prev : [...prev, uri]))} />
		);
	};

	const renderItem = (item: any) => {
		const l = layouts.find((x) => seatLayoutKey(x) === item.id);
		if (!l) return null;
		const isSelected = seatLayoutKey(l) === value;
		return (
			<View style={[styles.item, isSelected && styles.itemSelected]}>
				{renderThumb(l)}
				<View style={styles.itemBody}>
					<Text style={[styles.itemTitle, isSelected && { color: PRIMARY }]} numberOfLines={1}>
						{l.title || "Untitled layout"}
					</Text>
					<View style={styles.metaRow}>
						<View style={styles.pill}>
							<MaterialIcons name="event-seat" size={12} color={PRIMARY} />
							<Text style={styles.pillText}>{getSeatLayoutCapacity(l)} seats</Text>
						</View>
						<Text style={styles.itemSub} numberOfLines={1}>
							{describe(l)}{l.transportServiceId ? " · this service" : ""}
						</Text>
					</View>
				</View>
				{isSelected
					? <MaterialIcons name="check-circle" size={20} color={PRIMARY} />
					: <MaterialIcons name="chevron-right" size={20} color="#D1D5DB" />}
			</View>
		);
	};

	if (layouts.length === 0) {
		return (
			<View style={styles.inlineEmpty}>
				<MaterialIcons name="grid-view" size={20} color="#9CA3AF" />
				<Text style={styles.inlineEmptyText}>No seat layouts yet. Create one from Vehicle Seat Layouts.</Text>
			</View>
		);
	}

	return (
		<AutocompleteDropdown
			// Remount when the value changes so the input shows the selected layout.
			key={value || "none"}
			dataSet={filtered.map((l) => ({ id: seatLayoutKey(l), title: l.title || "Untitled layout" }))}
			initialValue={selected ? { id: seatLayoutKey(selected), title: selected.title || "Untitled layout" } : undefined}
			useFilter={false}
			closeOnBlur={false}
			clearOnFocus={false}
			showClear={!!value}
			showChevron
			onChangeText={setQuery}
			onSelectItem={onSelectItem}
			onClear={onClear}
			inputHeight={44}
			inputContainerStyle={styles.inputContainer}
			LeftComponent={
				<View style={styles.leftIcon}>
					<MaterialIcons name={selected ? "event-seat" : "search"} size={20} color={selected ? PRIMARY : "#9CA3AF"} />
				</View>
			}
			textInputProps={{
				placeholder: "Choose a seat layout (optional)",
				placeholderTextColor: "#9CA3AF",
				autoCorrect: false,
				autoCapitalize: "none",
				style: styles.textInput,
			}}
			rightButtonsContainerStyle={styles.rightButtons}
			ChevronIconComponent={<MaterialIcons name="keyboard-arrow-down" size={22} color="#6B7280" />}
			ClearIconComponent={<MaterialIcons name="cancel" size={18} color="#9CA3AF" />}
			suggestionsListMaxHeight={320}
			suggestionsListContainerStyle={styles.suggestionsList}
			renderItem={renderItem}
			ItemSeparatorComponent={<View style={styles.separator} />}
			EmptyResultComponent={
				<View style={styles.empty}>
					<MaterialIcons name="search-off" size={22} color="#9CA3AF" />
					<Text style={styles.emptyText}>No matching seat layouts</Text>
				</View>
			}
		/>
	);
});

const styles = StyleSheet.create({
	inputContainer: { backgroundColor: "#F7F9FC", borderRadius: 10, borderWidth: 1, borderColor: "#E4E9F2" },
	leftIcon: { justifyContent: "center", paddingLeft: 10 },
	textInput: { fontSize: 14, color: "#111827", paddingLeft: 8, fontWeight: "600" },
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
	itemSelected: { backgroundColor: "#F5F7FF" },
	thumb: { width: 56, height: 56, borderRadius: 10, marginRight: 12, backgroundColor: "#EEF2FF" },
	thumbPlaceholder: { alignItems: "center", justifyContent: "center" },
	itemBody: { flex: 1, marginRight: 8 },
	itemTitle: { fontSize: 14, fontWeight: "600", color: "#111827" },
	metaRow: { flexDirection: "row", alignItems: "center", marginTop: 4 },
	pill: {
		flexDirection: "row", alignItems: "center", backgroundColor: "#EEF2FF",
		borderRadius: 999, paddingHorizontal: 7, paddingVertical: 2, marginRight: 6,
	},
	pillText: { color: PRIMARY, fontSize: 11, fontWeight: "700", marginLeft: 3 },
	itemSub: { flex: 1, fontSize: 12, color: "#6B7280" },
	separator: { height: 1, backgroundColor: "#F3F4F6", marginLeft: 80 },
	empty: { alignItems: "center", paddingVertical: 18 },
	emptyText: { fontSize: 14, fontWeight: "600", color: "#374151", marginTop: 6 },
	inlineEmpty: { flexDirection: "row", alignItems: "center" },
	inlineEmptyText: { flex: 1, marginLeft: 8, color: "#6B7280", fontSize: 13 },
});
