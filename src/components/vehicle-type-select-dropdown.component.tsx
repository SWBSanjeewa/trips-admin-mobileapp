import React, { memo, useCallback, useState } from "react";
import { Text, View, StyleSheet } from "react-native";
import { MaterialIcons } from "@expo/vector-icons";
import { AutocompleteDropdown } from "react-native-autocomplete-dropdown";
import { vehcileTypes, vehicleTypeIcon } from "../app/routes-common";

const PRIMARY = "#4F46E5";

type TypeColors = { color: string; tint: string };

type Props = {
	// The selected vehicle type name.
	value?: string;
	onChange: (vehicleType: string) => void;
	// Colours for a type's icon tile; defaults to indigo.
	colorsFor?: (vehicleType: string) => TypeColors;
	// The types to offer; defaults to the app's vehicle types.
	types?: { name: string; details?: string }[];
};

const defaultColors = (): TypeColors => ({ color: PRIMARY, tint: "#EEF2FF" });

/**
 * Searchable vehicle type dropdown, styled like the vehicle and transport service dropdowns.
 * A type is always required, so it has no clear button.
 */
export const VehicleTypeSelectDropdown = memo(({ value, onChange, colorsFor = defaultColors, types = vehcileTypes }: Props) => {

	const [query, setQuery] = useState("");

	const q = query.trim().toLowerCase();
	const filtered = q
		? types.filter((t) => `${t.name} ${t.details || ""}`.toLowerCase().includes(q))
		: types;
	const selected = types.find((t) => t.name === value) || null;
	const selectedColors = selected ? colorsFor(selected.name) : null;

	const onSelectItem = useCallback((item: any) => {
		if (item?.id && item.id !== value) onChange(item.id);
	}, [value, onChange]);

	const renderItem = (item: any) => {
		const t = types.find((x) => x.name === item.id);
		if (!t) return null;
		const c = colorsFor(t.name);
		const isSelected = t.name === value;
		return (
			<View style={[styles.item, isSelected && styles.itemSelected]}>
				<View style={[styles.iconTile, { backgroundColor: c.tint }]}>
					<MaterialIcons name={vehicleTypeIcon(t.name)} size={20} color={c.color} />
				</View>
				<View style={styles.itemBody}>
					<Text style={[styles.itemTitle, isSelected && { color: c.color }]} numberOfLines={1}>{t.name}</Text>
					{t.details ? <Text style={styles.itemSub} numberOfLines={1}>{t.details}</Text> : null}
				</View>
				{isSelected
					? <MaterialIcons name="check-circle" size={20} color={c.color} />
					: <MaterialIcons name="chevron-right" size={20} color="#D1D5DB" />}
			</View>
		);
	};

	return (
		<AutocompleteDropdown
			// Remount when the value changes so the input shows the selected type.
			key={value || "none"}
			dataSet={filtered.map((t) => ({ id: t.name, title: t.name }))}
			initialValue={selected ? { id: selected.name, title: selected.name } : undefined}
			useFilter={false}
			closeOnBlur={false}
			clearOnFocus={false}
			showClear={false}
			showChevron
			onChangeText={setQuery}
			onSelectItem={onSelectItem}
			inputHeight={44}
			inputContainerStyle={styles.inputContainer}
			LeftComponent={
				<View style={styles.leftIcon}>
					{selectedColors ? (
						<View style={[styles.leftTile, { backgroundColor: selectedColors.tint }]}>
							<MaterialIcons name={vehicleTypeIcon(selected?.name)} size={15} color={selectedColors.color} />
						</View>
					) : (
						<MaterialIcons name="search" size={20} color="#9CA3AF" />
					)}
				</View>
			}
			textInputProps={{
				placeholder: "Choose a vehicle type",
				placeholderTextColor: "#9CA3AF",
				autoCorrect: false,
				autoCapitalize: "none",
				style: styles.textInput,
			}}
			rightButtonsContainerStyle={styles.rightButtons}
			ChevronIconComponent={<MaterialIcons name="keyboard-arrow-down" size={22} color="#6B7280" />}
			suggestionsListMaxHeight={300}
			suggestionsListContainerStyle={styles.suggestionsList}
			renderItem={renderItem}
			ItemSeparatorComponent={<View style={styles.separator} />}
			EmptyResultComponent={
				<View style={styles.empty}>
					<MaterialIcons name="search-off" size={22} color="#9CA3AF" />
					<Text style={styles.emptyText}>No matching vehicle types</Text>
				</View>
			}
		/>
	);
});

const styles = StyleSheet.create({
	inputContainer: { backgroundColor: "#F7F9FC", borderRadius: 10, borderWidth: 1, borderColor: "#E4E9F2" },
	leftIcon: { justifyContent: "center", paddingLeft: 10 },
	leftTile: { width: 26, height: 26, borderRadius: 8, alignItems: "center", justifyContent: "center" },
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
	iconTile: { width: 40, height: 40, borderRadius: 10, alignItems: "center", justifyContent: "center", marginRight: 12 },
	itemBody: { flex: 1, marginRight: 8 },
	itemTitle: { fontSize: 14, fontWeight: "600", color: "#111827" },
	itemSub: { fontSize: 12, color: "#6B7280", marginTop: 2 },
	separator: { height: 1, backgroundColor: "#F3F4F6", marginLeft: 64 },
	empty: { alignItems: "center", paddingVertical: 18 },
	emptyText: { fontSize: 14, fontWeight: "600", color: "#374151", marginTop: 6 },
});
