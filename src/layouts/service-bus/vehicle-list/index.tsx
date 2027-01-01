import React, { useRef, useState, useEffect } from "react";
import {
	StyleSheet, View, ScrollView, Text as RNText, TouchableOpacity, TextInput, ActivityIndicator, Alert,
} from "react-native";
import { useRoute } from "@react-navigation/native";
import { observer } from "mobx-react";
import { useStore } from "mobx-store-provider";
import axios, { AxiosRequestConfig, RawAxiosRequestHeaders } from "axios";
import RBSheet from "react-native-raw-bottom-sheet";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { Image } from "expo-image";
import Galeria from "@nandorojo/galeria/build/GaleriaView";
import AppStore, { isSameArea } from "../../../store/AppStore";
import { vehcileTypes, vehicleTypeIcon } from "../../../app/routes-common";
import { getSeatLayoutCapacity } from "../../../app/seat-layout-capacity";
import { SeatLayoutSelectDropdown } from "../../../components/seat-layout-select-dropdown.component";
import { seatLayoutPhotoUrl } from "../../../components/vehicle-select-dropdown.component";
import { VehicleTypeSelectDropdown } from "../../../components/vehicle-type-select-dropdown.component";
import VehiclePhotosAddCard from "../vehicle-photos-add/extra/vehiclephotos-add-card.component";
import { BASE_URL } from "../../../config";

const PRIMARY = "#4F46E5";

const TYPE_STYLES: Record<string, { color: string; tint: string }> = {
	"Super Luxury Bus": { color: "#6D28D9", tint: "#EDE9FE" },
	"Luxury Bus": { color: "#047857", tint: "#D1FAE5" },
	"Normal Bus": { color: "#B45309", tint: "#FEF3C7" },
	"Van": { color: "#BE123C", tint: "#FFE4E6" },
	"Bus": { color: "#0F766E", tint: "#CCFBF1" },
	"Lorry": { color: "#0369A1", tint: "#E0F2FE" },
	"Truck": { color: "#334155", tint: "#E2E8F0" },
};
const typeStyle = (type?: string) => TYPE_STYLES[type || ""] || { color: "#4B5563", tint: "#F3F4F6" };

const photoUrl = (path?: string) => !path ? "" : path.startsWith("http") ? path : BASE_URL + path;
const layoutId = (l: any) => l?.id || l?._id || "";
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const normalizePlate = (s: string) => (s || "").replace(/[\s-]/g, "").toUpperCase();

type FormState = {
	title: string;
	regNumber: string;
	vehicleType: string;
	vehicleSeatLayoutId: string;
	serviceAreas: ServiceArea[];
	parkingLocationId: string;
};
type ServiceArea = { id: string; place: string; latitude: number; longitude: number };
const EMPTY_FORM: FormState = { title: "", regNumber: "", vehicleType: vehcileTypes[0].name, vehicleSeatLayoutId: "", serviceAreas: [], parkingLocationId: "" };
const areasText = (areas: ServiceArea[]) =>
	areas.length <= 2 ? areas.map((a) => a.place).join(", ") : `${areas.slice(0, 2).map((a) => a.place).join(", ")} +${areas.length - 2}`;

const VehicleList = ({ navigation }): React.ReactElement => {

	const appStore = useStore(AppStore);
	const route = useRoute<any>();
	const pickMode = route.params?.viewFrom === "tour-schedule";
	const service = appStore.transportService;

	const [loading, setLoading] = useState(true);
	const [serverVehicles, setServerVehicles] = useState<any[] | null>(null);
	const [layouts, setLayouts] = useState<any[]>([]);
	const [failedPhotos, setFailedPhotos] = useState<string[]>([]);

	// null = list, -1 = adding, >= 0 = editing that index
	const [formIndex, setFormIndex] = useState<number | null>(null);
	const [form, setForm] = useState<FormState>(EMPTY_FORM);
	const [errors, setErrors] = useState<{ title?: string; regNumber?: string }>({});
	const [focused, setFocused] = useState<string>("");

	const [selectedIndex, setSelectedIndex] = useState<number>(-1);
	const refActions = useRef<any>();
	const refDeleteConfirm = useRef<any>();
	const refForm = useRef<ScrollView>(null);

	const client = axios.create({ baseURL: BASE_URL });
	const config = (): AxiosRequestConfig => ({
		headers: { Accept: "application/json", token: appStore.user.accessToken } as RawAxiosRequestHeaders,
	});

	// In pick mode the list is read from the server; otherwise it is the transport service being edited,
	// and changes are saved with "Save Changes" on the transport service page.
	const vehicles: any[] = pickMode ? (serverVehicles || []) : service.vehicles.slice();

	const fetchServerVehicles = async (): Promise<any[] | null> => {
		if (!service.id) return [];
		try {
			const response = await client.get(`/transportServices/${service.id}/vehicles`, config());
			const list = Array.isArray(response.data?.vehicles) ? response.data.vehicles : [];
			return list.map((v: any) => ({ ...v, regNumber: v.regNumber || v.regNo || "" }));
		} catch (err) {
			console.log(err);
			return null;
		}
	};

	const loadLayouts = async () => {
		const requests = [client.get(`/vehicleSeatLayouts/getAll`, config())];
		if (service.id) requests.push(client.get(`/vehicleSeatLayouts/transportService/${service.id}/getAll`, config()));
		const results = await Promise.allSettled(requests);
		const merged: any[] = [];
		results.forEach(r => {
			if (r.status === "fulfilled" && Array.isArray(r.value.data)) {
				r.value.data.forEach((l: any) => {
					if (!merged.some(m => layoutId(m) === layoutId(l))) merged.push(l);
				});
			}
		});
		setLayouts(merged);
	};

	// Position of a vehicle in the saved (server) list, needed for photo uploads.
	const serverIndexOf = (v: any, i: number): number => {
		if (!serverVehicles) return -1;
		if (v.id) return serverVehicles.findIndex(s => s.id === v.id);
		const s = serverVehicles[i];
		return s && !s.id && s.title === v.title ? i : -1;
	};

	// After a photo upload or delete the server has the new list; copy it into the store.
	const refreshPhotos = async () => {
		const list = await fetchServerVehicles();
		if (!list) return;
		setServerVehicles(list);
		service.vehicles.forEach((v: any, i: number) => {
			const match = v.id ? list.find(s => s.id === v.id) : (list[i] && !list[i].id && list[i].title === v.title ? list[i] : null);
			if (match) service.setVehiclePhotosAt(i, match.photos || []);
		});
	};

	useEffect(() => {
		(async () => {
			const [list] = await Promise.all([fetchServerVehicles(), loadLayouts()]);
			setServerVehicles(list);
			setLoading(false);
		})();
	}, []);

	// The header's + button asks for the add form through a route param.
	useEffect(() => {
		if (route.params?.addRequest && !pickMode) openAdd();
	}, [route.params?.addRequest]);

	// A service area picked on the map page comes back in the params, for the open form.
	const pickedArea = route.params?.vehicleServiceArea;
	useEffect(() => {
		if (!pickedArea?.at) return;
		const place = String(pickedArea.place || "").trim();
		const latitude = Number(pickedArea.latitude), longitude = Number(pickedArea.longitude);
		if (!place || !Number.isFinite(latitude) || !Number.isFinite(longitude)) return;
		if (form.serviceAreas.some((a) => isSameArea(a, place, latitude, longitude))) {
			Alert.alert("Already added", `${place} is already a service area of this vehicle.`);
			return;
		}
		setForm((f) => ({ ...f, serviceAreas: [...f.serviceAreas, { id: newId(), place, latitude, longitude }] }));
	}, [pickedArea?.at]);

	const onAddServiceAreaPress = () => {
		const last = form.serviceAreas[form.serviceAreas.length - 1];
		navigation.navigate("LocationAdd", {
			id: "vehicle-service-area",
			returnroute: "TransportServiceVehicles",
			...(last ? { latitude: last.latitude, longitude: last.longitude } : {}),
		});
	};

	const onRemoveServiceAreaPress = (id: string) =>
		setForm((f) => ({ ...f, serviceAreas: f.serviceAreas.filter((a) => a.id !== id) }));

	// A vehicle parks at one of the service's parking locations: the one chosen, else the default.
	const defaultParking = () => service.parkingLocations.find((l) => l.isDefault) || service.parkingLocations[0];
	const parkingOf = (id?: string) => (id && service.parkingLocations.find((l) => l.id === id)) || defaultParking();

	const findLayout = (id?: string) => (id ? layouts.find(l => layoutId(l) === id) : undefined);

	// ---------- actions ----------

	const openAdd = () => {
		appStore.vehicle.reset();
		setForm({ ...EMPTY_FORM, parkingLocationId: defaultParking()?.id || "" });
		setErrors({});
		setFormIndex(-1);
	};

	const openEdit = (index: number) => {
		const v = vehicles[index];
		if (!v) return;
		appStore.vehicle.reset();
		appStore.vehicle.setId(v.id || "");
		appStore.vehicle.setTitle(v.title || "");
		appStore.vehicle.setRegNumber(v.regNumber || "");
		appStore.vehicle.setPhotos((v.photos || []).map(photoUrl));
		setForm({
			title: v.title || "",
			regNumber: v.regNumber || "",
			vehicleType: v.vehicleType || vehcileTypes[0].name,
			vehicleSeatLayoutId: v.vehicleSeatLayoutId || "",
			serviceAreas: (v.serviceAreas || []).map((a: any) => ({ id: a.id || newId(), place: a.place, latitude: a.latitude, longitude: a.longitude })),
			parkingLocationId: parkingOf(v.parkingLocationId)?.id || "",
		});
		setErrors({});
		setFormIndex(index);
	};

	const closeForm = () => {
		setFormIndex(null);
		appStore.vehicle.reset();
	};

	// The problems found, also shown at their fields; empty when the form is fine.
	const validate = (): string[] => {
		const e: { title?: string; regNumber?: string } = {};
		if (!form.title.trim()) e.title = "Give the vehicle a name";
		if (!form.regNumber.trim()) {
			e.regNumber = "Registration number is required";
		} else if (vehicles.some((v, i) => i !== formIndex && normalizePlate(v.regNumber) === normalizePlate(form.regNumber))) {
			e.regNumber = "Another vehicle already has this number";
		}
		setErrors(e);
		return [e.title, e.regNumber].filter(Boolean) as string[];
	};

	const onSubmit = () => {
		const problems = validate();
		if (problems.length) {
			// The fields are at the top, out of sight from the button.
			refForm.current?.scrollTo({ y: 0, animated: true });
			Alert.alert("Can't update the vehicle yet", problems.join("\n"));
			return;
		}
		const details = {
			title: form.title.trim(),
			regNumber: form.regNumber.trim().toUpperCase(),
			vehicleType: form.vehicleType,
			vehicleSeatLayoutId: form.vehicleSeatLayoutId,
			serviceAreas: form.serviceAreas,
			parkingLocationId: parkingOf(form.parkingLocationId)?.id || "",
		};
		try {
			if (formIndex === -1) {
				service.addVehicleDetails({ id: newId(), ...details });
			} else if (formIndex !== null) {
				service.updateVehicleAt(formIndex, details);
			}
		} catch (err: any) {
			console.log(err);
			Alert.alert("Couldn't update the vehicle", err?.message || "Please try again.");
			return;
		}
		closeForm();
	};

	const onCardPress = (v: any, index: number) => {
		if (pickMode) {
			appStore.tour.schedules[route.params?.index]?.setVehicleId(v.regNumber);
			navigation.navigate("TourSchedule", { index: route.params?.index });
			return;
		}
		appStore.vehicle.reset();
		appStore.vehicle.setId(v.id || "");
		appStore.vehicle.setTitle(v.title || "");
		appStore.vehicle.setRegNumber(v.regNumber || "");
		appStore.vehicle.setVehicleType(v.vehicleType || "");
		appStore.vehicle.setPhotos((v.photos || []).map(photoUrl));
		navigation.navigate("Vehicle");
	};

	const onMorePress = (index: number) => {
		setSelectedIndex(index);
		refActions.current?.open();
	};

	const onDeleteConfirm = () => {
		service.deleteVehicleAt(selectedIndex);
		refDeleteConfirm.current?.close();
		refActions.current?.close();
		setSelectedIndex(-1);
	};

	// ---------- render ----------

	const renderVehicleCard = (v: any, index: number) => {
		// Skip blank entries (server URL with no file) and photos that failed to load.
		const usable = (list: any[]): string[] => (list || [])
			.map(photoUrl)
			.filter((url: string) => !!url && !url.endsWith("/") && !failedPhotos.includes(url));
		const layout = findLayout(v.vehicleSeatLayoutId);
		const ownPhotos = usable(v.photos);
		// No photo of its own: show its seat layout's photos, or the layout's first photo from the server.
		const layoutPhotos = ownPhotos.length > 0 ? [] : (() => {
			const listed = usable(layout?.photos);
			if (listed.length > 0) return listed;
			const first = seatLayoutPhotoUrl(v.vehicleSeatLayoutId);
			return first && !failedPhotos.includes(first) ? [first] : [];
		})();
		const photos = ownPhotos.length > 0 ? ownPhotos : layoutPhotos;
		const fromLayout = ownPhotos.length === 0 && photos.length > 0;
		const photo = photos[0];
		const showPhoto = !!photo;
		const ts = typeStyle(v.vehicleType);
		const seats = layout ? getSeatLayoutCapacity(layout) : Number(v.noOfSeats) || 0;
		const isNew = !pickMode && serverVehicles !== null && serverIndexOf(v, index) < 0;

		const cardPressProps = {
			activeOpacity: 0.9,
			onPress: () => onCardPress(v, index),
			onLongPress: pickMode ? undefined : () => onMorePress(index),
			accessibilityRole: "button" as const,
			accessibilityLabel: pickMode ? `Choose ${v.title}` : `Open ${v.title}`,
		};

		// The photo sits outside the card's touchable so a tap opens the gallery instead of the vehicle.
		return (
			<View key={v.id || "vehicle_" + index} style={styles.card}>
				<View style={styles.photoWrap}>
					{showPhoto ? (
						<View style={styles.photo}>
							{/* A blurred copy fills the frame so the whole photo can show without cropping. */}
							<Image source={{ uri: photo }} contentFit="cover" blurRadius={24} style={StyleSheet.absoluteFill} />
							<View style={[StyleSheet.absoluteFill, styles.photoBackdropShade]} pointerEvents="none" />
							<Galeria urls={photos}>
								<Galeria.Image>
									<Image
										source={{ uri: photo }}
										contentFit="contain"
										style={styles.photoFull}
										transition={150}
										onError={() => setFailedPhotos(prev => prev.includes(photo) ? prev : [...prev, photo])} />
								</Galeria.Image>
							</Galeria>
						</View>
					) : (
						<TouchableOpacity style={[styles.photo, styles.photoPlaceholder]} {...cardPressProps}>
							<MaterialIcons name={vehicleTypeIcon(v.vehicleType)} size={48} color="#C7D2FE" />
							<RNText style={styles.photoPlaceholderText}>No photo yet</RNText>
						</TouchableOpacity>
					)}
					<View style={[styles.typeBadge, { backgroundColor: ts.tint }]} pointerEvents="none">
						<RNText style={[styles.typeBadgeText, { color: ts.color }]}>{v.vehicleType || "Vehicle"}</RNText>
					</View>
					{fromLayout && (
						<View style={styles.layoutPhotoTag} pointerEvents="none">
							<MaterialIcons name="event-seat" size={12} color="#FFFFFF" />
							<RNText style={styles.photoCountText}>Seat layout photo</RNText>
						</View>
					)}
					{photos.length > 1 && (
						<View style={styles.photoCount} pointerEvents="none">
							<MaterialIcons name="photo-library" size={12} color="#FFFFFF" />
							<RNText style={styles.photoCountText}>{photos.length}</RNText>
						</View>
					)}
					{!pickMode && (
						<TouchableOpacity
							style={styles.moreButton}
							onPress={() => onMorePress(index)}
							hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
							accessibilityLabel={`Actions for ${v.title}`}>
							<MaterialIcons name="more-vert" size={20} color="#111827" />
						</TouchableOpacity>
					)}
				</View>

				<TouchableOpacity style={styles.cardBody} {...cardPressProps}>
					<View style={styles.titleRow}>
						<RNText style={styles.title} numberOfLines={1}>{v.title || "Untitled vehicle"}</RNText>
						{isNew && (
							<View style={styles.newBadge}><RNText style={styles.newBadgeText}>NOT SAVED</RNText></View>
						)}
					</View>
					<View style={styles.metaRow}>
						{!!v.regNumber && (
							<View style={styles.plate}><RNText style={styles.plateText}>{v.regNumber}</RNText></View>
						)}
						{seats > 0 && (
							<View style={styles.pill}>
								<MaterialIcons name="event-seat" size={13} color={PRIMARY} />
								<RNText style={styles.pillText}>{seats} seats</RNText>
							</View>
						)}
					</View>
					<View style={styles.layoutRow}>
						<MaterialIcons name="grid-view" size={14} color={layout ? "#6B7280" : "#D97706"} />
						<RNText style={[styles.layoutText, !layout && { color: "#D97706" }]} numberOfLines={1}>
							{layout ? layout.title : v.vehicleSeatLayoutId ? "Seat layout not found" : "No seat layout"}
						</RNText>
						{pickMode && <MaterialIcons name="chevron-right" size={22} color="#9CA3AF" style={{ marginLeft: "auto" }} />}
					</View>
					{!pickMode && !!parkingOf(v.parkingLocationId) && (
						<View style={styles.layoutRow}>
							<MaterialIcons name="local-parking" size={14} color="#1D4ED8" />
							<RNText style={styles.layoutText} numberOfLines={1}>
								{parkingOf(v.parkingLocationId)!.location_name}{parkingOf(v.parkingLocationId)!.isDefault ? " (default)" : ""}
							</RNText>
						</View>
					)}
					{(v.serviceAreas || []).length > 0 && (
						<View style={styles.layoutRow}>
							<MaterialIcons name="place" size={14} color="#047857" />
							<RNText style={styles.layoutText} numberOfLines={1}>{areasText(v.serviceAreas)}</RNText>
						</View>
					)}
				</TouchableOpacity>
			</View>
		);
	};

	const renderInput = (key: "title" | "regNumber", label: string, placeholder: string, icon: keyof typeof MaterialIcons.glyphMap) => {
		const error = errors[key];
		return (
			<View style={styles.field}>
				<RNText style={styles.fieldLabel}>{label}</RNText>
				<View style={[styles.inputWrap, focused === key && styles.inputWrapFocus, !!error && styles.inputWrapError]}>
					<MaterialIcons name={icon} size={18} color={error ? "#DC2626" : focused === key ? PRIMARY : "#9CA3AF"} />
					<TextInput
						style={styles.input}
						value={form[key]}
						placeholder={placeholder}
						placeholderTextColor="#9CA3AF"
						autoCapitalize={key === "regNumber" ? "characters" : "words"}
						onFocus={() => setFocused(key)}
						onBlur={() => setFocused("")}
						onChangeText={text => {
							setForm(f => ({ ...f, [key]: text }));
							if (error) setErrors(e => ({ ...e, [key]: undefined }));
						}}
						selectionColor={PRIMARY}
						cursorColor={PRIMARY} />
				</View>
				{!!error && <RNText style={styles.errorText}>{error}</RNText>}
			</View>
		);
	};

	const renderForm = () => {
		const isAdd = formIndex === -1;
		const editing = !isAdd && formIndex !== null ? vehicles[formIndex] : null;
		const serverIndex = editing ? serverIndexOf(editing, formIndex as number) : -1;

		return (
			<ScrollView ref={refForm} style={styles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
				<View style={styles.formHeader}>
					<View style={{ flex: 1 }}>
						<RNText style={styles.formTitle}>{isAdd ? "Add vehicle" : "Edit vehicle"}</RNText>
						<RNText style={styles.formSubtitle}>{service.name || "Transport service"}</RNText>
					</View>
					<TouchableOpacity style={styles.closeButton} onPress={closeForm} accessibilityLabel="Close">
						<MaterialIcons name="close" size={20} color="#374151" />
					</TouchableOpacity>
				</View>

				<RNText style={styles.sectionTitle}>Vehicle type</RNText>
				<View style={[styles.panel, styles.typePanel]}>
					<VehicleTypeSelectDropdown
						value={form.vehicleType}
						colorsFor={typeStyle}
						onChange={vehicleType => setForm(f => ({ ...f, vehicleType }))} />
				</View>

				<RNText style={styles.sectionTitle}>Details</RNText>
				<View style={styles.panel}>
					{renderInput("title", "Name", "e.g. 2010 Mitsubishi Rosa", "label-outline")}
					{renderInput("regNumber", "Registration number", "e.g. NA-1234", "pin")}
				</View>

				<RNText style={styles.sectionTitle}>Seat layout</RNText>
				<View style={[styles.panel, styles.layoutPanel]}>
					<SeatLayoutSelectDropdown
						layouts={layouts}
						value={form.vehicleSeatLayoutId}
						onChange={vehicleSeatLayoutId => setForm(f => ({ ...f, vehicleSeatLayoutId }))} />
				</View>

				<RNText style={styles.sectionTitle}>Parking location</RNText>
				<View style={[styles.panel, { paddingVertical: 4 }]}>
					{service.parkingLocations.length === 0 ? (
						<RNText style={styles.areaEmpty}>This transport service has no parking locations yet. Add them on the transport service page; the vehicle then parks at the default one.</RNText>
					) : service.parkingLocations.map((l, i) => {
						const on = parkingOf(form.parkingLocationId)?.id === l.id;
						return (
							<TouchableOpacity key={l.id} style={[styles.areaRow, i < service.parkingLocations.length - 1 && styles.areaDivider]}
								onPress={() => setForm((f) => ({ ...f, parkingLocationId: l.id }))} activeOpacity={0.75}
								accessibilityRole="radio" accessibilityState={{ selected: on }}
								accessibilityLabel={`${l.location_name}${l.isDefault ? ", the service's default" : ""}`}>
								<MaterialIcons name={on ? "radio-button-checked" : "radio-button-unchecked"} size={22} color={on ? PRIMARY : "#9CA3AF"} style={{ marginRight: 10 }} />
								<View style={[styles.areaIcon, { backgroundColor: "#EFF6FF" }]}>
									<MaterialIcons name="local-parking" size={18} color="#1D4ED8" />
								</View>
								<RNText style={styles.areaTitle} numberOfLines={2}>{l.location_name}</RNText>
								{l.isDefault && (
									<View style={styles.defaultTag}>
										<MaterialIcons name="star" size={11} color="#B45309" />
										<RNText style={styles.defaultTagText}>DEFAULT</RNText>
									</View>
								)}
							</TouchableOpacity>
						);
					})}
				</View>

				<RNText style={styles.sectionTitle}>Service areas</RNText>
				<View style={[styles.panel, { paddingVertical: 4 }]}>
					{form.serviceAreas.length === 0 && (
						<RNText style={styles.areaEmpty}>No areas yet. Add the towns or places this vehicle would rather work in.</RNText>
					)}
					{form.serviceAreas.map((area) => (
						<View key={area.id} style={[styles.areaRow, styles.areaDivider]}>
							<View style={[styles.areaIcon, { backgroundColor: "#ECFDF5" }]}>
								<MaterialIcons name="place" size={18} color="#047857" />
							</View>
							<RNText style={styles.areaTitle} numberOfLines={2}>{area.place}</RNText>
							<TouchableOpacity style={styles.areaRemove} onPress={() => onRemoveServiceAreaPress(area.id)} hitSlop={8}
								accessibilityRole="button" accessibilityLabel={`Remove ${area.place}`}>
								<MaterialIcons name="close" size={18} color="#6B7280" />
							</TouchableOpacity>
						</View>
					))}
					<TouchableOpacity style={styles.areaRow} onPress={onAddServiceAreaPress} activeOpacity={0.75} accessibilityRole="button" accessibilityLabel="Add service area">
						<View style={[styles.areaIcon, { backgroundColor: "#EEF2FF" }]}>
							<MaterialIcons name="add-location-alt" size={18} color={PRIMARY} />
						</View>
						<RNText style={[styles.areaTitle, { color: PRIMARY }]}>Add service area</RNText>
						<MaterialIcons name="chevron-right" size={22} color="#9CA3AF" />
					</TouchableOpacity>
				</View>

				{!isAdd && (
					<>
						<RNText style={styles.sectionTitle}>Photos</RNText>
						<View style={styles.panel}>
							{serverIndex >= 0 ? (
								<VehiclePhotosAddCard
									navigation={navigation}
									errorMessageHandler={() => {}}
									update={false}
									vehicleIndex={serverIndex}
									loadVehicles={refreshPhotos} />
							) : (
								<View style={styles.inlineEmpty}>
									<MaterialIcons name="photo-camera" size={20} color="#9CA3AF" />
									<RNText style={styles.inlineEmptyText}>Save the transport service first, then come back to add photos.</RNText>
								</View>
							)}
						</View>
					</>
				)}

				<TouchableOpacity style={styles.primaryButton} onPress={onSubmit} activeOpacity={0.85} accessibilityRole="button">
					<MaterialIcons name={isAdd ? "add" : "check"} size={20} color="#FFFFFF" />
					<RNText style={styles.primaryButtonText}>{isAdd ? "Add Vehicle" : "Done"}</RNText>
				</TouchableOpacity>
				<RNText style={styles.footnote}>Changes are saved when you tap Save Changes on the transport service page.</RNText>
			</ScrollView>
		);
	};

	if (loading) {
		return (
			<View style={styles.loadingBox}>
				<ActivityIndicator size="large" color={PRIMARY} />
				<RNText style={styles.loadingText}>Loading vehicles…</RNText>
			</View>
		);
	}

	if (formIndex !== null) return renderForm();

	const selected = selectedIndex >= 0 ? vehicles[selectedIndex] : null;

	return (
		<View style={styles.screen}>
			<ScrollView style={styles.screen} contentContainerStyle={styles.content}>
				{pickMode && (
					<View style={styles.pickBanner}>
						<MaterialIcons name="touch-app" size={18} color={PRIMARY} />
						<RNText style={styles.pickBannerText}>Tap a vehicle to use it for this tour schedule.</RNText>
					</View>
				)}

				{pickMode && serverVehicles === null && (
					<View style={styles.pickBanner}>
						<MaterialIcons name="cloud-off" size={18} color="#DC2626" />
						<RNText style={[styles.pickBannerText, { color: "#991B1B" }]}>Couldn't load vehicles. Check your connection and try again.</RNText>
					</View>
				)}

				{vehicles.length > 0 && (
					<View style={styles.summary}>
						<View style={styles.summaryIcon}>
							<MaterialIcons name="directions-bus" size={22} color={PRIMARY} />
						</View>
						<View style={{ flex: 1 }}>
							<RNText style={styles.summaryValue}>{vehicles.length} {vehicles.length === 1 ? "vehicle" : "vehicles"}</RNText>
							{!!service.name && <RNText style={styles.summaryLabel} numberOfLines={1}>{service.name}</RNText>}
						</View>
						{!pickMode && (
							<TouchableOpacity style={styles.summaryAdd} onPress={openAdd} activeOpacity={0.85} accessibilityRole="button">
								<MaterialIcons name="add" size={18} color="#FFFFFF" />
								<RNText style={styles.summaryAddText}>Add</RNText>
							</TouchableOpacity>
						)}
					</View>
				)}

				{vehicles.map(renderVehicleCard)}

				{vehicles.length === 0 && (
					<View style={styles.emptyState}>
						<View style={styles.emptyIcon}>
							<MaterialIcons name="directions-bus" size={40} color={PRIMARY} />
						</View>
						<RNText style={styles.emptyTitle}>No vehicles yet</RNText>
						<RNText style={styles.emptySubtitle}>
							{pickMode ? "This transport service has no saved vehicles." : "Add the buses and vans this transport service runs."}
						</RNText>
						{!pickMode && (
							<TouchableOpacity style={[styles.primaryButton, { alignSelf: "center", paddingHorizontal: 22 }]} onPress={openAdd} activeOpacity={0.85}>
								<MaterialIcons name="add" size={20} color="#FFFFFF" />
								<RNText style={styles.primaryButtonText}>Add Vehicle</RNText>
							</TouchableOpacity>
						)}
					</View>
				)}
			</ScrollView>

			{/* Actions */}
			<RBSheet ref={refActions} draggable height={250} customStyles={{ container: styles.sheet, draggableIcon: styles.sheetHandle }}>
				{selected && (
					<View style={styles.sheetBody}>
						<RNText style={styles.sheetTitle} numberOfLines={1}>{selected.title || "Vehicle"}</RNText>
						{!!selected.regNumber && <RNText style={styles.sheetSubtitle}>{selected.regNumber}</RNText>}
						<TouchableOpacity style={styles.actionRow} onPress={() => { refActions.current?.close(); openEdit(selectedIndex); }}>
							<View style={[styles.actionIcon, { backgroundColor: "#EEF2FF" }]}>
								<MaterialIcons name="edit" size={18} color={PRIMARY} />
							</View>
							<RNText style={styles.actionText}>Edit vehicle</RNText>
							<MaterialIcons name="chevron-right" size={22} color="#9CA3AF" />
						</TouchableOpacity>
						<TouchableOpacity style={styles.actionRow} onPress={() => refDeleteConfirm.current?.open()}>
							<View style={[styles.actionIcon, { backgroundColor: "#FEE2E2" }]}>
								<MaterialIcons name="delete-outline" size={18} color="#DC2626" />
							</View>
							<RNText style={[styles.actionText, { color: "#DC2626" }]}>Remove vehicle</RNText>
							<MaterialIcons name="chevron-right" size={22} color="#9CA3AF" />
						</TouchableOpacity>
					</View>
				)}

				<RBSheet ref={refDeleteConfirm} draggable height={290} customStyles={{ container: styles.sheet, draggableIcon: styles.sheetHandle }}>
					<View style={[styles.sheetBody, { alignItems: "center" }]}>
						<View style={styles.dangerIcon}>
							<MaterialIcons name="warning-amber" size={28} color="#DC2626" />
						</View>
						<RNText style={styles.sheetTitle}>Remove {selected?.title || "this vehicle"}?</RNText>
						<RNText style={styles.confirmText}>
							It will be removed from this transport service when you tap Save Changes.
						</RNText>
						<View style={styles.buttonRow}>
							<TouchableOpacity style={[styles.secondaryButton, { flex: 1 }]} onPress={() => refDeleteConfirm.current?.close()}>
								<RNText style={styles.secondaryButtonText}>Cancel</RNText>
							</TouchableOpacity>
							<TouchableOpacity style={[styles.dangerButton, { flex: 1, marginLeft: 10 }]} onPress={onDeleteConfirm}>
								<RNText style={styles.dangerButtonText}>Remove</RNText>
							</TouchableOpacity>
						</View>
					</View>
				</RBSheet>
			</RBSheet>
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

	pickBanner: {
		flexDirection: "row", alignItems: "center", backgroundColor: "#EEF2FF",
		borderRadius: 14, padding: 12, marginBottom: 10,
	},
	pickBannerText: { flex: 1, marginLeft: 8, color: "#3730A3", fontSize: 13, fontWeight: "600" },

	summary: {
		flexDirection: "row", alignItems: "center", backgroundColor: "#FFFFFF",
		borderRadius: 18, padding: 14, marginBottom: 4, ...shadow,
	},
	summaryIcon: {
		width: 44, height: 44, borderRadius: 14, backgroundColor: "#EEF2FF",
		alignItems: "center", justifyContent: "center", marginRight: 12,
	},
	summaryValue: { fontSize: 17, fontWeight: "800", color: "#1E1B4B" },
	summaryLabel: { fontSize: 13, color: "#6B7280", marginTop: 1 },
	summaryAdd: {
		flexDirection: "row", alignItems: "center", backgroundColor: PRIMARY,
		paddingVertical: 8, paddingHorizontal: 12, borderRadius: 10, marginLeft: 8,
	},
	summaryAddText: { color: "#FFFFFF", fontWeight: "700", fontSize: 14, marginLeft: 2 },

	card: { backgroundColor: "#FFFFFF", borderRadius: 20, marginTop: 12, overflow: "hidden", ...shadow },
	photoWrap: { position: "relative" },
	photo: { width: "100%", aspectRatio: 16 / 10, backgroundColor: "#EEF2FF", overflow: "hidden" },
	photoFull: { width: "100%", height: "100%" },
	photoBackdropShade: { backgroundColor: "rgba(17,24,39,0.18)" },
	photoPlaceholder: { alignItems: "center", justifyContent: "center" },
	photoPlaceholderText: { marginTop: 4, color: "#A5B4FC", fontSize: 12, fontWeight: "600" },
	typeBadge: { position: "absolute", top: 12, left: 12, paddingVertical: 4, paddingHorizontal: 10, borderRadius: 999 },
	typeBadgeText: { fontSize: 12, fontWeight: "800" },
	layoutPhotoTag: {
		position: "absolute", bottom: 10, right: 12, flexDirection: "row", alignItems: "center",
		backgroundColor: "rgba(17,24,39,0.6)", paddingVertical: 3, paddingHorizontal: 8, borderRadius: 999,
	},
	photoCount: {
		position: "absolute", bottom: 10, left: 12, flexDirection: "row", alignItems: "center",
		backgroundColor: "rgba(17,24,39,0.6)", paddingVertical: 3, paddingHorizontal: 8, borderRadius: 999,
	},
	photoCountText: { color: "#FFFFFF", fontSize: 11, fontWeight: "700", marginLeft: 4 },
	moreButton: {
		position: "absolute", top: 10, right: 10, width: 34, height: 34, borderRadius: 17,
		backgroundColor: "rgba(255,255,255,0.92)", alignItems: "center", justifyContent: "center",
	},
	cardBody: { padding: 14 },
	titleRow: { flexDirection: "row", alignItems: "center" },
	title: { flexShrink: 1, fontSize: 17, fontWeight: "800", color: "#111827" },
	newBadge: { marginLeft: 8, backgroundColor: "#FEF3C7", borderRadius: 6, paddingVertical: 2, paddingHorizontal: 6 },
	newBadgeText: { color: "#B45309", fontSize: 10, fontWeight: "800", letterSpacing: 0.5 },
	metaRow: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", marginTop: 8 },
	plate: {
		backgroundColor: "#FDE047", borderColor: "#1F2937", borderWidth: 1.5, borderRadius: 6,
		paddingVertical: 3, paddingHorizontal: 8, marginRight: 8,
	},
	plateText: { color: "#111827", fontSize: 12, fontWeight: "800", letterSpacing: 0.8 },
	pill: {
		flexDirection: "row", alignItems: "center", backgroundColor: "#EEF2FF",
		borderRadius: 999, paddingVertical: 4, paddingHorizontal: 9,
	},
	pillText: { color: PRIMARY, fontSize: 12, fontWeight: "700", marginLeft: 4 },
	layoutRow: { flexDirection: "row", alignItems: "center", marginTop: 10 },
	layoutText: { flexShrink: 1, marginLeft: 6, color: "#6B7280", fontSize: 13 },

	emptyState: { alignItems: "center", paddingVertical: 60, paddingHorizontal: 30 },
	emptyIcon: {
		width: 80, height: 80, borderRadius: 40, backgroundColor: "#EEF2FF",
		alignItems: "center", justifyContent: "center", marginBottom: 16,
	},
	emptyTitle: { fontSize: 18, fontWeight: "800", color: "#1E1B4B" },
	emptySubtitle: { marginTop: 6, fontSize: 14, color: "#6B7280", textAlign: "center" },

	// Form
	formHeader: { flexDirection: "row", alignItems: "center", marginBottom: 4 },
	formTitle: { fontSize: 22, fontWeight: "800", color: "#1E1B4B" },
	formSubtitle: { fontSize: 13, color: "#6B7280", marginTop: 2 },
	closeButton: {
		width: 36, height: 36, borderRadius: 18, backgroundColor: "#FFFFFF",
		alignItems: "center", justifyContent: "center", ...shadow,
	},
	sectionTitle: {
		marginTop: 20, marginBottom: 8, marginLeft: 4, fontSize: 12, fontWeight: "800",
		color: "#6B7280", textTransform: "uppercase", letterSpacing: 0.8,
	},
	panel: { backgroundColor: "#FFFFFF", borderRadius: 18, padding: 14, ...shadow },
	// Lifted above the sections below so the dropdown list overlays them.
	typePanel: { zIndex: 10, elevation: 10 },
	layoutPanel: { zIndex: 9, elevation: 9 },

	field: { marginBottom: 12 },
	fieldLabel: { fontSize: 13, fontWeight: "700", color: "#374151", marginBottom: 6 },
	inputWrap: {
		flexDirection: "row", alignItems: "center", borderWidth: 1, borderColor: "#E5E7EB",
		backgroundColor: "#F9FAFB", borderRadius: 12, paddingHorizontal: 12,
	},
	inputWrapFocus: { borderColor: PRIMARY, backgroundColor: "#FFFFFF" },
	inputWrapError: { borderColor: "#FCA5A5", backgroundColor: "#FEF2F2" },
	input: { flex: 1, paddingVertical: 12, paddingHorizontal: 8, fontSize: 15, color: "#111827" },
	errorText: { color: "#DC2626", fontSize: 12, marginTop: 4 },

	defaultTag: { flexDirection: "row", alignItems: "center", gap: 3, marginLeft: 8, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, backgroundColor: "#FEF3C7" },
	defaultTagText: { fontSize: 10, fontWeight: "800", color: "#B45309", letterSpacing: 0.4 },
	areaEmpty: { paddingVertical: 10, color: "#6B7280", fontSize: 13 },
	areaRow: { flexDirection: "row", alignItems: "center", paddingVertical: 10 },
	areaDivider: { borderBottomWidth: 1, borderBottomColor: "#F3F4F6" },
	areaIcon: { width: 34, height: 34, borderRadius: 10, alignItems: "center", justifyContent: "center", marginRight: 12 },
	areaTitle: { flex: 1, fontSize: 15, fontWeight: "700", color: "#1F2937" },
	areaRemove: { width: 30, height: 30, borderRadius: 15, backgroundColor: "#F3F4F6", alignItems: "center", justifyContent: "center", marginLeft: 8 },
	inlineEmpty: { flexDirection: "row", alignItems: "center" },
	inlineEmptyText: { flex: 1, marginLeft: 8, color: "#6B7280", fontSize: 13 },

	primaryButton: {
		flexDirection: "row", alignItems: "center", justifyContent: "center",
		backgroundColor: PRIMARY, paddingVertical: 14, borderRadius: 14, marginTop: 22,
	},
	primaryButtonText: { color: "#FFFFFF", fontSize: 16, fontWeight: "700", marginLeft: 6 },
	footnote: { textAlign: "center", color: "#9CA3AF", fontSize: 12, marginTop: 10 },

	// Sheets
	sheet: { borderTopLeftRadius: 22, borderTopRightRadius: 22, backgroundColor: "#FFFFFF" },
	sheetHandle: { backgroundColor: "#D1D5DB", width: 40 },
	sheetBody: { paddingHorizontal: 18, paddingTop: 4, paddingBottom: 18 },
	sheetTitle: { fontSize: 18, fontWeight: "800", color: "#1E1B4B", textAlign: "center" },
	sheetSubtitle: { fontSize: 13, color: "#6B7280", textAlign: "center", marginTop: 2, marginBottom: 6 },
	actionRow: { flexDirection: "row", alignItems: "center", paddingVertical: 12 },
	actionIcon: { width: 36, height: 36, borderRadius: 10, alignItems: "center", justifyContent: "center", marginRight: 12 },
	actionText: { flex: 1, fontSize: 15, fontWeight: "700", color: "#111827" },
	dangerIcon: {
		width: 56, height: 56, borderRadius: 28, backgroundColor: "#FEE2E2",
		alignItems: "center", justifyContent: "center", marginBottom: 12,
	},
	confirmText: { fontSize: 14, color: "#6B7280", textAlign: "center", marginTop: 6 },
	buttonRow: { flexDirection: "row", alignSelf: "stretch", marginTop: 18 },
	secondaryButton: {
		alignItems: "center", paddingVertical: 12, borderRadius: 12,
		borderWidth: 1, borderColor: "#E5E7EB", backgroundColor: "#FFFFFF",
	},
	secondaryButtonText: { color: "#374151", fontSize: 15, fontWeight: "700" },
	dangerButton: { alignItems: "center", paddingVertical: 12, borderRadius: 12, backgroundColor: "#DC2626" },
	dangerButtonText: { color: "#FFFFFF", fontSize: 15, fontWeight: "700" },
});

export default observer(VehicleList);
