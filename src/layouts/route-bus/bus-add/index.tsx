import React, { useEffect, useState, useRef } from "react";
import { StyleSheet, View, Text as RNText, TextInput, TouchableOpacity, ActivityIndicator, Alert } from "react-native";
import { observer } from "mobx-react";
import { useStore } from "mobx-store-provider";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import axios, { AxiosRequestConfig, RawAxiosRequestHeaders } from "axios";
import { GooglePlacesAutocomplete } from "react-native-google-places-autocomplete";
import { LinearGradient } from "expo-linear-gradient";
import { TimerPickerModal } from "react-native-timer-picker";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import AppStore from "../../../store/AppStore";
import { routeBusTypes, operatorTypes, transportAuthorityTypes } from "../../../app/routes-common";
import { getComfortClassStyle } from "../../../app/schedule-format";
import { BASE_URL } from "../../../config";

const PRIMARY = "#4F46E5";
const GOOGLE_PLACES_KEY = "AIzaSyDmFlx79dIq9lzTupQGttpE8m8eQ5ZS5yA";

const OPERATOR_ICONS: Record<string, keyof typeof MaterialIcons.glyphMap> = {
	Private: "business",
	SLTB: "account-balance",
	Combined: "groups",
};

type Errors = { title?: string; routeNo?: string; stops?: string };

const RouteBusAdd = ({ navigation }): React.ReactElement => {

	const appStore = useStore(AppStore);
	const routeBus = appStore.routeBus;
	const insets = useSafeAreaInsets();
	const refAutoComplete = useRef<any>(null);

	const [errors, setErrors] = useState<Errors>({});
	const [focused, setFocused] = useState("");
	const [submitting, setSubmitting] = useState(false);
	// Index of the stop a new place is inserted after; -1 adds to the end.
	const [insertAfter, setInsertAfter] = useState(-1);
	const [runningTimePickerVisible, setRunningTimePickerVisible] = useState(false);
	const [initialRunningTime, setInitialRunningTime] = useState({ hours: 0, minutes: 0 });

	const client = axios.create({ baseURL: BASE_URL });

	// reset() clears these to "", so start from the first option of each list.
	useEffect(() => {
		if (!routeBus.typeOfService) routeBus.setTypeOfService(routeBusTypes[0].name);
		if (!routeBus.operator) routeBus.setOperator(operatorTypes[0].name);
		if (!routeBus.transportAuthority) routeBus.setTransportAuthority(transportAuthorityTypes[0].name);
	}, []);

	const stops: any[] = routeBus.stoppingPlaces.slice();
	const journeyStops = routeBus.journey?.stoppings?.length || 0;
	const journeySchedules = routeBus.journey?.schedules?.length || 0;
	const returnStops = routeBus.returnJourney?.stoppings?.length || 0;
	const returnSchedules = routeBus.returnJourney?.schedules?.length || 0;

	const validate = (): boolean => {
		const e: Errors = {};
		if (!routeBus.title?.trim()) e.title = "Give the route a name, e.g. Kandy to Colombo";
		if (!routeBus.routeNo?.trim()) e.routeNo = "Route number is required";
		if (stops.length < 2) e.stops = "Add at least the start and end stops";
		setErrors(e);
		return Object.keys(e).length === 0;
	};

	const onCreatePress = async () => {
		if (!validate()) {
			Alert.alert("Can't create yet", "Fix the highlighted items first.");
			return;
		}
		const config: AxiosRequestConfig = {
			headers: { Accept: "application/json", token: appStore.user.accessToken } as RawAxiosRequestHeaders,
		};
		setSubmitting(true);
		try {
			const response = await client.post(`/routebuses/create`, routeBus, config);
			if (response.data?.success === "false") {
				Alert.alert("Could not create", response.data?.message || "Please try again.");
				return;
			}
			routeBus.reset();
			navigation.popTo("RouteBusList", { reload: true, routeType: "route" });
		} catch (err) {
			console.log(err);
			Alert.alert("Could not create", "Please check your connection and try again.");
		} finally {
			setSubmitting(false);
		}
	};

	const onPlacePicked = (data: any, details: any) => {
		if (!details?.geometry?.location) return;
		let place = data.description || "";
		if (place.indexOf(",") > 0) place = place.slice(0, place.indexOf(","));
		const { lat, lng } = details.geometry.location;
		if (insertAfter >= 0 && insertAfter < stops.length) {
			routeBus.addStoppingPlaceAtIndex(place, lat, lng, insertAfter + 1);
			setInsertAfter(-1);
		} else {
			routeBus.addStoppingPlace(place, lat, lng);
		}
		refAutoComplete.current?.setAddressText("");
		if (errors.stops) setErrors(e => ({ ...e, stops: undefined }));
	};

	const onRemoveStop = (index: number) => {
		routeBus.deleteStoppingPlaceByIndex(index);
		if (insertAfter >= index) setInsertAfter(-1);
	};

	// ---------- render helpers ----------

	const renderInput = (
		key: "title" | "routeNo" | "distance",
		label: string,
		placeholder: string,
		icon: keyof typeof MaterialIcons.glyphMap,
		opts: { keyboardType?: any; suffix?: string; autoCapitalize?: any } = {}
	) => {
		const error = (errors as any)[key];
		const value = (routeBus as any)[key] || "";
		const onChange = (text: string) => {
			if (key === "title") routeBus.setTitle(text);
			else if (key === "routeNo") routeBus.setRouteNo(text);
			else routeBus.setDistance(text.replace(/[^0-9.]/g, ""));
			if (error) setErrors(e => ({ ...e, [key]: undefined }));
		};
		return (
			<View style={styles.field}>
				<RNText style={styles.fieldLabel}>{label}</RNText>
				<View style={[styles.inputWrap, focused === key && styles.inputWrapFocus, !!error && styles.inputWrapError]}>
					<MaterialIcons name={icon} size={18} color={error ? "#DC2626" : focused === key ? PRIMARY : "#9CA3AF"} />
					<TextInput
						style={styles.input}
						value={value}
						onChangeText={onChange}
						placeholder={placeholder}
						placeholderTextColor="#9CA3AF"
						keyboardType={opts.keyboardType}
						autoCapitalize={opts.autoCapitalize}
						onFocus={() => setFocused(key)}
						onBlur={() => setFocused("")}
						selectionColor={PRIMARY}
						cursorColor={PRIMARY} />
					{!!opts.suffix && <RNText style={styles.inputSuffix}>{opts.suffix}</RNText>}
				</View>
				{!!error && <RNText style={styles.errorText}>{error}</RNText>}
			</View>
		);
	};

	const renderJourneyRow = (
		title: string,
		subtitle: string,
		icon: keyof typeof MaterialIcons.glyphMap,
		color: string,
		tint: string,
		stopCount: number,
		scheduleCount: number,
		journeyType: string,
		last = false
	) => (
		<TouchableOpacity
			style={[styles.row, !last && styles.rowDivider]}
			onPress={() => navigation.navigate("RouteBusJourneyAdd", { journeyType })}
			activeOpacity={0.8}
			accessibilityRole="button">
			<View style={[styles.rowIcon, { backgroundColor: tint }]}>
				<MaterialIcons name={icon} size={20} color={color} />
			</View>
			<View style={{ flex: 1 }}>
				<RNText style={styles.rowTitle}>{title}</RNText>
				<RNText style={styles.rowSubtitle}>
					{stopCount === 0 && scheduleCount === 0
						? subtitle
						: `${stopCount} ${stopCount === 1 ? "stop" : "stops"} · ${scheduleCount} ${scheduleCount === 1 ? "schedule" : "schedules"}`}
				</RNText>
			</View>
			<MaterialIcons name="chevron-right" size={22} color="#9CA3AF" />
		</TouchableOpacity>
	);

	const service = getComfortClassStyle(routeBus.typeOfService);
	const firstStop = stops[0]?.place;
	const lastStop = stops.length > 1 ? stops[stops.length - 1]?.place : "";

	return (
		<View style={styles.screen}>
			<KeyboardAwareScrollView
				bottomOffset={120}
				keyboardShouldPersistTaps="handled"
				contentContainerStyle={[styles.content, { paddingBottom: 24 }]}>

				{/* Live preview */}
				<View style={styles.preview}>
					<View style={styles.routeBoard}>
						<RNText style={styles.routeBoardLabel}>ROUTE</RNText>
						<RNText style={styles.routeBoardNo} numberOfLines={1} adjustsFontSizeToFit>
							{routeBus.routeNo?.trim() || "—"}
						</RNText>
					</View>
					<View style={{ flex: 1, marginLeft: 14 }}>
						<RNText style={[styles.previewTitle, !routeBus.title?.trim() && { color: "#9CA3AF" }]} numberOfLines={2}>
							{routeBus.title?.trim() || "New route bus"}
						</RNText>
						<RNText style={styles.previewEnds} numberOfLines={1}>
							{firstStop ? `${firstStop}${lastStop ? "  →  " + lastStop : ""}` : "Add stops to see the route"}
						</RNText>
						<View style={styles.previewChips}>
							{!!routeBus.typeOfService && (
								<View style={[styles.chip, { backgroundColor: service.bg, borderColor: service.border }]}>
									<MaterialIcons name={service.icon as any} size={12} color={service.fg} />
									<RNText style={[styles.chipText, { color: service.fg }]}>{routeBus.typeOfService}</RNText>
								</View>
							)}
							{!!routeBus.operator && (
								<View style={styles.chip}>
									<RNText style={styles.chipText}>{routeBus.operator}</RNText>
								</View>
							)}
							{!!routeBus.transportAuthority && (
								<View style={styles.chip}>
									<RNText style={styles.chipText}>{routeBus.transportAuthority}</RNText>
								</View>
							)}
						</View>
					</View>
				</View>

				{/* Route details */}
				<RNText style={styles.sectionTitle}>Route details</RNText>
				<View style={styles.panel}>
					{renderInput("title", "Route name", "e.g. Kandy to Colombo", "label-outline", { autoCapitalize: "words" })}
					{renderInput("routeNo", "Route number", "e.g. 01 or EX1", "pin", { autoCapitalize: "characters" })}
					<View style={styles.twoCol}>
						<View style={{ flex: 1, marginRight: 6 }}>
							{renderInput("distance", "Distance", "100", "straighten", { keyboardType: "decimal-pad", suffix: "km" })}
						</View>
						<View style={{ flex: 1, marginLeft: 6 }}>
							<View style={styles.field}>
								<RNText style={styles.fieldLabel}>Running time</RNText>
								<TouchableOpacity
									style={styles.inputWrap}
									onPress={() => setRunningTimePickerVisible(true)}
									activeOpacity={0.8}
									accessibilityRole="button"
									accessibilityLabel="Set running time">
									<MaterialIcons name="schedule" size={18} color="#9CA3AF" />
									<RNText style={[styles.input, !routeBus.runningTime && { color: "#9CA3AF" }]} numberOfLines={1}>
										{routeBus.runningTime || "Set time"}
									</RNText>
								</TouchableOpacity>
							</View>
						</View>
					</View>
				</View>

				{/* Service type */}
				<RNText style={styles.sectionTitle}>Service type</RNText>
				{routeBusTypes.map(t => {
					const active = routeBus.typeOfService === t.name;
					const s = getComfortClassStyle(t.name);
					return (
						<TouchableOpacity
							key={t.name}
							style={[styles.option, active && { borderColor: s.fg, backgroundColor: s.bg }]}
							onPress={() => routeBus.setTypeOfService(t.name)}
							activeOpacity={0.85}
							accessibilityRole="radio"
							accessibilityState={{ selected: active }}>
							<View style={[styles.optionIcon, { backgroundColor: active ? "#FFFFFF" : s.bg }]}>
								<MaterialIcons name={s.icon as any} size={18} color={s.fg} />
							</View>
							<View style={{ flex: 1 }}>
								<View style={{ flexDirection: "row", alignItems: "center" }}>
									<RNText style={[styles.optionTitle, active && { color: s.fg }]}>{t.name}</RNText>
									{t.ac && (
										<View style={styles.acBadge}>
											<MaterialIcons name="ac-unit" size={11} color="#0E7490" />
											<RNText style={styles.acBadgeText}>A/C</RNText>
										</View>
									)}
								</View>
								<RNText style={styles.optionSubtitle} numberOfLines={1}>{t.details}</RNText>
							</View>
							<MaterialIcons name={active ? "radio-button-checked" : "radio-button-unchecked"} size={20} color={active ? s.fg : "#D1D5DB"} />
						</TouchableOpacity>
					);
				})}

				{/* Operator */}
				<RNText style={styles.sectionTitle}>Operator</RNText>
				<View style={styles.segment}>
					{operatorTypes.map(o => {
						const active = routeBus.operator === o.name;
						return (
							<TouchableOpacity
								key={o.name}
								style={[styles.segmentItem, active && styles.segmentItemActive]}
								onPress={() => routeBus.setOperator(o.name)}
								activeOpacity={0.85}
								accessibilityRole="radio"
								accessibilityState={{ selected: active }}>
								<MaterialIcons name={OPERATOR_ICONS[o.name] || "business"} size={18} color={active ? "#FFFFFF" : "#6B7280"} />
								<RNText style={[styles.segmentText, active && styles.segmentTextActive]}>{o.name}</RNText>
							</TouchableOpacity>
						);
					})}
				</View>

				{/* Transport authority */}
				<RNText style={styles.sectionTitle}>Transport authority</RNText>
				<View style={styles.panelFlush}>
					{transportAuthorityTypes.map((a, i) => {
						const active = routeBus.transportAuthority === a.name;
						return (
							<TouchableOpacity
								key={a.name}
								style={[styles.row, i < transportAuthorityTypes.length - 1 && styles.rowDivider]}
								onPress={() => routeBus.setTransportAuthority(a.name)}
								activeOpacity={0.8}
								accessibilityRole="radio"
								accessibilityState={{ selected: active }}>
								<View style={[styles.authorityCode, active && { backgroundColor: PRIMARY }]}>
									<RNText style={[styles.authorityCodeText, active && { color: "#FFFFFF" }]} numberOfLines={1} adjustsFontSizeToFit>{a.name}</RNText>
								</View>
								<RNText style={[styles.authorityName, active && { color: "#1E1B4B", fontWeight: "700" }]} numberOfLines={2}>{a.details}</RNText>
								<MaterialIcons name={active ? "radio-button-checked" : "radio-button-unchecked"} size={20} color={active ? PRIMARY : "#D1D5DB"} />
							</TouchableOpacity>
						);
					})}
				</View>

				{/* Stops */}
				<View style={styles.sectionHeader}>
					<RNText style={styles.sectionTitleInline}>Route stops</RNText>
					{stops.length > 0 && <RNText style={styles.sectionCount}>{stops.length}</RNText>}
				</View>
				<View style={[styles.panel, !!errors.stops && styles.panelError]}>
					{stops.length === 0 ? (
						<View style={styles.stopsEmpty}>
							<MaterialIcons name="place" size={22} color="#A5B4FC" />
							<RNText style={styles.stopsEmptyText}>Search below to add the first stop. Add them in travel order.</RNText>
						</View>
					) : (
						stops.map((s, i) => {
							const isFirst = i === 0;
							const isLast = i === stops.length - 1;
							const selected = insertAfter === i;
							return (
								<View key={i + "_" + s.place} style={styles.stopRow}>
									<View style={styles.stopRail}>
										<View style={[styles.railLine, isFirst && { backgroundColor: "transparent" }]} />
										<View style={[styles.stopDot, (isFirst || isLast) && styles.stopDotEnd]} />
										<View style={[styles.railLine, isLast && { backgroundColor: "transparent" }]} />
									</View>
									<TouchableOpacity
										style={[styles.stopBody, selected && styles.stopBodySelected]}
										onPress={() => setInsertAfter(selected ? -1 : i)}
										activeOpacity={0.8}
										accessibilityLabel={`${s.place}. Tap to add the next stop after this one`}>
										<RNText style={[styles.stopName, (isFirst || isLast) && { fontWeight: "800" }]} numberOfLines={1}>{s.place}</RNText>
										{(isFirst || isLast || selected) && (
											<RNText style={[styles.stopTag, selected && { color: PRIMARY }]}>
												{selected ? "Adding after this stop" : isFirst ? "Start" : "End"}
											</RNText>
										)}
									</TouchableOpacity>
									<TouchableOpacity
										onPress={() => onRemoveStop(i)}
										style={styles.stopRemove}
										hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
										accessibilityLabel={`Remove ${s.place}`}>
										<MaterialIcons name="close" size={18} color="#9CA3AF" />
									</TouchableOpacity>
								</View>
							);
						})
					)}

					<View style={styles.placesWrap}>
						<GooglePlacesAutocomplete
							ref={refAutoComplete}
							placeholder={insertAfter >= 0 ? `Add a stop after ${stops[insertAfter]?.place}` : "Search a place to add a stop"}
							minLength={2}
							fetchDetails={true}
							debounce={200}
							timeout={20000}
							predefinedPlaces={[]}
							keyboardShouldPersistTaps="handled"
							onPress={onPlacePicked}
							onFail={(error) => console.log(error)}
							query={{
								key: GOOGLE_PLACES_KEY,
								language: "en",
								components: "country:lk",
							}}
							textInputProps={{
								selectionColor: PRIMARY,
								cursorColor: PRIMARY,
								placeholderTextColor: "#9CA3AF",
							}}
							renderLeftButton={() => (
								<View style={styles.placesIcon}>
									<MaterialIcons name="add-location-alt" size={18} color={PRIMARY} />
								</View>
							)}
							renderRow={(rowData) => {
								const title = rowData.structured_formatting?.main_text;
								let address = rowData.structured_formatting?.secondary_text || "";
								const lastComma = address.lastIndexOf(",");
								if (lastComma > 0) address = address.slice(0, lastComma);
								return (
									<View>
										<RNText style={styles.placeTitle}>{title}</RNText>
										{!!address && <RNText style={styles.placeAddress}>{address}</RNText>}
									</View>
								);
							}}
							styles={{
								container: { flex: 0 },
								textInputContainer: styles.placesInputContainer,
								textInput: styles.placesInput,
								listView: styles.placesList,
								row: { paddingVertical: 10, paddingHorizontal: 12 },
								separator: { height: 1, backgroundColor: "#F3F4F6" },
							}}
						/>
					</View>
					{insertAfter >= 0 && (
						<TouchableOpacity onPress={() => setInsertAfter(-1)} style={styles.insertCancel}>
							<RNText style={styles.insertCancelText}>Add to the end instead</RNText>
						</TouchableOpacity>
					)}
					{!!errors.stops && <RNText style={styles.errorText}>{errors.stops}</RNText>}
				</View>

				{/* Journeys */}
				<RNText style={styles.sectionTitle}>Timetables</RNText>
				<View style={styles.panelFlush}>
					{renderJourneyRow("Journey", "Stops and schedules one way", "arrow-forward", "#047857", "#D1FAE5", journeyStops, journeySchedules, "RouteBusJourney")}
					{renderJourneyRow("Return journey", "Stops and schedules on the way back", "arrow-back", "#0E7490", "#CFFAFE", returnStops, returnSchedules, "RouteBusReturnJourney", true)}
				</View>
				<RNText style={styles.hint}>You can also add timetables later from the route's page.</RNText>
			</KeyboardAwareScrollView>

			{/* Create */}
			<View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 12) }]}>
				<TouchableOpacity
					style={[styles.createButton, submitting && { opacity: 0.7 }]}
					onPress={onCreatePress}
					disabled={submitting}
					activeOpacity={0.85}
					accessibilityRole="button">
					{submitting ? (
						<ActivityIndicator color="#FFFFFF" />
					) : (
						<>
							<MaterialIcons name="add-road" size={20} color="#FFFFFF" />
							<RNText style={styles.createButtonText}>Create Route Bus</RNText>
						</>
					)}
				</TouchableOpacity>
			</View>

			<TimerPickerModal
				visible={runningTimePickerVisible}
				setIsVisible={setRunningTimePickerVisible}
				hideDays
				hideSeconds
				LinearGradient={LinearGradient}
				hourLabel="h"
				minuteLabel="mins"
				initialValue={initialRunningTime}
				padWithNItems={1}
				modalTitle="Running time"
				onConfirm={(picked) => {
					setRunningTimePickerVisible(false);
					const hours = picked.hours || 0;
					const minutes = picked.minutes || 0;
					setInitialRunningTime({ hours, minutes });
					routeBus.setRunningTime(hours > 0 ? `${hours}h ${minutes}mins` : `${minutes} mins`);
				}}
				styles={{
					confirmButton: { borderColor: PRIMARY, color: PRIMARY },
					pickerLabel: { fontSize: 16, fontWeight: "600", color: "#6B7280" },
					pickerItem: { fontSize: 24, color: "#D1D5DB" },
					selectedPickerItem: { fontSize: 28, fontWeight: "bold", color: "#111827" },
				}}
			/>
		</View>
	);
};

const shadow = {
	shadowColor: "#312E81",
	shadowOffset: { width: 0, height: 4 },
	shadowOpacity: 0.08,
	shadowRadius: 10,
	elevation: 3,
};

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: "#F5F7FF" },
	content: { padding: 14 },

	// Preview
	preview: { flexDirection: "row", alignItems: "center", backgroundColor: "#FFFFFF", borderRadius: 20, padding: 14, ...shadow },
	routeBoard: {
		width: 72, height: 72, borderRadius: 16, backgroundColor: "#1E1B4B",
		alignItems: "center", justifyContent: "center", paddingHorizontal: 6,
	},
	routeBoardLabel: { color: "#A5B4FC", fontSize: 9, fontWeight: "800", letterSpacing: 1.2 },
	routeBoardNo: { color: "#FDE047", fontSize: 24, fontWeight: "900", marginTop: 2 },
	previewTitle: { fontSize: 17, fontWeight: "800", color: "#1E1B4B" },
	previewEnds: { fontSize: 13, color: "#6B7280", marginTop: 3 },
	previewChips: { flexDirection: "row", flexWrap: "wrap", marginTop: 8 },
	chip: {
		flexDirection: "row", alignItems: "center", backgroundColor: "#F3F4F6", borderColor: "#E5E7EB",
		borderWidth: 1, borderRadius: 999, paddingVertical: 3, paddingHorizontal: 8, marginRight: 6, marginBottom: 4,
	},
	chipText: { fontSize: 11, fontWeight: "700", color: "#4B5563", marginLeft: 2 },

	// Sections
	sectionTitle: {
		marginTop: 22, marginBottom: 8, marginLeft: 4, fontSize: 12, fontWeight: "800",
		color: "#6B7280", textTransform: "uppercase", letterSpacing: 0.8,
	},
	sectionHeader: { flexDirection: "row", alignItems: "center", marginTop: 22, marginBottom: 8, marginLeft: 4 },
	sectionTitleInline: { fontSize: 12, fontWeight: "800", color: "#6B7280", textTransform: "uppercase", letterSpacing: 0.8 },
	sectionCount: {
		marginLeft: 8, backgroundColor: "#EEF2FF", color: PRIMARY, fontSize: 11, fontWeight: "800",
		paddingHorizontal: 7, paddingVertical: 1, borderRadius: 999, overflow: "hidden",
	},
	panel: { backgroundColor: "#FFFFFF", borderRadius: 18, padding: 14, ...shadow },
	panelError: { borderWidth: 1, borderColor: "#FCA5A5" },
	panelFlush: { backgroundColor: "#FFFFFF", borderRadius: 18, overflow: "hidden", ...shadow },
	twoCol: { flexDirection: "row" },

	// Fields
	field: { marginBottom: 12 },
	fieldLabel: { fontSize: 13, fontWeight: "700", color: "#374151", marginBottom: 6 },
	inputWrap: {
		flexDirection: "row", alignItems: "center", borderWidth: 1, borderColor: "#E5E7EB",
		backgroundColor: "#F9FAFB", borderRadius: 12, paddingHorizontal: 12, minHeight: 46,
	},
	inputWrapFocus: { borderColor: PRIMARY, backgroundColor: "#FFFFFF" },
	inputWrapError: { borderColor: "#FCA5A5", backgroundColor: "#FEF2F2" },
	input: { flex: 1, paddingVertical: 12, paddingHorizontal: 8, fontSize: 15, color: "#111827" },
	inputSuffix: { color: "#6B7280", fontSize: 14, fontWeight: "600" },
	errorText: { color: "#DC2626", fontSize: 12, marginTop: 4 },

	// Option cards
	option: {
		flexDirection: "row", alignItems: "center", backgroundColor: "#FFFFFF", borderWidth: 1.5,
		borderColor: "#E5E7EB", borderRadius: 16, padding: 12, marginBottom: 8,
	},
	optionIcon: { width: 36, height: 36, borderRadius: 10, alignItems: "center", justifyContent: "center", marginRight: 12 },
	optionTitle: { fontSize: 15, fontWeight: "700", color: "#111827" },
	optionSubtitle: { fontSize: 12, color: "#6B7280", marginTop: 1 },
	acBadge: {
		flexDirection: "row", alignItems: "center", backgroundColor: "#CFFAFE",
		borderRadius: 6, paddingHorizontal: 5, paddingVertical: 1, marginLeft: 6,
	},
	acBadgeText: { color: "#0E7490", fontSize: 10, fontWeight: "800", marginLeft: 2 },

	// Segmented operator
	segment: { flexDirection: "row", backgroundColor: "#FFFFFF", borderRadius: 16, padding: 4, ...shadow },
	segmentItem: { flex: 1, alignItems: "center", paddingVertical: 10, borderRadius: 12 },
	segmentItemActive: { backgroundColor: PRIMARY },
	segmentText: { marginTop: 3, fontSize: 13, fontWeight: "700", color: "#4B5563" },
	segmentTextActive: { color: "#FFFFFF" },

	// Rows
	row: { flexDirection: "row", alignItems: "center", paddingVertical: 12, paddingHorizontal: 14 },
	rowDivider: { borderBottomWidth: 1, borderBottomColor: "#F3F4F6" },
	rowIcon: { width: 36, height: 36, borderRadius: 10, alignItems: "center", justifyContent: "center", marginRight: 12 },
	rowTitle: { fontSize: 15, fontWeight: "700", color: "#111827" },
	rowSubtitle: { fontSize: 13, color: "#6B7280", marginTop: 1 },
	authorityCode: {
		width: 64, paddingVertical: 6, borderRadius: 8, backgroundColor: "#EEF2FF",
		alignItems: "center", marginRight: 12, paddingHorizontal: 4,
	},
	authorityCodeText: { fontSize: 12, fontWeight: "800", color: PRIMARY },
	authorityName: { flex: 1, fontSize: 13, color: "#4B5563", marginRight: 8 },

	// Stops
	stopsEmpty: { flexDirection: "row", alignItems: "center", marginBottom: 12 },
	stopsEmptyText: { flex: 1, marginLeft: 8, fontSize: 13, color: "#6B7280" },
	stopRow: { flexDirection: "row", alignItems: "stretch", minHeight: 44 },
	stopRail: { width: 20, alignItems: "center" },
	railLine: { flex: 1, width: 2, backgroundColor: "#C7D2FE" },
	stopDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: "#FFFFFF", borderWidth: 2, borderColor: PRIMARY },
	stopDotEnd: { width: 14, height: 14, borderRadius: 7, backgroundColor: PRIMARY },
	stopBody: { flex: 1, justifyContent: "center", paddingVertical: 6, paddingHorizontal: 10, marginLeft: 6, borderRadius: 10 },
	stopBodySelected: { backgroundColor: "#EEF2FF" },
	stopName: { fontSize: 15, color: "#111827", fontWeight: "600" },
	stopTag: { fontSize: 11, color: "#6B7280", fontWeight: "700", marginTop: 1, textTransform: "uppercase", letterSpacing: 0.4 },
	stopRemove: { justifyContent: "center", paddingHorizontal: 6 },
	placesWrap: { marginTop: 10 },
	placesIcon: { justifyContent: "center", paddingLeft: 12 },
	placesInputContainer: {
		borderWidth: 1, borderColor: "#E5E7EB", backgroundColor: "#F9FAFB", borderRadius: 12, alignItems: "center",
	},
	placesInput: { height: 44, marginBottom: 0, backgroundColor: "transparent", fontSize: 15, color: "#111827" },
	placesList: { borderWidth: 1, borderColor: "#E5E7EB", borderRadius: 12, marginTop: 6, backgroundColor: "#FFFFFF" },
	placeTitle: { fontSize: 14, fontWeight: "600", color: "#111827" },
	placeAddress: { fontSize: 12, color: "#6B7280", marginTop: 1 },
	insertCancel: { alignSelf: "flex-start", marginTop: 8 },
	insertCancelText: { color: PRIMARY, fontSize: 13, fontWeight: "700" },

	hint: { textAlign: "center", color: "#9CA3AF", fontSize: 12, marginTop: 10 },

	// Footer
	footer: {
		paddingHorizontal: 14, paddingTop: 10, backgroundColor: "#FFFFFF",
		borderTopWidth: 1, borderTopColor: "#EEF2FF",
	},
	createButton: {
		flexDirection: "row", alignItems: "center", justifyContent: "center",
		backgroundColor: PRIMARY, borderRadius: 14, paddingVertical: 15,
	},
	createButtonText: { color: "#FFFFFF", fontSize: 16, fontWeight: "700", marginLeft: 6 },
});

export default observer(RouteBusAdd);
