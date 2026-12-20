import React, { useEffect, useRef, useState } from "react";
import { StyleSheet, View, TextInput, ScrollView, ActivityIndicator, TouchableOpacity, Text, Alert } from "react-native";
import { usePreventRemove } from "@react-navigation/native";
import { observer } from "mobx-react";
import { useStore } from "mobx-store-provider";
import { reaction } from "mobx";
import { applySnapshot, getSnapshot } from "mobx-state-tree";
import RBSheet from "react-native-raw-bottom-sheet";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { GooglePlacesAutocomplete } from "react-native-google-places-autocomplete";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import axios, { AxiosRequestConfig, RawAxiosRequestHeaders } from "axios";

import AppStore from "../../../store/AppStore";
import { PassengersChange, registerPassengersSaver } from "../../../services/bus-passengers-saver";
import { VehicleSelectDropdown, SelectedVehicle, useBusVehicle } from "../../../components/vehicle-select-dropdown.component";
import { BASE_URL } from "../../../config";

const PRIMARY = "#4F46E5";
const GOOGLE_PLACES_KEY = "AIzaSyDmFlx79dIq9lzTupQGttpE8m8eQ5ZS5yA";
const client = axios.create({ baseURL: BASE_URL, timeout: 30000 });

// Parts of the bus edited on their own pages, which only change the store. This page saves them.
const SECTIONS = ["journey", "returnJourney", "drivers", "passengers"] as const;
type Section = typeof SECTIONS[number];
const SECTION_LABELS: Record<Section, string> = {
	journey: "Journey", returnJourney: "Return journey", drivers: "Drivers", passengers: "Passengers",
};
type SaveState = "saving" | "saved" | "failed";

// Without the status: the server sets it, so a new answer from a passenger isn't a change to save.
const passengersBody = (passengers: any[]) => ({ passengers: passengers.map(({ status, ...rest }) => rest) });

// What the server stores for a section, which is also the body of PUT /buses/:id/:section.
const sectionBody = (bus: any, key: Section): any => {
	if (key === "drivers") return { drivers: getSnapshot(bus.drivers) };
	if (key === "passengers") return passengersBody(getSnapshot(bus.passengers) as any[]);
	const journey: any = getSnapshot(bus[key]);
	return { stoppings: journey.stoppings, runningDays: journey.runningDays };
};

/**
 * Edit Bus. Every change saves as it is made, each part on its own endpoint (PUT /buses/:id/...).
 * Works on the bus the bus details page loaded into the store.
 */
const BusEdit = ({ navigation }): React.ReactElement => {

	const appStore = useStore(AppStore);
	const bus = appStore.bus;
	const insets = useSafeAreaInsets();
	const refAutoComplete = useRef<any>(null);
	const refTitleSheet = useRef<any>(null);

	const [busId] = useState<string>(() => bus.objectId);
	// The store holds one bus at a time; never save or change it once it holds another (or none).
	const isSameBus = () => !!busId && appStore.bus.objectId === busId;

	const [states, setStates] = useState<Record<string, SaveState | undefined>>({});
	const [titleValue, setTitleValue] = useState("");
	const [titleError, setTitleError] = useState("");
	// Index of the stop a new place is inserted after; -1 adds to the end.
	const [selectedStopping, setSelectedStopping] = useState<number>(-1);

	// Bumped to rebuild the vehicle dropdown, so it shows the saved vehicle again after a failed change.
	const [vehicleResets, setVehicleResets] = useState(0);
	const [pickedVehicle, setPickedVehicle] = useState<SelectedVehicle | null>(null);
	const [initialBus] = useState(() => ({
		transportServiceId: bus.transportServiceId, vehicleId: bus.vehicleId, registrationNumber: bus.registrationNumber,
	}));
	const { vehicle: initialVehicle } = useBusVehicle(
		appStore.user.accessToken, initialBus.transportServiceId, initialBus.vehicleId, initialBus.registrationNumber);
	const vehicle = pickedVehicle || initialVehicle;

	// ---------- saving ----------

	const setSaveState = (key: string, state?: SaveState) => {
		setStates((prev) => ({ ...prev, [key]: state }));
		if (state === "saved") {
			setTimeout(() => setStates((prev) => (prev[key] === "saved" ? { ...prev, [key]: undefined } : prev)), 1800);
		}
	};

	const put = async (path: string, body: any) => {
		const config: AxiosRequestConfig = {
			headers: { Accept: "application/json", token: appStore.user.accessToken } as RawAxiosRequestHeaders,
		};
		const response = await client.put(`/buses/${busId}/${path}`, body, config);
		if (response.data?.success !== "true") throw new Error(response.data?.message || "The server refused the change");
	};

	const errorMessage = (err: any): string => {
		if (err?.response) return err.response.data?.message || `The server returned an error (${err.response.status}).`;
		if (err?.request) return "Please check your connection and try again.";
		return err?.message || "Please try again.";
	};

	// Fields on this page: the store only changes once the server accepts the new value.
	const busy = useRef<Record<string, boolean>>({});
	const save = async (key: string, body: any, apply: () => void): Promise<boolean> => {
		if (busy.current[key] || !isSameBus()) return false;
		busy.current[key] = true;
		setSaveState(key, "saving");
		try {
			await put(key, body);
			if (isSameBus()) apply();
			setSaveState(key, "saved");
			return true;
		} catch (err: any) {
			console.log(err);
			setSaveState(key, undefined);
			Alert.alert("Not saved", errorMessage(err));
			return false;
		} finally {
			busy.current[key] = false;
		}
	};

	// Sections: their pages change the store first, so compare it with what the server last accepted.
	const [synced] = useState<Record<Section, any>>(() => ({
		journey: sectionBody(bus, "journey"),
		returnJourney: sectionBody(bus, "returnJourney"),
		drivers: sectionBody(bus, "drivers"),
		passengers: sectionBody(bus, "passengers"),
	}));
	const isUnsaved = (key: Section) =>
		isSameBus() && JSON.stringify(sectionBody(bus, key)) !== JSON.stringify(synced[key]);

	const syncing = useRef<Partial<Record<Section, Promise<boolean>>>>({});
	const syncSection = (key: Section): Promise<boolean> => {
		const running = syncing.current[key];
		if (running) return running;
		if (!isUnsaved(key)) {
			// Nothing to save, e.g. a change that failed to save was undone.
			setStates((prev) => (prev[key] === "failed" ? { ...prev, [key]: undefined } : prev));
			return Promise.resolve(true);
		}
		const run = (async () => {
			setSaveState(key, "saving");
			try {
				// Repeat if it changed again while saving, so the last version is the one that is kept.
				while (isUnsaved(key)) {
					const body = sectionBody(bus, key);
					await put(key, body);
					synced[key] = body;
				}
				setSaveState(key, "saved");
				return true;
			} catch (err: any) {
				console.log(err);
				setSaveState(key, "failed");
				return false;
			} finally {
				syncing.current[key] = undefined;
			}
		})();
		syncing.current[key] = run;
		return run;
	};

	// Saves a section shortly after it changes, even while its own page is still open on top of this one.
	useEffect(() => {
		const stops = SECTIONS.map((key) => reaction(
			() => JSON.stringify(sectionBody(bus, key)),
			async () => {
				if (await syncSection(key)) return;
				Alert.alert(`${SECTION_LABELS[key]} not saved`, "Your change is still on this phone. Open Edit Bus and tap Retry to save it.");
			},
			{ delay: 500 },
		));
		return () => stops.forEach((stop) => stop());
	}, []);

	// Edit Passenger: like the fields on this page, the store only changes once the server accepts it.
	// Takes turns with syncSection, so an older passenger list can't reach the server last.
	const savePassengers = async (change: PassengersChange): Promise<void> => {
		while (syncing.current.passengers) await syncing.current.passengers;
		if (!isSameBus()) throw new Error("This bus is no longer open.");
		let error: any;
		const run = (async () => {
			setSaveState("passengers", "saving");
			try {
				const body = passengersBody(change(getSnapshot(bus.passengers) as any[]));
				await put("passengers", body);
				synced.passengers = body;
				// Changed again from the store, which may have new statuses by now.
				if (isSameBus()) applySnapshot(bus.passengers, change(getSnapshot(bus.passengers) as any[]));
				setSaveState("passengers", "saved");
				return true;
			} catch (err: any) {
				console.log(err);
				error = err;
				setSaveState("passengers", isUnsaved("passengers") ? "failed" : undefined);
				return false;
			} finally {
				syncing.current.passengers = undefined;
			}
		})();
		syncing.current.passengers = run;
		if (!await run) throw new Error(errorMessage(error));
		// Another passenger page may have changed the store meanwhile.
		syncSection("passengers");
	};
	useEffect(() => registerPassengersSaver(busId, savePassengers), []);

	// Leaving with a section still unsaved: save it first, and ask only if that fails.
	const leaving = useRef(false);
	usePreventRemove(SECTIONS.some(isUnsaved), async ({ data }) => {
		if (leaving.current) return;
		leaving.current = true;
		const results = await Promise.all(SECTIONS.map(syncSection));
		leaving.current = false;
		if (results.every(Boolean)) {
			navigation.dispatch(data.action);
			return;
		}
		const failed = SECTIONS.filter(isUnsaved);
		Alert.alert("Some changes aren't saved", `${failed.map((key) => SECTION_LABELS[key]).join(", ")} couldn't be saved. Leave and lose those changes?`, [
			{ text: "Stay", style: "cancel" },
			{
				text: "Leave",
				style: "destructive",
				onPress: () => {
					failed.forEach((key) => {
						if (key === "drivers") applySnapshot(bus.drivers, synced.drivers.drivers);
						else if (key === "passengers") {
							applySnapshot(bus.passengers, synced.passengers.passengers.map((p: any) => ({
								...p, status: bus.passengers.find((now: any) => now.mobileNumber === p.mobileNumber)?.status ?? "",
							})));
						}
						else applySnapshot(bus[key], { ...(getSnapshot(bus[key]) as any), ...synced[key] });
					});
					navigation.dispatch(data.action);
				},
			},
		]);
	});

	// ---------- fields ----------

	const onEditTitle = () => {
		setTitleValue(bus.title);
		setTitleError("");
		refTitleSheet.current?.open();
	};

	const onSaveTitle = async () => {
		const title = titleValue.trim();
		if (!title) { setTitleError("Title can't be empty"); return; }
		if (title === bus.title || await save("title", { title }, () => bus.setTitle(title))) refTitleSheet.current?.close();
	};

	// The bus's reg. no comes from its vehicle. Clearing the field only starts a new search: a bus
	// always keeps a vehicle, so nothing is saved until another one is chosen.
	const onVehicleChange = async (next: SelectedVehicle | null) => {
		if (!next) return;
		if (!next.regNumber) {
			Alert.alert("No registration number", "Add this vehicle's registration number on the transport service's vehicles page first.");
			setVehicleResets((n) => n + 1);
			return;
		}
		const ok = await save("vehicle", { vehicleId: next.id, registrationNumber: next.regNumber }, () => {
			bus.setVehicleId(next.id);
			bus.setRegistrationNumber(next.regNumber);
			setPickedVehicle(next);
		});
		if (!ok) setVehicleResets((n) => n + 1);
	};

	// ---------- stopping locations ----------

	// Tapping a stop selects it so the next place is inserted after it; tapping again deselects.
	const onStopPress = (index: number) => setSelectedStopping((prev) => (prev === index ? -1 : index));

	const saveStops = (next: { place: string }[]) =>
		save("stoppings", { stoppings: next }, () => { applySnapshot(bus.stoppings, next); setSelectedStopping(-1); });

	const onStopDelete = (index: number) => {
		const stop = bus.stoppings[index];
		if (!stop) return;
		Alert.alert(`Remove ${stop.place}?`, "It will be removed from this bus's stopping locations.", [
			{ text: "Cancel", style: "cancel" },
			{
				text: "Remove",
				style: "destructive",
				onPress: () => saveStops((getSnapshot(bus.stoppings) as any[]).filter((_, i) => i !== index)),
			},
		]);
	};

	// Adds the picked place by name: after the selected stop, or at the end.
	const onPlacePicked = (data: any) => {
		const description: string = data?.description || data?.structured_formatting?.main_text || "";
		const place = description.split(",")[0].trim();
		refAutoComplete.current?.setAddressText("");
		if (!place) return;
		const next = [...(getSnapshot(bus.stoppings) as any[])];
		const at = selectedStopping >= 0 && selectedStopping < next.length ? selectedStopping + 1 : next.length;
		next.splice(at, 0, { place });
		saveStops(next);
	};

	const stops: any[] = bus.stoppings.slice();
	const journeyStops = bus.journey?.stoppings?.length || 0;
	const returnStops = bus.returnJourney?.stoppings?.length || 0;
	const drivers = bus.drivers?.length || 0;
	const passengers = bus.passengers?.length || 0;

	const renderSaveState = (key: string) => {
		const state = states[key];
		if (state === "saving") return <ActivityIndicator size="small" color={PRIMARY} style={{ marginLeft: 8 }} />;
		if (state !== "saved") return null;
		return (
			<View style={styles.savedBadge}>
				<MaterialIcons name="check" size={12} color="#047857" />
				<Text style={styles.savedText}>Saved</Text>
			</View>
		);
	};

	const renderNavRow = (opts: {
		section: Section;
		icon: keyof typeof MaterialIcons.glyphMap;
		tint: string;
		color: string;
		value: string;
		warn?: boolean;
		onPress: () => void;
		last?: boolean;
	}) => (
		<View>
			<TouchableOpacity style={styles.navRow} activeOpacity={0.7} onPress={opts.onPress}>
				<View style={[styles.iconTile, { backgroundColor: opts.tint }]}>
					<MaterialIcons name={opts.icon} size={20} color={opts.color} />
				</View>
				<View style={styles.rowBody}>
					<Text style={styles.rowTitle}>{SECTION_LABELS[opts.section]}</Text>
					<Text style={[styles.rowValue, opts.warn && { color: "#B45309" }]}>{opts.value}</Text>
				</View>
				{renderSaveState(opts.section)}
				{states[opts.section] === "failed" ? (
					<TouchableOpacity style={styles.retry} hitSlop={8} onPress={() => syncSection(opts.section)}>
						<MaterialIcons name="refresh" size={14} color="#DC2626" />
						<Text style={styles.retryText}>Retry</Text>
					</TouchableOpacity>
				) : null}
				<MaterialIcons name="chevron-right" size={22} color="#9CA3AF" />
			</TouchableOpacity>
			{!opts.last ? <View style={styles.divider} /> : null}
		</View>
	);

	const stopCount = (count: number) =>
		count === 0 ? "Not set up yet" : count === 1 ? "1 stop. Add at least one more" : `${count} stops`;

	if (!busId) {
		return (
			<View style={[styles.container, styles.notLoaded]}>
				<MaterialIcons name="directions-bus" size={40} color="#A5B4FC" />
				<Text style={styles.notLoadedText}>This bus isn't loaded. Go back and open it again from the bus list.</Text>
			</View>
		);
	}

	return (
		<View style={styles.container}>
			<ScrollView
				keyboardShouldPersistTaps="handled"
				contentContainerStyle={[styles.content, { paddingBottom: 32 + insets.bottom }]}>

				<View style={styles.autosave}>
					<MaterialIcons name="cloud-done" size={14} color="#6B7280" />
					<Text style={styles.autosaveText}>Changes save as you make them</Text>
				</View>

				{/* Operator */}
				<Text style={styles.sectionTitle}>OPERATOR</Text>
				<View style={[styles.card, { zIndex: 20 }]}>
					<View style={styles.serviceRow}>
						<View style={[styles.iconTile, { backgroundColor: "#EEF2FF" }]}>
							<MaterialIcons name="business" size={20} color={PRIMARY} />
						</View>
						<View style={styles.rowBody}>
							<Text style={styles.rowValue}>Transport service</Text>
							<Text style={styles.serviceName} numberOfLines={1}>{bus.transportServiceName || "Not set"}</Text>
						</View>
						<MaterialIcons name="lock-outline" size={18} color="#9CA3AF" />
					</View>

					<View style={[{ marginTop: 16, zIndex: 10 }]}>
						<View style={styles.labelRow}>
							<Text style={styles.fieldLabelInline}>Vehicle</Text>
							{renderSaveState("vehicle")}
						</View>
						<VehicleSelectDropdown
							key={vehicleResets}
							token={appStore.user.accessToken}
							transportServiceId={bus.transportServiceId}
							value={bus.vehicleId}
							regNumber={bus.registrationNumber}
							onChange={onVehicleChange}/>
					</View>

					{bus.vehicleId || bus.registrationNumber ? (
						<View style={styles.factsRow}>
							<View style={styles.fact}>
								<Text style={styles.factLabel}>Reg. No</Text>
								{bus.registrationNumber ? (
									<View style={styles.plate}><Text style={styles.plateText}>{bus.registrationNumber}</Text></View>
								) : <Text style={styles.factMissing}>Not set</Text>}
							</View>
							<View style={styles.fact}>
								<Text style={styles.factLabel}>Seats</Text>
								<Text style={styles.factValue}>{vehicle?.seats ? vehicle.seats : "—"}</Text>
							</View>
							<View style={styles.fact}>
								<Text style={styles.factLabel}>Type</Text>
								<Text style={styles.factValue} numberOfLines={1}>{vehicle?.vehicleType || "—"}</Text>
							</View>
						</View>
					) : null}
				</View>

				{/* Details */}
				<Text style={styles.sectionTitle}>DETAILS</Text>
				<View style={styles.card}>
					<TouchableOpacity style={styles.titleRow} activeOpacity={0.7} onPress={onEditTitle} accessibilityRole="button" accessibilityLabel="Edit title">
						<View style={[styles.iconTile, { backgroundColor: "#EEF2FF" }]}>
							<MaterialIcons name="title" size={20} color={PRIMARY} />
						</View>
						<View style={styles.rowBody}>
							<Text style={styles.rowValue}>Title</Text>
							<Text style={styles.serviceName} numberOfLines={2}>{bus.title || "Not set"}</Text>
						</View>
						{renderSaveState("title")}
						<MaterialIcons name="edit" size={18} color="#9CA3AF" style={{ marginLeft: 8 }} />
					</TouchableOpacity>
				</View>

				{/* Stopping locations */}
				<View style={styles.sectionHeader}>
					<Text style={styles.sectionTitle}>STOPPING LOCATIONS</Text>
					{stops.length > 0 ? <Text style={styles.sectionCount}>{stops.length}</Text> : null}
					<View style={styles.sectionState}>{renderSaveState("stoppings")}</View>
				</View>
				<View style={[styles.card, { zIndex: 5 }]}>
					{stops.length === 0 ? (
						<View style={styles.stopsEmpty}>
							<MaterialIcons name="add-location-alt" size={22} color="#A5B4FC" />
							<Text style={styles.stopsEmptyText}>Search below to add the places this bus serves.</Text>
						</View>
					) : (
						<View style={styles.timeline}>
							{stops.map((stop, index) => {
								const first = index === 0;
								const last = index === stops.length - 1;
								const active = index === selectedStopping;
								return (
									<View key={`${stop.place}_${index}`}>
										<TouchableOpacity
											style={[styles.stopRow, active && styles.stopRowActive]}
											activeOpacity={0.7}
											onPress={() => onStopPress(index)}>
											<View style={styles.rail}>
												{!first ? <View style={styles.railTop} /> : null}
												<View style={[
													styles.dot,
													first && { borderColor: "#16A34A", backgroundColor: "#16A34A" },
													last && !first && { borderColor: "#DC2626", backgroundColor: "#DC2626" },
												]} />
												{!last ? <View style={styles.railBottom} /> : null}
											</View>
											<Text style={[styles.stopName, (first || last) && { fontWeight: "700" }]} numberOfLines={1}>{stop.place}</Text>
											{active ? (
												<View style={styles.insertPill}>
													<MaterialIcons name="subdirectory-arrow-right" size={12} color={PRIMARY} />
													<Text style={styles.insertPillText}>Insert after</Text>
												</View>
											) : null}
											<TouchableOpacity hitSlop={8} disabled={states.stoppings === "saving"} onPress={() => onStopDelete(index)} style={styles.removeBtn}>
												<MaterialIcons name="close" size={16} color="#9CA3AF" />
											</TouchableOpacity>
										</TouchableOpacity>
									</View>
								);
							})}
						</View>
					)}

					<View style={styles.placesWrap}>
						<GooglePlacesAutocomplete
							ref={refAutoComplete}
							placeholder={selectedStopping >= 0 && stops[selectedStopping] ? `Add a stop after ${stops[selectedStopping].place}` : "Search a place to add a stop"}
							minLength={2}
							debounce={200}
							timeout={20000}
							fetchDetails={false}
							predefinedPlaces={[]}
							keyboardShouldPersistTaps="handled"
							enablePoweredByContainer={false}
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
								const title = rowData.structured_formatting?.main_text;
								const sub = rowData.structured_formatting?.secondary_text || "";
								const i = sub.lastIndexOf(",");
								return (
									<View style={styles.resultRow}>
										<MaterialIcons name="place" size={16} color={PRIMARY} />
										<View style={{ flex: 1, marginLeft: 8 }}>
											<Text style={styles.resultTitle} numberOfLines={1}>{title}</Text>
											{sub ? <Text style={styles.resultSub} numberOfLines={1}>{i > 0 ? sub.slice(0, i) : sub}</Text> : null}
										</View>
									</View>
								);
							}}
							styles={{
								container: { flex: 0 },
								textInputContainer: { backgroundColor: "#F7F9FC", borderRadius: 10, borderWidth: 1, borderColor: "#E4E9F2", alignItems: "center" },
								textInput: { height: 44, marginBottom: 0, backgroundColor: "transparent", fontSize: 14, color: "#111827", paddingLeft: 0 },
								listView: { backgroundColor: "#fff", borderRadius: 12, marginTop: 6, borderWidth: 1, borderColor: "#EEF0F5" },
								row: { paddingVertical: 10, paddingHorizontal: 12 },
								separator: { height: 1, backgroundColor: "#F3F4F6" },
							}}
						/>
					</View>
					{stops.length > 0 ? <Text style={styles.hint}>Tap a stop to add the next place after it.</Text> : null}
				</View>

				{/* Journeys */}
				<Text style={styles.sectionTitle}>JOURNEYS</Text>
				<View style={styles.listCard}>
					{renderNavRow({
						icon: "arrow-forward", tint: "#D1FAE5", color: "#047857",
						section: "journey",
						value: stopCount(journeyStops),
						warn: journeyStops < 2,
						onPress: () => navigation.navigate("BusJourneyList"),
					})}
					{renderNavRow({
						icon: "u-turn-left", tint: "#CFFAFE", color: "#0E7490",
						section: "returnJourney",
						value: stopCount(returnStops),
						warn: returnStops < 2,
						onPress: () => navigation.navigate("BusReturnJourneyList"),
						last: true,
					})}
				</View>

				{/* People */}
				<Text style={styles.sectionTitle}>PEOPLE</Text>
				<View style={styles.listCard}>
					{renderNavRow({
						icon: "badge", tint: "#FEF3C7", color: "#B45309",
						section: "drivers",
						value: drivers > 0 ? `${drivers} ${drivers === 1 ? "driver" : "drivers"}` : "None added",
						onPress: () => navigation.navigate("BusDriversList", { readOnly: false }),
					})}
					{renderNavRow({
						icon: "groups", tint: "#EEF2FF", color: PRIMARY,
						section: "passengers",
						value: passengers > 0 ? `${passengers} ${passengers === 1 ? "passenger" : "passengers"}` : "None added",
						onPress: () => navigation.navigate("BusPassengers", { readOnly: false }),
						last: true,
					})}
				</View>
			</ScrollView>

			{/* Title editor */}
			<RBSheet ref={refTitleSheet} draggable height={260} customStyles={{ container: styles.sheet, draggableIcon: styles.sheetHandle }}>
				<View style={styles.sheetBody}>
					<Text style={styles.sheetTitle}>Title</Text>
					<View style={[styles.inputBox, titleError ? styles.inputBoxError : styles.inputBoxFocused]}>
						<MaterialIcons name="title" size={18} color={titleError ? "#DC2626" : PRIMARY} />
						<TextInput
							style={styles.input}
							placeholder="Kandy to Colombo"
							placeholderTextColor="#9CA3AF"
							value={titleValue}
							onChangeText={(v) => { setTitleValue(v); setTitleError(""); }}
							autoFocus
							returnKeyType="done"
							onSubmitEditing={onSaveTitle}
							selectionColor={PRIMARY}
							cursorColor={PRIMARY}
						/>
					</View>
					{titleError ? <FieldError text={titleError} /> : null}
					<TouchableOpacity
						style={[styles.primaryBtn, states.title === "saving" && { opacity: 0.7 }]}
						activeOpacity={0.85}
						disabled={states.title === "saving"}
						onPress={onSaveTitle}>
						{states.title === "saving" ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryBtnText}>Save</Text>}
					</TouchableOpacity>
				</View>
			</RBSheet>
		</View>
	);
};

const FieldError = ({ text }: { text: string }) => (
	<View style={styles.errorRow}>
		<MaterialIcons name="error-outline" size={14} color="#DC2626" />
		<Text style={styles.errorText}>{text}</Text>
	</View>
);

const shadow = {
	shadowColor: "#312E81",
	shadowOpacity: 0.08,
	shadowRadius: 10,
	shadowOffset: { width: 0, height: 4 },
	elevation: 3,
};

const styles = StyleSheet.create({
	container: { flex: 1, backgroundColor: "#F5F7FF" },
	content: { padding: 16 },

	sectionHeader: { flexDirection: "row", alignItems: "center" },
	sectionTitle: { marginTop: 18, marginBottom: 8, marginLeft: 4, fontSize: 12, fontWeight: "700", color: "#6B7280", letterSpacing: 0.8 },
	sectionState: { marginTop: 10 },
	sectionCount: { marginTop: 18, marginBottom: 8, marginLeft: 8, fontSize: 11, fontWeight: "800", color: PRIMARY, backgroundColor: "#EEF2FF", borderRadius: 999, paddingHorizontal: 8, paddingVertical: 1, overflow: "hidden" },

	card: { backgroundColor: "#fff", borderRadius: 18, padding: 16, ...shadow },
	listCard: { backgroundColor: "#fff", borderRadius: 18, paddingHorizontal: 14, ...shadow },

	labelRow: { flexDirection: "row", alignItems: "center", minHeight: 20, marginBottom: 8 },
	fieldLabelInline: { fontSize: 13, fontWeight: "600", color: "#374151" },
	titleRow: { flexDirection: "row", alignItems: "center" },

	autosave: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4 },
	autosaveText: { fontSize: 12, color: "#6B7280" },
	savedBadge: { flexDirection: "row", alignItems: "center", gap: 2, backgroundColor: "#D1FAE5", borderRadius: 999, paddingHorizontal: 6, paddingVertical: 1, marginLeft: 8 },
	savedText: { fontSize: 10, fontWeight: "800", color: "#047857" },
	retry: { flexDirection: "row", alignItems: "center", gap: 3, backgroundColor: "#FEF2F2", borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5, marginLeft: 8 },
	retryText: { fontSize: 12, fontWeight: "700", color: "#DC2626" },
	notLoaded: { alignItems: "center", justifyContent: "center", padding: 32, gap: 12 },
	notLoadedText: { fontSize: 14, color: "#6B7280", textAlign: "center" },

	inputBox: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: "#F7F9FC", borderRadius: 10, borderWidth: 1, borderColor: "#E4E9F2", paddingHorizontal: 12 },
	inputBoxFocused: { borderColor: PRIMARY, backgroundColor: "#fff" },
	inputBoxError: { borderColor: "#FCA5A5" },
	input: { flex: 1, height: 44, fontSize: 14, color: "#111827" },

	errorRow: { flexDirection: "row", alignItems: "flex-start", gap: 4, marginTop: 6 },
	errorText: { flex: 1, fontSize: 12, color: "#DC2626" },

	serviceRow: { flexDirection: "row", alignItems: "center" },
	serviceName: { fontSize: 15, fontWeight: "700", color: "#1E1B4B", marginTop: 1 },

	factsRow: { flexDirection: "row", marginTop: 14, backgroundColor: "#F5F7FF", borderRadius: 12, padding: 12, gap: 8 },
	fact: { flex: 1 },
	factLabel: { fontSize: 11, fontWeight: "700", color: "#9CA3AF", letterSpacing: 0.5, marginBottom: 4 },
	factValue: { fontSize: 14, fontWeight: "700", color: "#1E1B4B" },
	factMissing: { fontSize: 13, fontWeight: "600", color: "#B45309" },
	plate: { alignSelf: "flex-start", backgroundColor: "#FDE047", borderRadius: 4, paddingHorizontal: 6, paddingVertical: 1, borderWidth: 1, borderColor: "#1E1B4B" },
	plateText: { fontSize: 12, fontWeight: "800", color: "#1E1B4B", letterSpacing: 0.4 },

	stopsEmpty: { flexDirection: "row", alignItems: "center", gap: 8, paddingBottom: 12 },
	stopsEmptyText: { flex: 1, fontSize: 13, color: "#6B7280" },
	timeline: { marginBottom: 12 },
	stopRow: { flexDirection: "row", alignItems: "center", minHeight: 44, borderRadius: 10, paddingRight: 4 },
	stopRowActive: { backgroundColor: "#EEF2FF" },
	rail: { width: 28, alignSelf: "stretch", alignItems: "center", justifyContent: "center" },
	railTop: { position: "absolute", top: 0, bottom: "50%", width: 2, backgroundColor: "#E0E7FF" },
	railBottom: { position: "absolute", top: "50%", bottom: 0, width: 2, backgroundColor: "#E0E7FF" },
	dot: { width: 12, height: 12, borderRadius: 6, borderWidth: 3, borderColor: PRIMARY, backgroundColor: "#fff" },
	stopName: { flex: 1, marginLeft: 6, fontSize: 14, fontWeight: "500", color: "#1E1B4B" },
	insertPill: { flexDirection: "row", alignItems: "center", gap: 2, backgroundColor: "#fff", borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, marginRight: 6 },
	insertPillText: { fontSize: 11, fontWeight: "700", color: PRIMARY },
	removeBtn: { width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center" },

	placesWrap: { zIndex: 5 },
	placesIcon: { height: 44, width: 36, alignItems: "center", justifyContent: "center" },
	// flex: 1 so the text column gets the row's width; otherwise the titles collapse to zero width.
	resultRow: { flex: 1, flexDirection: "row", alignItems: "center" },
	resultTitle: { fontSize: 14, fontWeight: "600", color: "#1E1B4B" },
	resultSub: { fontSize: 12, color: "#6B7280", marginTop: 1 },
	hint: { marginTop: 8, fontSize: 12, color: "#9CA3AF" },

	navRow: { flexDirection: "row", alignItems: "center", paddingVertical: 14 },
	iconTile: { width: 36, height: 36, borderRadius: 10, alignItems: "center", justifyContent: "center" },
	rowBody: { flex: 1, marginLeft: 12 },
	rowTitle: { fontSize: 15, fontWeight: "700", color: "#1E1B4B" },
	rowValue: { fontSize: 12, color: "#6B7280", marginTop: 2 },
	divider: { height: 1, backgroundColor: "#F1F5F9", marginLeft: 48 },

	sheet: { borderTopLeftRadius: 22, borderTopRightRadius: 22, backgroundColor: "#fff" },
	sheetHandle: { backgroundColor: "#D1D5DB", width: 40 },
	sheetBody: { paddingHorizontal: 18, paddingTop: 4, paddingBottom: 18 },
	sheetTitle: { fontSize: 18, fontWeight: "800", color: "#1E1B4B", textAlign: "center", marginBottom: 14 },
	primaryBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, backgroundColor: PRIMARY, borderRadius: 14, paddingVertical: 14, minHeight: 50, marginTop: 16 },
	primaryBtnText: { color: "#fff", fontSize: 16, fontWeight: "700" },
});

export default observer(BusEdit);
