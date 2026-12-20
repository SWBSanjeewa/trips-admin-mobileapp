import React, { useState, useEffect, useRef } from "react";
import {
	View, ScrollView, TouchableOpacity, Text as RNText, TextInput, StyleSheet, ActivityIndicator, Alert,
} from "react-native";
import { useRoute } from "@react-navigation/native";
import { observer } from "mobx-react";
import { useStore } from "mobx-store-provider";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import axios, { AxiosRequestConfig, RawAxiosRequestHeaders } from "axios";
import RBSheet from "react-native-raw-bottom-sheet";
import { GooglePlacesAutocomplete } from "react-native-google-places-autocomplete";
import { LinearGradient } from "expo-linear-gradient";
import { TimerPickerModal } from "react-native-timer-picker";
import AppStore from "../../../../store/AppStore";
import { routeBusTypes, operatorTypes, transportAuthorityTypes } from "../../../../app/routes-common";
import { getComfortClassStyle } from "../../../../app/schedule-format";
import { BASE_URL } from "../../../../config";

const PRIMARY = "#4F46E5";
const GOOGLE_PLACES_KEY = "AIzaSyDmFlx79dIq9lzTupQGttpE8m8eQ5ZS5yA";

const client = axios.create({ baseURL: BASE_URL });

const OPERATOR_ICONS: Record<string, keyof typeof MaterialIcons.glyphMap> = {
	Private: "business",
	SLTB: "account-balance",
	Combined: "groups",
};

type TextField = "title" | "routeNo" | "distance";
const TEXT_FIELDS: Record<TextField, { label: string; placeholder: string; icon: keyof typeof MaterialIcons.glyphMap; path: string }> = {
	title: { label: "Route name", placeholder: "e.g. Kandy to Colombo", icon: "label-outline", path: "title" },
	routeNo: { label: "Route number", placeholder: "e.g. 01 or EX1", icon: "pin", path: "routeNo" },
	distance: { label: "Distance (km)", placeholder: "e.g. 116", icon: "straighten", path: "distance" },
};

// Running time is stored as "3h 15mins" or "45 mins".
const parseRunningTime = (value?: string) => {
	const v = value || "";
	const h = v.match(/(\d+)\s*h/);
	const m = v.match(/(\d+)\s*min/);
	return { hours: h ? Number(h[1]) : 0, minutes: m ? Number(m[1]) : 0 };
};

const BusEditCard = ({ navigation }): React.ReactElement => {

	const appStore = useStore(AppStore);
	const routeBus = appStore.routeBus;
	const route = useRoute<any>();

	const [loading, setLoading] = useState(true);
	const [saving, setSaving] = useState<string>("");   // key of the field being saved
	const [savedKey, setSavedKey] = useState<string>("");

	const refFieldSheet = useRef<any>();
	const [editingField, setEditingField] = useState<TextField | null>(null);
	const [fieldValue, setFieldValue] = useState("");
	const [fieldError, setFieldError] = useState("");

	const [runningTimeVisible, setRunningTimeVisible] = useState(false);

	const refAutoComplete = useRef<any>(null);
	const [insertAfter, setInsertAfter] = useState(-1);

	const config = (): AxiosRequestConfig => ({
		headers: { Accept: "application/json", token: appStore.user.accessToken } as RawAxiosRequestHeaders,
	});

	const id = routeBus.objectId;

	// ---------- loading ----------

	const loadRouteBus = async () => {
		try {
			const response = await client.get("/routebuses/" + route.params.id, config());
			const data = response.data;
			routeBus.reset();
			routeBus.populate(data);
			(data.stoppingPlaces || []).forEach((p: any) =>
				routeBus.addStoppingPlace(p.place, Number(p.latitude), Number(p.longitude)));
			(data.journey?.stoppings || []).forEach((s: any) =>
				routeBus.journey.addStopping(s.place, Number(s.latitude), Number(s.longitude), s.duration));
			(data.journey?.schedules || []).forEach((schedule: any, si: number) => {
				routeBus.journey.addSchedule(schedule.fromDate, schedule.toDate);
				(schedule.timetables || []).forEach((t: any, ti: number) => {
					routeBus.journey.schedules[si].addTimetable(t.type, t.runningDays);
					(t.turns || []).forEach((turn: any) =>
						routeBus.journey.schedules[si].timetables[ti].addTurn(
							turn.onboardStartTime, turn.startTime, turn.runningNo, turn.stoppings, turn.registrationNo, turn.licenseNo));
				});
			});
			(data.returnJourney?.stoppings || []).forEach((s: any) =>
				routeBus.returnJourney.addStopping(s.place, Number(s.latitude), Number(s.longitude), s.duration));
		} catch (err) {
			console.log(err);
			Alert.alert("Could not load the route", "Please check your connection and try again.");
		}
	};

	useEffect(() => {
		(async () => {
			if (route.params?.reload && route.params?.id) await loadRouteBus();
			setLoading(false);
		})();
	}, []);

	// ---------- saving ----------

	// Every field saves on its own endpoint; the store only changes once the server accepts it.
	const save = async (key: string, path: string, apply: () => void, body: any = {}) => {
		setSaving(key);
		try {
			const response = await client.put(`/routebuses/${id}/${path}`, body, config());
			if (response.data?.success === "false") {
				Alert.alert("Not saved", response.data?.message || "Please try again.");
				return false;
			}
			apply();
			setSavedKey(key);
			setTimeout(() => setSavedKey(k => (k === key ? "" : k)), 1800);
			return true;
		} catch (err: any) {
			console.log(err);
			Alert.alert("Not saved", err?.response?.data?.message || "Please check your connection and try again.");
			return false;
		} finally {
			setSaving("");
		}
	};

	const onSelectService = (name: string) => {
		if (name === routeBus.typeOfService || saving) return;
		save("typeOfService", `typeOfService/${encodeURIComponent(name)}`, () => routeBus.setTypeOfService(name));
	};

	const onSelectOperator = (name: string) => {
		if (name === routeBus.operator || saving) return;
		save("operator", `operator/${encodeURIComponent(name)}`, () => routeBus.setOperator(name));
	};

	const onSelectAuthority = (name: string) => {
		if (name === routeBus.transportAuthority || saving) return;
		save("transportAuthority", `transportAuthority/${encodeURIComponent(name)}`, () => routeBus.setTransportAuthority(name));
	};

	const openField = (key: TextField) => {
		setEditingField(key);
		setFieldValue((routeBus as any)[key] || "");
		setFieldError("");
		refFieldSheet.current?.open();
	};

	const onSaveField = async () => {
		if (!editingField) return;
		const value = fieldValue.trim();
		if (!value && editingField !== "distance") {
			setFieldError(`${TEXT_FIELDS[editingField].label} can't be empty`);
			return;
		}
		if (editingField === "distance" && value && isNaN(Number(value))) {
			setFieldError("Enter the distance as a number");
			return;
		}
		if (value === ((routeBus as any)[editingField] || "")) {
			refFieldSheet.current?.close();
			return;
		}
		const key = editingField;
		const ok = await save(key, `${TEXT_FIELDS[key].path}/${encodeURIComponent(value)}`, () => {
			if (key === "title") routeBus.setTitle(value);
			else if (key === "routeNo") routeBus.setRouteNo(value);
			else routeBus.setDistance(value);
		});
		if (ok) refFieldSheet.current?.close();
	};

	const onRunningTimeConfirm = (picked: any) => {
		setRunningTimeVisible(false);
		const hours = picked.hours || 0;
		const minutes = picked.minutes || 0;
		const value = hours > 0 ? `${hours}h ${minutes}mins` : `${minutes} mins`;
		save("runningTime", `runningTime/${encodeURIComponent(value)}`, () => routeBus.setRunningTime(value));
	};

	// ---------- stops ----------

	const stops: any[] = routeBus.stoppingPlaces.slice();

	const onPlacePicked = async (data: any, details: any) => {
		if (!details?.geometry?.location) return;
		let place = data.description || "";
		if (place.indexOf(",") > 0) place = place.slice(0, place.indexOf(","));
		const lat = Number(details.geometry.location.lat);
		const lng = Number(details.geometry.location.lng);
		refAutoComplete.current?.setAddressText("");
		const at = insertAfter >= 0 && insertAfter < stops.length ? insertAfter + 1 : -1;
		const body: any = { place, latitude: lat, longitude: lng };
		if (at >= 0) body.index = at;
		const ok = await save("stops", "stoppingPlaces/add", () => {
			if (at >= 0) routeBus.addStoppingPlaceAtIndex(place, lat, lng, at);
			else routeBus.addStoppingPlace(place, lat, lng);
		}, body);
		if (ok) setInsertAfter(-1);
	};

	const onRemoveStop = (index: number) => {
		const s = stops[index];
		if (!s) return;
		const duplicates = stops.filter(x => x.place === s.place).length;
		Alert.alert(
			`Remove ${s.place}?`,
			duplicates > 1 ? `Every stop named ${s.place} will be removed from this route.` : "It will be removed from this route's stop list.",
			[
				{ text: "Cancel", style: "cancel" },
				{
					text: "Remove", style: "destructive", onPress: () =>
						save("stops", `stoppingPlaces/delete/${encodeURIComponent(s.place)}`, () => {
							// The server removes every stop with this name, so mirror that.
							for (let i = routeBus.stoppingPlaces.length - 1; i >= 0; i--) {
								if (routeBus.stoppingPlaces[i].place === s.place) routeBus.deleteStoppingPlaceByIndex(i);
							}
							setInsertAfter(-1);
						}),
				},
			]);
	};

	// ---------- navigation ----------

	const openJourneyStops = (journeyType: string) => {
		const j = journeyType === "RouteBusReturnJourney" ? routeBus.returnJourney : routeBus.journey;
		const first = j?.stoppings?.[0];
		navigation.navigate("RouteBusJourneyStoppingsListEdit", {
			id,
			journeyType,
			...(first ? { latitude: first.latitude, longitude: first.longitude } : {}),
		});
	};
	const openJourneySchedules = (journeyType: string) =>
		navigation.navigate("RouteBusJourneySchedulesEdit", { id, journeyType });

	// ---------- render ----------

	if (loading) {
		return (
			<View style={styles.loadingBox}>
				<ActivityIndicator size="large" color={PRIMARY} />
				<RNText style={styles.loadingText}>Loading route…</RNText>
			</View>
		);
	}

	const service = getComfortClassStyle(routeBus.typeOfService);
	const first = stops[0]?.place;
	const last = stops.length > 1 ? stops[stops.length - 1]?.place : "";

	const savingBadge = (key: string) =>
		saving === key ? <ActivityIndicator size="small" color={PRIMARY} style={{ marginLeft: 8 }} />
			: savedKey === key ? (
				<View style={styles.savedBadge}>
					<MaterialIcons name="check" size={12} color="#047857" />
					<RNText style={styles.savedText}>Saved</RNText>
				</View>
			) : null;

	const renderDetailRow = (
		key: string,
		icon: keyof typeof MaterialIcons.glyphMap,
		label: string,
		value: string,
		onPress: () => void,
		last = false
	) => (
		<TouchableOpacity
			style={[styles.row, !last && styles.rowDivider]}
			onPress={onPress}
			disabled={!!saving}
			activeOpacity={0.8}
			accessibilityRole="button"
			accessibilityLabel={`Edit ${label}`}>
			<View style={[styles.rowIcon, { backgroundColor: "#EEF2FF" }]}>
				<MaterialIcons name={icon} size={18} color={PRIMARY} />
			</View>
			<View style={{ flex: 1 }}>
				<RNText style={styles.rowLabel}>{label}</RNText>
				<RNText style={[styles.rowValue, !value && styles.rowValueEmpty]} numberOfLines={1}>{value || "Not set"}</RNText>
			</View>
			{savingBadge(key)}
			<MaterialIcons name="edit" size={18} color="#9CA3AF" style={{ marginLeft: 8 }} />
		</TouchableOpacity>
	);

	const renderJourneyCard = (journeyType: "RouteBusJourney" | "RouteBusReturnJourney") => {
		const isReturn = journeyType === "RouteBusReturnJourney";
		const j = isReturn ? routeBus.returnJourney : routeBus.journey;
		const stopCount = j?.stoppings?.length || 0;
		const schedules: any[] = j?.schedules?.slice() || [];
		const timetables = schedules.reduce((n, s) => n + (s.timetables?.length || 0), 0);
		const from = j?.stoppings?.[0]?.place;
		const to = stopCount > 1 ? j.stoppings[stopCount - 1]?.place : "";
		const color = isReturn ? "#0E7490" : "#047857";
		const tint = isReturn ? "#CFFAFE" : "#D1FAE5";
		return (
			<View style={styles.panelFlush}>
				<View style={styles.journeyHeader}>
					<View style={[styles.rowIcon, { backgroundColor: tint }]}>
						<MaterialIcons name={isReturn ? "arrow-back" : "arrow-forward"} size={18} color={color} />
					</View>
					<View style={{ flex: 1 }}>
						<RNText style={styles.journeyTitle}>{isReturn ? "Return journey" : "Journey"}</RNText>
						<RNText style={styles.journeyEnds} numberOfLines={1}>
							{from ? `${from}${to ? "  →  " + to : ""}` : "No stops yet"}
						</RNText>
					</View>
				</View>
				<TouchableOpacity style={[styles.row, styles.rowDivider, styles.rowTopDivider]} onPress={() => openJourneyStops(journeyType)} activeOpacity={0.8}>
					<MaterialIcons name="place" size={18} color="#6B7280" style={{ marginRight: 10 }} />
					<RNText style={styles.subRowTitle}>Stops</RNText>
					<View style={styles.countPill}><RNText style={styles.countPillText}>{stopCount}</RNText></View>
					<MaterialIcons name="chevron-right" size={22} color="#9CA3AF" />
				</TouchableOpacity>
				<TouchableOpacity style={styles.row} onPress={() => openJourneySchedules(journeyType)} activeOpacity={0.8}>
					<MaterialIcons name="date-range" size={18} color="#6B7280" style={{ marginRight: 10 }} />
					<RNText style={styles.subRowTitle}>Schedules</RNText>
					<RNText style={styles.subRowMeta}>{timetables > 0 ? `${timetables} timetable${timetables === 1 ? "" : "s"}` : ""}</RNText>
					<View style={styles.countPill}><RNText style={styles.countPillText}>{schedules.length}</RNText></View>
					<MaterialIcons name="chevron-right" size={22} color="#9CA3AF" />
				</TouchableOpacity>
			</View>
		);
	};

	return (
		<View style={styles.screen}>
			<ScrollView style={styles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">

				{/* Header */}
				<View style={styles.preview}>
					<View style={styles.routeBoard}>
						<RNText style={styles.routeBoardLabel}>ROUTE</RNText>
						<RNText style={styles.routeBoardNo} numberOfLines={1} adjustsFontSizeToFit>{routeBus.routeNo || "—"}</RNText>
					</View>
					<View style={{ flex: 1, marginLeft: 14 }}>
						<RNText style={styles.previewTitle} numberOfLines={2}>{routeBus.title || "Untitled route"}</RNText>
						<RNText style={styles.previewEnds} numberOfLines={1}>
							{first ? `${first}${last ? "  →  " + last : ""}` : "No stops yet"}
						</RNText>
						<View style={styles.previewChips}>
							{!!routeBus.typeOfService && (
								<View style={[styles.chip, { backgroundColor: service.bg, borderColor: service.border }]}>
									<MaterialIcons name={service.icon as any} size={12} color={service.fg} />
									<RNText style={[styles.chipText, { color: service.fg }]}>{routeBus.typeOfService}</RNText>
								</View>
							)}
							{!!routeBus.operator && <View style={styles.chip}><RNText style={styles.chipText}>{routeBus.operator}</RNText></View>}
							{!!routeBus.transportAuthority && <View style={styles.chip}><RNText style={styles.chipText}>{routeBus.transportAuthority}</RNText></View>}
						</View>
					</View>
				</View>
				<View style={styles.autosave}>
					<MaterialIcons name="cloud-done" size={14} color="#6B7280" />
					<RNText style={styles.autosaveText}>Changes save as you make them</RNText>
				</View>

				{/* Details */}
				<RNText style={styles.sectionTitle}>Route details</RNText>
				<View style={styles.panelFlush}>
					{renderDetailRow("title", "label-outline", "Route name", routeBus.title, () => openField("title"))}
					{renderDetailRow("routeNo", "pin", "Route number", routeBus.routeNo, () => openField("routeNo"))}
					{renderDetailRow("distance", "straighten", "Distance", routeBus.distance ? `${routeBus.distance} km` : "", () => openField("distance"))}
					{renderDetailRow("runningTime", "schedule", "Running time", routeBus.runningTime, () => setRunningTimeVisible(true), true)}
				</View>

				{/* Service type */}
				<View style={styles.sectionHeader}>
					<RNText style={styles.sectionTitleInline}>Service type</RNText>
					{savingBadge("typeOfService")}
				</View>
				{routeBusTypes.map(t => {
					const active = routeBus.typeOfService === t.name;
					const s = getComfortClassStyle(t.name);
					return (
						<TouchableOpacity
							key={t.name}
							style={[styles.option, active && { borderColor: s.fg, backgroundColor: s.bg }]}
							onPress={() => onSelectService(t.name)}
							disabled={!!saving}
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
				<View style={styles.sectionHeader}>
					<RNText style={styles.sectionTitleInline}>Operator</RNText>
					{savingBadge("operator")}
				</View>
				<View style={styles.segment}>
					{operatorTypes.map(o => {
						const active = routeBus.operator === o.name;
						return (
							<TouchableOpacity
								key={o.name}
								style={[styles.segmentItem, active && styles.segmentItemActive]}
								onPress={() => onSelectOperator(o.name)}
								disabled={!!saving}
								activeOpacity={0.85}
								accessibilityRole="radio"
								accessibilityState={{ selected: active }}>
								<MaterialIcons name={OPERATOR_ICONS[o.name] || "business"} size={18} color={active ? "#FFFFFF" : "#6B7280"} />
								<RNText style={[styles.segmentText, active && styles.segmentTextActive]}>{o.name}</RNText>
							</TouchableOpacity>
						);
					})}
				</View>

				{/* Authority */}
				<View style={styles.sectionHeader}>
					<RNText style={styles.sectionTitleInline}>Transport authority</RNText>
					{savingBadge("transportAuthority")}
				</View>
				<View style={styles.panelFlush}>
					{transportAuthorityTypes.map((a, i) => {
						const active = routeBus.transportAuthority === a.name;
						return (
							<TouchableOpacity
								key={a.name}
								style={[styles.row, i < transportAuthorityTypes.length - 1 && styles.rowDivider]}
								onPress={() => onSelectAuthority(a.name)}
								disabled={!!saving}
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
					{savingBadge("stops")}
				</View>
				<View style={styles.panel}>
					{stops.length === 0 ? (
						<View style={styles.stopsEmpty}>
							<MaterialIcons name="place" size={22} color="#A5B4FC" />
							<RNText style={styles.stopsEmptyText}>No stops yet. Search below to add them in travel order.</RNText>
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
										disabled={!!saving}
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
							query={{ key: GOOGLE_PLACES_KEY, language: "en", components: "country:lk" }}
							textInputProps={{ selectionColor: PRIMARY, cursorColor: PRIMARY, placeholderTextColor: "#9CA3AF" }}
							renderLeftButton={() => (
								<View style={styles.placesIcon}>
									<MaterialIcons name="add-location-alt" size={18} color={PRIMARY} />
								</View>
							)}
							renderRow={(rowData) => {
								const t = rowData.structured_formatting?.main_text;
								let address = rowData.structured_formatting?.secondary_text || "";
								const lastComma = address.lastIndexOf(",");
								if (lastComma > 0) address = address.slice(0, lastComma);
								return (
									<View>
										<RNText style={styles.placeTitle}>{t}</RNText>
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
				</View>

				{/* Journeys */}
				<RNText style={styles.sectionTitle}>Timetables</RNText>
				{renderJourneyCard("RouteBusJourney")}
				<View style={{ height: 10 }} />
				{renderJourneyCard("RouteBusReturnJourney")}

				{/* Rotation */}
				<RNText style={styles.sectionTitle}>Rotation</RNText>
				<View style={styles.panelFlush}>
					<TouchableOpacity style={[styles.row, styles.rowDivider]} onPress={() => navigation.navigate("RouteBusRotationBusesList")} activeOpacity={0.8}>
						<View style={[styles.rowIcon, { backgroundColor: "#FEF3C7" }]}>
							<MaterialIcons name="directions-bus" size={18} color="#B45309" />
						</View>
						<View style={{ flex: 1 }}>
							<RNText style={styles.subRowTitle}>Rotation buses</RNText>
							<RNText style={styles.rowLabel}>Buses that take turns on this route</RNText>
						</View>
						{(routeBus.rotationBuses?.length || 0) > 0 && (
							<View style={styles.countPill}><RNText style={styles.countPillText}>{routeBus.rotationBuses.length}</RNText></View>
						)}
						<MaterialIcons name="chevron-right" size={22} color="#9CA3AF" />
					</TouchableOpacity>
					<TouchableOpacity style={styles.row} onPress={() => navigation.navigate("RouteBusRotationPlansList")} activeOpacity={0.8}>
						<View style={[styles.rowIcon, { backgroundColor: "#FEF3C7" }]}>
							<MaterialIcons name="autorenew" size={18} color="#B45309" />
						</View>
						<View style={{ flex: 1 }}>
							<RNText style={styles.subRowTitle}>Rotation plans</RNText>
							<RNText style={styles.rowLabel}>Which bus runs which turn</RNText>
						</View>
						{(routeBus.rotationPlans?.length || 0) > 0 && (
							<View style={styles.countPill}><RNText style={styles.countPillText}>{routeBus.rotationPlans.length}</RNText></View>
						)}
						<MaterialIcons name="chevron-right" size={22} color="#9CA3AF" />
					</TouchableOpacity>
				</View>
			</ScrollView>

			{/* Text field editor */}
			<RBSheet
				ref={refFieldSheet}
				draggable
				height={260}
				customStyles={{ container: styles.sheet, draggableIcon: styles.sheetHandle }}>
				{editingField && (
					<View style={styles.sheetBody}>
						<RNText style={styles.sheetTitle}>{TEXT_FIELDS[editingField].label}</RNText>
						<View style={[styles.inputWrap, !!fieldError && styles.inputWrapError]}>
							<MaterialIcons name={TEXT_FIELDS[editingField].icon} size={18} color={fieldError ? "#DC2626" : PRIMARY} />
							<TextInput
								style={styles.input}
								value={fieldValue}
								onChangeText={(v) => { setFieldValue(editingField === "distance" ? v.replace(/[^0-9.]/g, "") : v); setFieldError(""); }}
								placeholder={TEXT_FIELDS[editingField].placeholder}
								placeholderTextColor="#9CA3AF"
								keyboardType={editingField === "distance" ? "decimal-pad" : "default"}
								autoCapitalize={editingField === "routeNo" ? "characters" : "words"}
								autoFocus
								returnKeyType="done"
								onSubmitEditing={onSaveField}
								selectionColor={PRIMARY}
								cursorColor={PRIMARY} />
							{editingField === "distance" && <RNText style={styles.inputSuffix}>km</RNText>}
						</View>
						{!!fieldError && <RNText style={styles.errorText}>{fieldError}</RNText>}
						<TouchableOpacity
							style={[styles.primaryButton, saving === editingField && { opacity: 0.7 }]}
							onPress={onSaveField}
							disabled={saving === editingField}
							activeOpacity={0.85}>
							{saving === editingField
								? <ActivityIndicator color="#FFFFFF" />
								: <RNText style={styles.primaryButtonText}>Save</RNText>}
						</TouchableOpacity>
					</View>
				)}
			</RBSheet>

			<TimerPickerModal
				visible={runningTimeVisible}
				setIsVisible={setRunningTimeVisible}
				hideDays
				hideSeconds
				LinearGradient={LinearGradient}
				hourLabel="h"
				minuteLabel="mins"
				initialValue={parseRunningTime(routeBus.runningTime)}
				padWithNItems={1}
				modalTitle="Running time"
				onConfirm={onRunningTimeConfirm}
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
	content: { padding: 14, paddingBottom: 40 },
	loadingBox: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: "#F5F7FF" },
	loadingText: { marginTop: 12, color: "#6B7280", fontSize: 14 },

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
	autosave: { flexDirection: "row", alignItems: "center", justifyContent: "center", marginTop: 10 },
	autosaveText: { marginLeft: 4, fontSize: 12, color: "#6B7280" },

	sectionTitle: {
		marginTop: 22, marginBottom: 8, marginLeft: 4, fontSize: 12, fontWeight: "800",
		color: "#6B7280", textTransform: "uppercase", letterSpacing: 0.8,
	},
	sectionHeader: { flexDirection: "row", alignItems: "center", marginTop: 22, marginBottom: 8, marginLeft: 4, minHeight: 20 },
	sectionTitleInline: { fontSize: 12, fontWeight: "800", color: "#6B7280", textTransform: "uppercase", letterSpacing: 0.8 },
	sectionCount: {
		marginLeft: 8, backgroundColor: "#EEF2FF", color: PRIMARY, fontSize: 11, fontWeight: "800",
		paddingHorizontal: 7, paddingVertical: 1, borderRadius: 999, overflow: "hidden",
	},
	savedBadge: {
		flexDirection: "row", alignItems: "center", backgroundColor: "#D1FAE5",
		borderRadius: 999, paddingHorizontal: 6, paddingVertical: 1, marginLeft: 8,
	},
	savedText: { fontSize: 10, fontWeight: "800", color: "#047857", marginLeft: 2 },

	panel: { backgroundColor: "#FFFFFF", borderRadius: 18, padding: 14, ...shadow },
	panelFlush: { backgroundColor: "#FFFFFF", borderRadius: 18, overflow: "hidden", ...shadow },

	row: { flexDirection: "row", alignItems: "center", paddingVertical: 12, paddingHorizontal: 14 },
	rowDivider: { borderBottomWidth: 1, borderBottomColor: "#F3F4F6" },
	rowTopDivider: { borderTopWidth: 1, borderTopColor: "#F3F4F6" },
	rowIcon: { width: 36, height: 36, borderRadius: 10, alignItems: "center", justifyContent: "center", marginRight: 12 },
	rowLabel: { fontSize: 12, color: "#6B7280" },
	rowValue: { fontSize: 15, fontWeight: "700", color: "#111827", marginTop: 1 },
	rowValueEmpty: { color: "#9CA3AF", fontWeight: "500" },
	subRowTitle: { flex: 1, fontSize: 15, fontWeight: "700", color: "#111827" },
	subRowMeta: { fontSize: 12, color: "#6B7280", marginRight: 8 },
	countPill: { backgroundColor: "#EEF2FF", borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, marginRight: 4 },
	countPillText: { color: PRIMARY, fontSize: 12, fontWeight: "800" },

	journeyHeader: { flexDirection: "row", alignItems: "center", padding: 14 },
	journeyTitle: { fontSize: 16, fontWeight: "800", color: "#1E1B4B" },
	journeyEnds: { fontSize: 13, color: "#6B7280", marginTop: 1 },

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

	segment: { flexDirection: "row", backgroundColor: "#FFFFFF", borderRadius: 16, padding: 4, ...shadow },
	segmentItem: { flex: 1, alignItems: "center", paddingVertical: 10, borderRadius: 12 },
	segmentItemActive: { backgroundColor: PRIMARY },
	segmentText: { marginTop: 3, fontSize: 13, fontWeight: "700", color: "#4B5563" },
	segmentTextActive: { color: "#FFFFFF" },

	authorityCode: {
		width: 64, paddingVertical: 6, borderRadius: 8, backgroundColor: "#EEF2FF",
		alignItems: "center", marginRight: 12, paddingHorizontal: 4,
	},
	authorityCodeText: { fontSize: 12, fontWeight: "800", color: PRIMARY },
	authorityName: { flex: 1, fontSize: 13, color: "#4B5563", marginRight: 8 },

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
	placesInputContainer: { borderWidth: 1, borderColor: "#E5E7EB", backgroundColor: "#F9FAFB", borderRadius: 12, alignItems: "center" },
	placesInput: { height: 44, marginBottom: 0, backgroundColor: "transparent", fontSize: 15, color: "#111827" },
	placesList: { borderWidth: 1, borderColor: "#E5E7EB", borderRadius: 12, marginTop: 6, backgroundColor: "#FFFFFF" },
	placeTitle: { fontSize: 14, fontWeight: "600", color: "#111827" },
	placeAddress: { fontSize: 12, color: "#6B7280", marginTop: 1 },
	insertCancel: { alignSelf: "flex-start", marginTop: 8 },
	insertCancelText: { color: PRIMARY, fontSize: 13, fontWeight: "700" },

	sheet: { borderTopLeftRadius: 22, borderTopRightRadius: 22, backgroundColor: "#FFFFFF" },
	sheetHandle: { backgroundColor: "#D1D5DB", width: 40 },
	sheetBody: { paddingHorizontal: 18, paddingTop: 4, paddingBottom: 18 },
	sheetTitle: { fontSize: 18, fontWeight: "800", color: "#1E1B4B", textAlign: "center", marginBottom: 14 },
	inputWrap: {
		flexDirection: "row", alignItems: "center", borderWidth: 1, borderColor: PRIMARY,
		backgroundColor: "#FFFFFF", borderRadius: 12, paddingHorizontal: 12,
	},
	inputWrapError: { borderColor: "#FCA5A5", backgroundColor: "#FEF2F2" },
	input: { flex: 1, paddingVertical: 12, paddingHorizontal: 8, fontSize: 16, color: "#111827" },
	inputSuffix: { color: "#6B7280", fontSize: 14, fontWeight: "600" },
	errorText: { color: "#DC2626", fontSize: 12, marginTop: 6 },
	primaryButton: {
		alignItems: "center", justifyContent: "center", backgroundColor: PRIMARY,
		paddingVertical: 14, borderRadius: 14, marginTop: 16, minHeight: 50,
	},
	primaryButtonText: { color: "#FFFFFF", fontSize: 16, fontWeight: "700" },
});

export default observer(BusEditCard);
