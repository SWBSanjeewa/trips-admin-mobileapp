import { TopNavigation, TopNavigationAction } from "@ui-kitten/components";
import React, { useState, useRef } from "react";
import { StyleSheet, View, ScrollView, Text as RNText, TouchableOpacity, TextInput, Linking } from "react-native";
import AppStore from "../../../store/AppStore";
import { observer } from "mobx-react";
import { useStore } from "mobx-store-provider";
import RBSheet from "react-native-raw-bottom-sheet";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import * as Contacts from "expo-contacts";
import { SafeAreaLayout } from "../../../components/safe-area-layout.component";
import { PlusOutlineIcon } from "../../../components/icons";
import { BackButton } from "../../../components/back-button.component";
import { PersonAvatar } from "../../../components/person-avatar.component";

const PRIMARY = "#4F46E5";

export type PeopleKind = "owner" | "driver";

type KindConfig = {
	title: string;
	singular: string;
	plural: string;
	icon: keyof typeof MaterialIcons.glyphMap;
	color: string;
	tint: string;
	emptyHint: string;
};

const KINDS: Record<PeopleKind, KindConfig> = {
	owner: {
		title: "Owners",
		singular: "owner",
		plural: "owners",
		icon: "admin-panel-settings",
		color: PRIMARY,
		tint: "#EEF2FF",
		emptyHint: "Owners can manage this transport service. Add at least one.",
	},
	driver: {
		title: "Drivers",
		singular: "driver",
		plural: "drivers",
		icon: "badge",
		color: "#B45309",
		tint: "#FEF3C7",
		emptyHint: "Add the drivers who work for this transport service.",
	},
};

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const normalizeNumber = (n: string) => (n || "").replace(/[^+\d]+/g, "");

type Props = { navigation: any; kind: PeopleKind };

const TransportServicePeopleList = ({ navigation, kind }: Props): React.ReactElement => {

	const k = KINDS[kind];
	const appStore = useStore(AppStore);
	const service = appStore.transportService;

	const people: any[] = (kind === "owner" ? service.owners : service.drivers).slice();

	const refAdd = useRef<any>();
	const refEdit = useRef<any>();

	const [addMode, setAddMode] = useState<"choose" | "manual">("choose");
	const [name, setName] = useState("");
	const [mobileNumber, setMobileNumber] = useState("");
	const [nameError, setNameError] = useState("");
	const [mobileError, setMobileError] = useState("");
	const [pickerError, setPickerError] = useState("");
	const [confirmDelete, setConfirmDelete] = useState(false);
	const [selected, setSelected] = useState<any>(null);

	const add = (n: string, m: string) =>
		kind === "owner" ? service.addOwner(n, m) : service.addDriver(n, m);
	const update = (n: string, m: string) =>
		kind === "owner" ? service.updateOwner(n, m) : service.updateDriver(n, m);
	const remove = (m: string) =>
		kind === "owner" ? service.deleteOwner(m) : service.deleteDriver(m);

	const exists = (m: string) =>
		people.some(p => normalizeNumber(p.mobileNumber) === normalizeNumber(m));

	const resetForm = () => {
		setName("");
		setMobileNumber("");
		setNameError("");
		setMobileError("");
		setPickerError("");
	};

	const onAddPress = () => {
		resetForm();
		setAddMode("choose");
		refAdd.current?.open();
	};

	const openContactPicker = async () => {
		setPickerError("");
		const { status } = await Contacts.requestPermissionsAsync();
		if (status !== "granted") {
			setPickerError("Allow access to contacts to pick from your phone book.");
			return;
		}
		const contact: any = await Contacts.presentContactPickerAsync();
		if (!contact) return;

		let phNo = contact.phoneNumbers?.[0]?.number?.replace(/[^+\d]+/g, "").replace(/^0+/, "") || "";
		if (!phNo) {
			setPickerError("That contact has no phone number.");
			return;
		}
		if (!phNo.startsWith("+")) {
			phNo = (service.countryCode || appStore.bus.countryCode || "") + phNo;
		}
		let fullName = contact.name;
		if (!fullName) {
			const first = contact.firstName || "";
			const middle = contact.middleName ? ` ${contact.middleName}` : "";
			const last = contact.lastName || "";
			fullName = `${first}${middle} ${last}`.trim().replace(/\s+/g, " ");
		}
		if (exists(phNo)) {
			setPickerError(`${fullName || phNo} is already in the list.`);
			return;
		}
		add(fullName || phNo, phNo);
		refAdd.current?.close();
	};

	const onManualAdd = () => {
		let valid = true;
		const n = name.trim();
		const m = mobileNumber.trim();
		setNameError("");
		setMobileError("");
		if (!n) {
			setNameError("Name is required");
			valid = false;
		}
		if (!m) {
			setMobileError("Mobile number is required");
			valid = false;
		} else if (normalizeNumber(m).replace("+", "").length < 9) {
			setMobileError("Enter a valid mobile number");
			valid = false;
		} else if (exists(m)) {
			setMobileError(`This number is already in the ${k.plural} list`);
			valid = false;
		}
		if (!valid) return;
		add(n, m);
		resetForm();
		refAdd.current?.close();
	};

	const onCardPress = (info: any) => {
		setSelected(info);
		setName(info.name || "");
		setNameError("");
		setConfirmDelete(false);
		refEdit.current?.open();
	};

	const onSaveEdit = () => {
		const n = name.trim();
		if (!n) {
			setNameError("Name is required");
			return;
		}
		update(n, selected.mobileNumber);
		refEdit.current?.close();
	};

	const onDelete = () => {
		remove(selected.mobileNumber);
		setConfirmDelete(false);
		refEdit.current?.close();
	};

	const onCall = (n: string) => Linking.openURL("tel:" + n).catch(() => {});
	const onMessage = (n: string) => Linking.openURL("sms:" + n).catch(() => {});

	const renderBackAction = () => <BackButton onPress={navigation.goBack} />;
	const renderAddAction = () => <TopNavigationAction icon={PlusOutlineIcon} onPress={onAddPress} />;

	const renderCard = (info: any, index: number) => (
		<TouchableOpacity
			key={info.mobileNumber || kind + "_" + index}
			style={styles.card}
			activeOpacity={0.85}
			onPress={() => onCardPress(info)}
			accessibilityRole="button"
			accessibilityLabel={`Edit ${info.name}`}>
			<PersonAvatar name={info.name} mobileNumber={info.mobileNumber} size={52} />
			<View style={styles.cardBody}>
				<RNText style={styles.name} numberOfLines={1}>{info.name || `Unnamed ${k.singular}`}</RNText>
				<View style={styles.roleRow}>
					<MaterialIcons name={k.icon} size={13} color={k.color} />
					<RNText style={[styles.role, { color: k.color }]}>{capitalize(k.singular)}</RNText>
					{!!info.mobileNumber && <RNText style={styles.phone} numberOfLines={1}> · {info.mobileNumber}</RNText>}
				</View>
			</View>
			{!!info.mobileNumber && (
				<View style={styles.actions}>
					<TouchableOpacity
						style={[styles.actionButton, styles.messageButton]}
						onPress={() => onMessage(info.mobileNumber)}
						hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
						accessibilityRole="button"
						accessibilityLabel={`Message ${info.name}`}>
						<MaterialIcons name="chat-bubble-outline" size={17} color={PRIMARY} />
					</TouchableOpacity>
					<TouchableOpacity
						style={[styles.actionButton, styles.callButton]}
						onPress={() => onCall(info.mobileNumber)}
						hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
						accessibilityRole="button"
						accessibilityLabel={`Call ${info.name}`}>
						<MaterialIcons name="call" size={17} color="#047857" />
					</TouchableOpacity>
				</View>
			)}
		</TouchableOpacity>
	);

	const renderField = (
		label: string,
		value: string,
		onChange: (v: string) => void,
		error: string,
		opts: { placeholder?: string; keyboardType?: any; icon: keyof typeof MaterialIcons.glyphMap; autoFocus?: boolean }
	) => (
		<View style={styles.field}>
			<RNText style={styles.fieldLabel}>{label}</RNText>
			<View style={[styles.inputWrap, !!error && styles.inputWrapError]}>
				<MaterialIcons name={opts.icon} size={18} color={error ? "#DC2626" : "#9CA3AF"} />
				<TextInput
					style={styles.input}
					value={value}
					onChangeText={onChange}
					placeholder={opts.placeholder}
					placeholderTextColor="#9CA3AF"
					keyboardType={opts.keyboardType}
					autoFocus={opts.autoFocus}
					selectionColor={PRIMARY}
					cursorColor={PRIMARY}
				/>
			</View>
			{!!error && <RNText style={styles.errorText}>{error}</RNText>}
		</View>
	);

	const sheetStyles = { container: styles.sheet, draggableIcon: styles.sheetHandle };

	return (
		<SafeAreaLayout style={styles.screen} insets="top">
			<TopNavigation
				title={props => <RNText {...props} style={{ fontWeight: "500", fontSize: 18 }}>{k.title}</RNText>}
				accessoryLeft={renderBackAction}
				accessoryRight={renderAddAction} />

			<ScrollView style={styles.screen} contentContainerStyle={styles.content}>
				<View style={styles.summary}>
					<View style={[styles.summaryIcon, { backgroundColor: k.tint }]}>
						<MaterialIcons name={k.icon} size={22} color={k.color} />
					</View>
					<View style={{ flex: 1 }}>
						<RNText style={styles.summaryValue}>
							{people.length} {people.length === 1 ? k.singular : k.plural}
						</RNText>
						{!!service.name && <RNText style={styles.summaryLabel} numberOfLines={1}>{service.name}</RNText>}
					</View>
					{people.length > 0 && (
						<TouchableOpacity style={styles.summaryAdd} onPress={onAddPress} activeOpacity={0.85} accessibilityRole="button">
							<MaterialIcons name="person-add-alt-1" size={16} color="#FFFFFF" />
							<RNText style={styles.summaryAddText}>Add</RNText>
						</TouchableOpacity>
					)}
				</View>

				{kind === "owner" && people.length === 0 && (
					<View style={styles.warning}>
						<MaterialIcons name="error-outline" size={18} color="#B45309" />
						<RNText style={styles.warningText}>A transport service needs at least one owner before it can be saved.</RNText>
					</View>
				)}

				{people.map(renderCard)}

				{people.length === 0 && (
					<View style={styles.emptyState}>
						<View style={[styles.emptyIcon, { backgroundColor: k.tint }]}>
							<MaterialIcons name={k.icon} size={40} color={k.color} />
						</View>
						<RNText style={styles.emptyTitle}>No {k.plural} yet</RNText>
						<RNText style={styles.emptySubtitle}>{k.emptyHint}</RNText>
						<TouchableOpacity style={styles.primaryButton} onPress={onAddPress} activeOpacity={0.85} accessibilityRole="button">
							<MaterialIcons name="person-add-alt-1" size={18} color="#FFFFFF" />
							<RNText style={styles.primaryButtonText}>Add {capitalize(k.singular)}</RNText>
						</TouchableOpacity>
					</View>
				)}

				{people.length > 0 && (
					<RNText style={styles.footnote}>Tap a {k.singular} to rename or remove them.</RNText>
				)}
			</ScrollView>

			{/* Add sheet: phone book or manual entry */}
			<RBSheet ref={refAdd} draggable height={addMode === "manual" ? 420 : 300} customStyles={sheetStyles}>
				<View style={styles.sheetBody}>
					<View style={styles.sheetHeader}>
						{addMode === "manual" && (
							<TouchableOpacity onPress={() => setAddMode("choose")} style={styles.sheetBack} accessibilityLabel="Back">
								<MaterialIcons name="arrow-back" size={20} color="#374151" />
							</TouchableOpacity>
						)}
						<RNText style={styles.sheetTitle}>Add {capitalize(k.singular)}</RNText>
					</View>

					{addMode === "choose" ? (
						<>
							<TouchableOpacity style={styles.option} onPress={openContactPicker} activeOpacity={0.85}>
								<View style={[styles.optionIcon, { backgroundColor: "#EEF2FF" }]}>
									<MaterialIcons name="contacts" size={20} color={PRIMARY} />
								</View>
								<View style={{ flex: 1 }}>
									<RNText style={styles.optionTitle}>From phone book</RNText>
									<RNText style={styles.optionSubtitle}>Pick a saved contact</RNText>
								</View>
								<MaterialIcons name="chevron-right" size={22} color="#9CA3AF" />
							</TouchableOpacity>
							<TouchableOpacity style={styles.option} onPress={() => { resetForm(); setAddMode("manual"); }} activeOpacity={0.85}>
								<View style={[styles.optionIcon, { backgroundColor: "#ECFDF5" }]}>
									<MaterialIcons name="edit" size={20} color="#047857" />
								</View>
								<View style={{ flex: 1 }}>
									<RNText style={styles.optionTitle}>Enter manually</RNText>
									<RNText style={styles.optionSubtitle}>Type a name and mobile number</RNText>
								</View>
								<MaterialIcons name="chevron-right" size={22} color="#9CA3AF" />
							</TouchableOpacity>
							{!!pickerError && <RNText style={[styles.errorText, { marginTop: 4 }]}>{pickerError}</RNText>}
						</>
					) : (
						<>
							{renderField("Name", name, v => { setName(v); setNameError(""); }, nameError,
								{ placeholder: "Full name", icon: "person-outline", autoFocus: true })}
							{renderField("Mobile number", mobileNumber, v => { setMobileNumber(v); setMobileError(""); }, mobileError,
								{ placeholder: "+94 77 123 4567", keyboardType: "phone-pad", icon: "phone-iphone" })}
							<TouchableOpacity style={[styles.primaryButton, styles.fullButton]} onPress={onManualAdd} activeOpacity={0.85}>
								<MaterialIcons name="person-add-alt-1" size={18} color="#FFFFFF" />
								<RNText style={styles.primaryButtonText}>Add {capitalize(k.singular)}</RNText>
							</TouchableOpacity>
						</>
					)}
				</View>
			</RBSheet>

			{/* Edit / remove sheet */}
			<RBSheet ref={refEdit} draggable height={confirmDelete ? 300 : 400} customStyles={sheetStyles}
				onClose={() => setConfirmDelete(false)}>
				{selected && (
					<View style={styles.sheetBody}>
						{confirmDelete ? (
							<View style={{ alignItems: "center" }}>
								<View style={styles.dangerIcon}>
									<MaterialIcons name="warning-amber" size={28} color="#DC2626" />
								</View>
								<RNText style={styles.sheetTitle}>Remove {selected.name || k.singular}?</RNText>
								<RNText style={styles.confirmText}>
									{kind === "owner" && people.length === 1
										? "This is the only owner. You'll need to add another before saving."
										: `They will no longer be listed as a ${k.singular} of this transport service.`}
								</RNText>
								<View style={styles.buttonRow}>
									<TouchableOpacity style={[styles.secondaryButton, { flex: 1 }]} onPress={() => setConfirmDelete(false)}>
										<RNText style={styles.secondaryButtonText}>Cancel</RNText>
									</TouchableOpacity>
									<TouchableOpacity style={[styles.dangerButton, { flex: 1, marginLeft: 10 }]} onPress={onDelete}>
										<RNText style={styles.dangerButtonText}>Remove</RNText>
									</TouchableOpacity>
								</View>
							</View>
						) : (
							<>
								<View style={styles.editHeader}>
									<PersonAvatar name={selected.name} mobileNumber={selected.mobileNumber} size={48} />
									<View style={{ flex: 1, marginLeft: 12 }}>
										<RNText style={styles.sheetTitleLeft} numberOfLines={1}>{selected.name || `Unnamed ${k.singular}`}</RNText>
										<RNText style={styles.summaryLabel}>{selected.mobileNumber}</RNText>
									</View>
								</View>
								{renderField("Name", name, v => { setName(v); setNameError(""); }, nameError,
									{ placeholder: "Full name", icon: "person-outline" })}
								<TouchableOpacity style={[styles.primaryButton, styles.fullButton]} onPress={onSaveEdit} activeOpacity={0.85}>
									<MaterialIcons name="check" size={18} color="#FFFFFF" />
									<RNText style={styles.primaryButtonText}>Save</RNText>
								</TouchableOpacity>
								<TouchableOpacity style={styles.removeLink} onPress={() => setConfirmDelete(true)}>
									<MaterialIcons name="person-remove" size={18} color="#DC2626" />
									<RNText style={styles.removeLinkText}>Remove {k.singular}</RNText>
								</TouchableOpacity>
							</>
						)}
					</View>
				)}
			</RBSheet>
		</SafeAreaLayout>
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
	content: { padding: 14, paddingBottom: 32 },

	summary: {
		flexDirection: "row",
		alignItems: "center",
		backgroundColor: "#FFFFFF",
		borderRadius: 18,
		padding: 14,
		marginBottom: 4,
		...shadow,
	},
	summaryIcon: {
		width: 44, height: 44, borderRadius: 14,
		alignItems: "center", justifyContent: "center", marginRight: 12,
	},
	summaryValue: { fontSize: 17, fontWeight: "800", color: "#1E1B4B" },
	summaryLabel: { fontSize: 13, color: "#6B7280", marginTop: 1 },
	summaryAdd: {
		flexDirection: "row", alignItems: "center", backgroundColor: PRIMARY,
		paddingVertical: 8, paddingHorizontal: 12, borderRadius: 10, marginLeft: 8,
	},
	summaryAddText: { color: "#FFFFFF", fontWeight: "700", fontSize: 14, marginLeft: 4 },

	warning: {
		flexDirection: "row", alignItems: "center", backgroundColor: "#FFFBEB",
		borderColor: "#FDE68A", borderWidth: 1, borderRadius: 14, padding: 12, marginTop: 10,
	},
	warningText: { flex: 1, marginLeft: 8, fontSize: 13, color: "#92400E" },

	card: {
		flexDirection: "row", alignItems: "center", backgroundColor: "#FFFFFF",
		borderRadius: 18, padding: 14, marginTop: 10, ...shadow,
	},
	cardBody: { flex: 1, marginLeft: 12 },
	name: { fontSize: 16, fontWeight: "800", color: "#111827" },
	roleRow: { flexDirection: "row", alignItems: "center", marginTop: 3 },
	role: { marginLeft: 4, fontSize: 13, fontWeight: "700" },
	phone: { flexShrink: 1, fontSize: 13, color: "#6B7280", letterSpacing: 0.3 },
	actions: { flexDirection: "row", marginLeft: 8 },
	actionButton: {
		width: 38, height: 38, borderRadius: 19, borderWidth: 1,
		alignItems: "center", justifyContent: "center", marginLeft: 8,
	},
	messageButton: { backgroundColor: "#EEF2FF", borderColor: "#C7D2FE" },
	callButton: { backgroundColor: "#ECFDF5", borderColor: "#A7F3D0" },

	footnote: { textAlign: "center", color: "#9CA3AF", fontSize: 12, marginTop: 16 },

	emptyState: { alignItems: "center", paddingVertical: 50, paddingHorizontal: 30 },
	emptyIcon: {
		width: 80, height: 80, borderRadius: 40,
		alignItems: "center", justifyContent: "center", marginBottom: 16,
	},
	emptyTitle: { fontSize: 18, fontWeight: "800", color: "#1E1B4B" },
	emptySubtitle: { marginTop: 6, fontSize: 14, color: "#6B7280", textAlign: "center" },

	primaryButton: {
		flexDirection: "row", alignItems: "center", justifyContent: "center",
		backgroundColor: PRIMARY, paddingVertical: 12, paddingHorizontal: 18,
		borderRadius: 12, marginTop: 18,
	},
	fullButton: { alignSelf: "stretch", marginTop: 8 },
	primaryButtonText: { color: "#FFFFFF", fontSize: 15, fontWeight: "700", marginLeft: 6 },
	secondaryButton: {
		alignItems: "center", paddingVertical: 12, borderRadius: 12,
		borderWidth: 1, borderColor: "#E5E7EB", backgroundColor: "#FFFFFF",
	},
	secondaryButtonText: { color: "#374151", fontSize: 15, fontWeight: "700" },
	dangerButton: { alignItems: "center", paddingVertical: 12, borderRadius: 12, backgroundColor: "#DC2626" },
	dangerButtonText: { color: "#FFFFFF", fontSize: 15, fontWeight: "700" },
	buttonRow: { flexDirection: "row", alignSelf: "stretch", marginTop: 18 },

	sheet: { borderTopLeftRadius: 22, borderTopRightRadius: 22, backgroundColor: "#FFFFFF" },
	sheetHandle: { backgroundColor: "#D1D5DB", width: 40 },
	sheetBody: { paddingHorizontal: 18, paddingTop: 4, paddingBottom: 18 },
	sheetHeader: { flexDirection: "row", alignItems: "center", justifyContent: "center", marginBottom: 14, minHeight: 32 },
	sheetBack: { position: "absolute", left: 0, padding: 4 },
	sheetTitle: { fontSize: 18, fontWeight: "800", color: "#1E1B4B", textAlign: "center" },
	sheetTitleLeft: { fontSize: 17, fontWeight: "800", color: "#1E1B4B" },
	editHeader: { flexDirection: "row", alignItems: "center", marginBottom: 16 },

	option: {
		flexDirection: "row", alignItems: "center", borderWidth: 1, borderColor: "#E5E7EB",
		borderRadius: 14, padding: 12, marginBottom: 10,
	},
	optionIcon: { width: 36, height: 36, borderRadius: 10, alignItems: "center", justifyContent: "center", marginRight: 12 },
	optionTitle: { fontSize: 15, fontWeight: "700", color: "#111827" },
	optionSubtitle: { fontSize: 13, color: "#6B7280", marginTop: 1 },

	field: { marginBottom: 12 },
	fieldLabel: { fontSize: 12, fontWeight: "700", color: "#6B7280", textTransform: "uppercase", letterSpacing: 0.6, marginBottom: 6 },
	inputWrap: {
		flexDirection: "row", alignItems: "center", borderWidth: 1, borderColor: "#E5E7EB",
		backgroundColor: "#F9FAFB", borderRadius: 12, paddingHorizontal: 12,
	},
	inputWrapError: { borderColor: "#FCA5A5", backgroundColor: "#FEF2F2" },
	input: { flex: 1, paddingVertical: 12, paddingHorizontal: 8, fontSize: 15, color: "#111827" },
	errorText: { color: "#DC2626", fontSize: 12, marginTop: 4 },

	dangerIcon: {
		width: 56, height: 56, borderRadius: 28, backgroundColor: "#FEE2E2",
		alignItems: "center", justifyContent: "center", marginBottom: 12,
	},
	confirmText: { fontSize: 14, color: "#6B7280", textAlign: "center", marginTop: 6 },
	removeLink: { flexDirection: "row", alignItems: "center", justifyContent: "center", paddingVertical: 14 },
	removeLinkText: { color: "#DC2626", fontSize: 15, fontWeight: "700", marginLeft: 6 },
});

export default observer(TransportServicePeopleList);
