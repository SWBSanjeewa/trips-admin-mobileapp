import React,{useRef,useState,useCallback,useEffect} from "react";
import { StyleSheet, View , Alert,Text as RNText, TouchableOpacity, ScrollView, TextInput} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Image } from "expo-image";


import { SafeAreaProvider } from "react-native-safe-area-context";

import AppStore from "../../../../store/AppStore";
import { BalanceCard } from "./balance-card.component";

//import {launchImageLibrary, launchCamera} from 'react-native-image-picker';

import RNFS, { readDirAssets } from 'react-native-fs';

import axios, { AxiosResponse, AxiosRequestConfig, RawAxiosRequestHeaders } from 'axios';





import { observer} from "mobx-react";
import { useRoute } from "@react-navigation/native";
import { useStore } from "mobx-store-provider";
import RBSheet from 'react-native-raw-bottom-sheet';
import {
	MaterialIcons as MDIcon,
	FontAwesome as FAIcon,
} from '@expo/vector-icons';
import Spinner from 'react-native-loading-spinner-overlay';

import * as Keychain from 'react-native-keychain';

import { CacheManager } from '@georstat/react-native-image-cache';
import { BASE_URL } from '../../../../config';
import { loadHomeTown, saveHomeTown } from '../../../../app/home-town';



const UserProfileComponent = ({ navigation }): React.ReactElement => {

	const appStore = useStore(AppStore);
	const route: any = useRoute();

	const client = axios.create({
		baseURL: BASE_URL,
		timeout: 500000,
	});

	const refRBSheetNameEdit = useRef();

	const refPhotoUploadMethod = useRef();

	


	const refStandard = useRef();

	const [imageUrl, setImageUrl] = useState<string>(BASE_URL+'/profile-photo.png');

	//const [selectedMode, setMode] = useState<ResizeMode>('contain');
    const [onlyScaleDown, setOnlyScaleDown] = useState(false);
    const [resizedImage, setResizedImage] = useState<null | Response>();

	const [pickedImage, setPickedImage] = React.useState<any>(null);

	const [spinner, setSpinner] = React.useState<any>(false);
	
	const [imageUpdated, setImageUpdated] = React.useState<any>(false);

	const [deleted, setDeleted] = React.useState<any>(false);

	

	const [loading, setLoading] = useState(true);

	const [showCachedImage, setShowCachedImage] = useState(true);

	//const [imageUpdated, setShowCachedImage] = useState(true);
	

	const [name, setName] = useState("");

	const [mobileNumber, setMobileNumber] = useState("");

	const [imageData, setImageData] = useState("");

	const [imageUpdatedTime, setImageUpdatedTime] = useState(new Date());
	


	const onLogoutPress = async() => {
		appStore.searchContext.reset();
		await Keychain.resetGenericPassword();
		navigation && navigation.navigate("SignIn");	
	};

	const onClearCache = async() => {
		console.log("Clear cache");
		await CacheManager.clearCache();

		// Clear images stored on the device's disk
		await Image.clearDiskCache();

		// Clear images stored in active RAM
		await Image.clearMemoryCache();

	};

	/*
	const pickPhotoFromLibrary = async () => {
		console.log("### mobileNumber:"+appStore.user.mobileNumber);
		launchImageLibrary({ mediaType: "photo" }, onPickImage);
	}

	const takePhoto = useCallback(() => {
		launchCamera({ mediaType: "photo", cameraType: "front" }, onPickImage);
		
	}, []);

	*/
	

	

	const onProfilePhotoDeletePress  = async () => {
		const config: AxiosRequestConfig = {
			headers: {
			  'Accept': 'application/json',
			  'token': appStore.user.accessToken
			} as RawAxiosRequestHeaders,
		};
		
		  
		try {
			console.log("Deleting /users/profilePhoto/"+mobileNumber );
			const response: AxiosResponse = await client.delete('/users/'+mobileNumber+'/profilePhoto' , config);
			console.log(response.data);
			
			if(response.data!=null && response.data.success == "true"){
				setImageUpdatedTime(new Date());
			    setDeleted(true);	
				//setPofileImageChanged(true);  
			}
		} catch(err) {
			console.log(err);
		}
		//setImageUpdatedTime(new Date());
		refStandard.current.close();
	};

	const onEditNameButtomPress = async () => {
		const config: AxiosRequestConfig = {
			headers: {
			  'Accept': 'application/json',
			  'token': appStore.user.accessToken
			} as RawAxiosRequestHeaders,
		};
		
		console.log("Name:::"+name);
		  
		try {
		
		const response: AxiosResponse = await client.put('/users/'+appStore.user.mobileNumber+'/name/'+name , {}, config);
		console.log(response.data);
		
		if(response.data!=null && response.data.success == "true"){
			appStore.user.setName(name);
		}
		
		
		} catch(err) {
			console.log(err);
		}
			
		refRBSheetNameEdit.current.close();
		
	};

	

	
	useEffect(() => {
		setName(appStore.user.name);
		setMobileNumber(appStore.user.mobileNumber);
	}, []);

	const [savingHomeTown, setSavingHomeTown] = useState(false);

	// The sign-in doesn't return the home town, so read it when the page opens.
	useEffect(() => {
		loadHomeTown(appStore);
	}, []);

	// The map picker comes back here with the chosen place; save it straight away.
	const pickedHomeTown = route?.params?.homeTown;
	useEffect(() => {
		if (!pickedHomeTown?.at) return;
		const town = { place: pickedHomeTown.place, latitude: pickedHomeTown.latitude, longitude: pickedHomeTown.longitude };
		navigation.setParams({ homeTown: undefined });
		const save = async () => {
			setSavingHomeTown(true);
			try {
				await saveHomeTown(appStore, town);
			} catch (err: any) {
				Alert.alert("Couldn't save home town", err.message);
			} finally {
				setSavingHomeTown(false);
			}
		};
		save();
	}, [pickedHomeTown?.at]);

	const onHomeTownRemovePress = () => {
		const town = appStore.user.homeTown;
		if (!town) return;
		Alert.alert("Remove home town", `Remove ${town.place} as your home town?`, [
			{ text: "Cancel", style: "cancel" },
			{
				text: "Remove", style: "destructive", onPress: async () => {
					setSavingHomeTown(true);
					try {
						await saveHomeTown(appStore, null);
					} catch (err: any) {
						Alert.alert("Couldn't remove home town", err.message);
					} finally {
						setSavingHomeTown(false);
					}
				},
			},
		]);
	};

	const onHomeTownPress = () => {
		const town = appStore.user.homeTown;
		navigation.navigate("LocationAdd", {
			id: "home-town",
			returnroute: "UserProfile",
			...(town ? { latitude: town.latitude, longitude: town.longitude, placeName: town.place } : {}),
		});
	};


	
	/*
	const onUploadPress = useCallback(() => {
		refPhotoUploadMethod.current.open();
	}, [pickPhotoFromLibrary, takePhoto]);

	const onUploadPress1 = useCallback(() => {
		refStandard.current.close();
		Alert.alert(
			"Upload Photo",
			"From where would you like to take your photo?",
			[
			{ text: "Camera", onPress: () => takePhoto() },
			{ text: "Library", onPress: () => pickPhotoFromLibrary() },
			]
		);
	}, [pickPhotoFromLibrary, takePhoto]);
	*/

	const onPickImage = async (response) => {
	
		setPickedImage(response.assets["0"]);
		console.log(response.assets["0"].uri+" width:"+response.assets["0"].width);
		
		const result = await resize(response.assets["0"].uri);
		console.log(result.uri+":"+result.width);

		await uploadFileOnPressHandler(result);

	};

	const uploadFileOnPressHandler= async (result) => {
		
		await RNFS.readFile(result.uri, 'base64').then(data => {
		  photoUpload(result.name,data);  
		  setImageData(data);
		  setImageUrl(null);
		});
	};


	

	const photoUpload = async(name,data) => {
		console.log("Uploading photo ...");
		setSpinner(true);
		//console.log(JSON.stringify(toJS(newBusStore)));
		const config: AxiosRequestConfig = {
			headers: {
			  'Accept': 'application/json',
			  'token': appStore.user.accessToken
			} as RawAxiosRequestHeaders,
		  };
		  try {
			
			const response: AxiosResponse = await client.post(`/photos/upload/users`, {id: appStore.user.mobileNumber,name: "profile-photo.jpg", image: data} , config);
			console.log(response.status);
			console.log(">>"+response.data.id);
			console.log(BASE_URL+"/users/"+appStore.user.mobileNumber+"/profile-photo.jpg?date="+imageUpdatedTime.toISOString());
			//setImageUrl(BASE_URL+"/users/"+appStore.user.mobileNumber+"/profile-photo.jpg");
			//await CacheManager.removeCacheEntry(BASE_URL+"/users/"+appStore.user.mobileNumber+"/profile-photo.jpg");
		  } catch(err) {
			console.log(err);
			setSpinner(false);
		  } 
		  setSpinner(false); 
		  setShowCachedImage(true);
		 // await CacheManager.removeCacheEntry(BASE_URL+"/users/"+appStore.user.mobileNumber+"/profile-photo.jpg");
		  setDeleted(false);
		  setImageUpdatedTime(new Date());
		 // setPofileImageChanged(true);  	  
	};

	const [avatarError, setAvatarError] = useState(false);

	const avatarUrl = BASE_URL + "/users/" + appStore.user.mobileNumber + "/profile-photo.jpg?time=" + imageUpdatedTime.toISOString();

	const initials = (name || appStore.user.name || "?")
		.trim()
		.split(/\s+/)
		.slice(0, 2)
		.map(part => part[0]?.toUpperCase() ?? "")
		.join("") || "?";

	const confirmLogout = () => {
		Alert.alert("Log out", "Are you sure you want to log out?", [
			{ text: "Cancel", style: "cancel" },
			{ text: "Log out", style: "destructive", onPress: () => onLogoutPress() },
		]);
	};

	const clearCache = async () => {
		await onClearCache();
		Alert.alert("Cache cleared", "Cached images and data have been removed.");
	};

	const renderRow = (
		icon: string,
		label: string,
		value: string | null,
		onPress?: () => void,
		options: { color?: string; tint?: string; locked?: boolean; last?: boolean; onRemove?: () => void; removeLabel?: string } = {}
	) => {
		const color = options.color ?? "#4F46E5";
		const tint = options.tint ?? "#EEF2FF";
		const Wrapper: any = onPress ? TouchableOpacity : View;
		return (
			<Wrapper
				style={[styles.row, options.last && styles.rowLast]}
				{...(onPress ? { onPress, activeOpacity: 0.7, accessibilityRole: "button" } : {})}
			>
				<View style={[styles.rowIcon, { backgroundColor: tint }]}>
					<MDIcon name={icon as any} size={18} color={color} />
				</View>
				<View style={styles.rowTextWrap}>
					<RNText style={value !== null ? styles.rowLabelSmall : styles.rowLabel}>{label}</RNText>
					{value !== null && <RNText style={styles.rowValue} numberOfLines={1}>{value || "Not set"}</RNText>}
				</View>
				{options.onRemove && (
					<TouchableOpacity
						style={styles.rowRemove}
						onPress={options.onRemove}
						hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
						accessibilityRole="button"
						accessibilityLabel={options.removeLabel || "Remove"}
					>
						<MDIcon name="close" size={16} color="#DC2626" />
					</TouchableOpacity>
				)}
				{options.locked ? (
					<MDIcon name="lock-outline" size={16} color="#9CA3AF" />
				) : onPress ? (
					<MDIcon name="chevron-right" size={22} color="#9CA3AF" />
				) : null}
			</Wrapper>
		);
	};

	return (
		<SafeAreaProvider>
			<ScrollView style={styles.screen} contentContainerStyle={styles.screenContent} showsVerticalScrollIndicator={false}>

				{/* Profile header */}
				<LinearGradient
					colors={["#4F46E5", "#7C3AED"]}
					start={{ x: 0, y: 0 }}
					end={{ x: 1, y: 1 }}
					style={styles.header}
				>
					<View style={[styles.headerCircle, { width: 180, height: 180, right: -60, top: -60 }]} />
					<View style={[styles.headerCircle, { width: 120, height: 120, left: -40, bottom: -60 }]} />

					<TouchableOpacity
						style={styles.avatarOuter}
						onPress={() => refStandard.current?.open()}
						activeOpacity={0.85}
						accessibilityRole="button"
						accessibilityLabel="Change profile photo"
					>
						{deleted || avatarError ? (
							<View style={[styles.avatar, styles.avatarFallback]}>
								<RNText style={styles.avatarInitials}>{initials}</RNText>
							</View>
						) : (
							<Image
								source={avatarUrl}
								style={styles.avatar}
								contentFit="cover"
								transition={200}
								onError={() => setAvatarError(true)}
								onLoad={() => setAvatarError(false)}
							/>
						)}
						<View style={styles.avatarEditBadge}>
							<MDIcon name="photo-camera" size={14} color="#FFFFFF" />
						</View>
					</TouchableOpacity>

					<RNText style={styles.headerName}>{name || "Your name"}</RNText>
					<RNText style={styles.headerPhone}>{mobileNumber}</RNText>
					{!!appStore.user.role && (
						<View style={styles.roleChip}>
							<MDIcon name="verified-user" size={13} color="#FFFFFF" />
							<RNText style={styles.roleChipText}>{appStore.user.role}</RNText>
						</View>
					)}
				</LinearGradient>

				<BalanceCard onPress={() => navigation.navigate("Account")} />

				{/* Personal info */}
				<RNText style={styles.sectionTitle}>Personal information</RNText>
				<View style={styles.card}>
					{renderRow("person-outline", "Full name", name, () => refRBSheetNameEdit.current?.open())}
					{renderRow("phone-iphone", "Mobile number", mobileNumber, undefined, { locked: true })}
					{renderRow("home", "Home town", savingHomeTown ? "Saving…" : (appStore.user.homeTown?.place || ""), onHomeTownPress, {
						last: true,
						onRemove: appStore.user.homeTown && !savingHomeTown ? onHomeTownRemovePress : undefined,
						removeLabel: "Remove home town",
					})}
				</View>

				{/* Management */}
				<RNText style={styles.sectionTitle}>Manage</RNText>
				<View style={styles.card}>
					{appStore.user.isAdmin && renderRow("insights", "Dashboard", null, () => navigation.navigate("AdminDashboard"), { color: "#4F46E5", tint: "#EEF2FF" })}
					{renderRow("business", "Transport Services", null, () => navigation.navigate("TransportServiceList"), { color: "#059669", tint: "#D1FAE5" })}
					{renderRow("directions-bus", "Vehicles", null, () => navigation.navigate("AllVehicles"), { color: "#0369A1", tint: "#E0F2FE" })}
					{renderRow("event-seat", "Vehicle Seat Layouts", null, () => navigation.navigate("VehicleSeatLayoutsList"), { color: "#D97706", tint: "#FEF3C7", last: !appStore.user.isAdmin })}
					{appStore.user.isAdmin && renderRow("account-balance", "Bank Transfers", null, () => navigation.navigate("BankTransfers"), { color: "#047857", tint: "#D1FAE5", last: true })}
				</View>

				{/* App */}
				<RNText style={styles.sectionTitle}>App</RNText>
				<View style={styles.card}>
					{renderRow("cleaning-services", "Clear cache", null, clearCache, { color: "#DB2777", tint: "#FCE7F3", last: true })}
				</View>

				<TouchableOpacity style={styles.logoutButton} onPress={confirmLogout} activeOpacity={0.8} accessibilityRole="button">
					<MDIcon name="logout" size={18} color="#DC2626" />
					<RNText style={styles.logoutText}>Log out</RNText>
				</TouchableOpacity>

				<RNText style={styles.footerNote}>Routes Admin</RNText>
			</ScrollView>

			<Spinner
				visible={spinner}
				textContent={'Uploading...'}
				textStyle={styles.spinnerTextStyle}
			/>

			{/* Photo options */}
			<RBSheet
				ref={refStandard}
				draggable
				dragOnContent
				height={290}
				customStyles={{ container: styles.sheet }}
			>
				<View style={styles.sheetContent}>
					<RNText style={styles.sheetTitle}>Profile photo</RNText>
					<TouchableOpacity key="photo-camera" style={styles.sheetRow}>
						<View style={[styles.rowIcon, { backgroundColor: "#EEF2FF" }]}>
							<MDIcon name="photo-camera" size={18} color="#4F46E5" />
						</View>
						<RNText style={styles.sheetRowText}>Take photo</RNText>
					</TouchableOpacity>
					<TouchableOpacity key="upload" style={styles.sheetRow}>
						<View style={[styles.rowIcon, { backgroundColor: "#EEF2FF" }]}>
							<MDIcon name="file-upload" size={18} color="#4F46E5" />
						</View>
						<RNText style={styles.sheetRowText}>Upload photo</RNText>
					</TouchableOpacity>
					<TouchableOpacity key="delete" style={styles.sheetRow} onPress={() => onProfilePhotoDeletePress()}>
						<View style={[styles.rowIcon, { backgroundColor: "#FEE2E2" }]}>
							<MDIcon name="delete-outline" size={18} color="#DC2626" />
						</View>
						<RNText style={[styles.sheetRowText, { color: "#DC2626" }]}>Remove photo</RNText>
					</TouchableOpacity>
				</View>
			</RBSheet>

			{/* Name edit */}
			<RBSheet
				draggable
				dragOnContent
				key="nameEdit"
				ref={refRBSheetNameEdit}
				height={250}
				customStyles={{ container: styles.sheet }}
			>
				<View style={styles.sheetContent}>
					<RNText style={styles.sheetTitle}>Edit name</RNText>
					<TextInput
						style={styles.nameInput}
						placeholder="Your full name"
						placeholderTextColor="#9CA3AF"
						value={name}
						selectionColor="#4F46E5"
						cursorColor="#4F46E5"
						onChangeText={(text) => setName(text)}
						autoCapitalize="words"
						returnKeyType="done"
						onSubmitEditing={onEditNameButtomPress}
					/>
					<TouchableOpacity style={styles.primaryButton} onPress={onEditNameButtomPress} activeOpacity={0.85}>
						<RNText style={styles.primaryButtonText}>Save</RNText>
					</TouchableOpacity>
				</View>
			</RBSheet>
		</SafeAreaProvider>
	);
};

const styles = StyleSheet.create({
	screen: {
		flex: 1,
		backgroundColor: "#F5F7FF",
	},
	screenContent: {
		paddingBottom: 30,
	},

	// Header
	header: {
		marginHorizontal: 14,
		marginTop: 8,
		borderRadius: 26,
		paddingVertical: 26,
		alignItems: "center",
		overflow: "hidden",
	},
	headerCircle: {
		position: "absolute",
		borderRadius: 999,
		backgroundColor: "rgba(255,255,255,0.08)",
	},
	avatarOuter: {
		width: 104,
		height: 104,
		borderRadius: 52,
		padding: 4,
		backgroundColor: "rgba(255,255,255,0.3)",
		marginBottom: 14,
	},
	avatar: {
		width: 96,
		height: 96,
		borderRadius: 48,
		backgroundColor: "#E0E7FF",
	},
	avatarFallback: {
		alignItems: "center",
		justifyContent: "center",
		backgroundColor: "#FFFFFF",
	},
	avatarInitials: {
		fontSize: 34,
		fontWeight: "800",
		color: "#4F46E5",
	},
	avatarEditBadge: {
		position: "absolute",
		right: 2,
		bottom: 2,
		width: 30,
		height: 30,
		borderRadius: 15,
		backgroundColor: "#F59E0B",
		borderWidth: 3,
		borderColor: "#FFFFFF",
		alignItems: "center",
		justifyContent: "center",
	},
	headerName: {
		color: "#FFFFFF",
		fontSize: 22,
		fontWeight: "800",
	},
	headerPhone: {
		color: "#E0E7FF",
		fontSize: 14,
		marginTop: 4,
		letterSpacing: 0.5,
	},
	roleChip: {
		flexDirection: "row",
		alignItems: "center",
		marginTop: 12,
		paddingVertical: 5,
		paddingHorizontal: 12,
		borderRadius: 14,
		backgroundColor: "rgba(255,255,255,0.2)",
	},
	roleChipText: {
		color: "#FFFFFF",
		fontSize: 12,
		fontWeight: "700",
		marginLeft: 5,
		textTransform: "capitalize",
	},

	// Sections and rows
	sectionTitle: {
		fontSize: 13,
		fontWeight: "700",
		color: "#6B7280",
		textTransform: "uppercase",
		letterSpacing: 0.8,
		marginTop: 24,
		marginBottom: 8,
		marginHorizontal: 22,
	},
	card: {
		backgroundColor: "#FFFFFF",
		marginHorizontal: 14,
		borderRadius: 18,
		paddingHorizontal: 14,
		shadowColor: "#312E81",
		shadowOffset: { width: 0, height: 4 },
		shadowOpacity: 0.06,
		shadowRadius: 10,
		elevation: 2,
	},
	row: {
		flexDirection: "row",
		alignItems: "center",
		paddingVertical: 14,
		borderBottomWidth: 1,
		borderBottomColor: "#F3F4F6",
	},
	rowLast: {
		borderBottomWidth: 0,
	},
	rowIcon: {
		width: 36,
		height: 36,
		borderRadius: 11,
		alignItems: "center",
		justifyContent: "center",
		marginRight: 12,
	},
	rowTextWrap: {
		flex: 1,
	},
	rowLabel: {
		fontSize: 15,
		fontWeight: "600",
		color: "#1F2937",
	},
	rowLabelSmall: {
		fontSize: 12,
		color: "#6B7280",
	},
	rowRemove: {
		width: 28,
		height: 28,
		borderRadius: 14,
		backgroundColor: "#FEF2F2",
		alignItems: "center",
		justifyContent: "center",
		marginRight: 6,
	},
	rowValue: {
		fontSize: 15,
		fontWeight: "600",
		color: "#1F2937",
		marginTop: 2,
	},

	// Logout
	logoutButton: {
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "center",
		marginHorizontal: 14,
		marginTop: 28,
		paddingVertical: 14,
		borderRadius: 16,
		backgroundColor: "#FEF2F2",
		borderWidth: 1,
		borderColor: "#FECACA",
	},
	logoutText: {
		marginLeft: 8,
		color: "#DC2626",
		fontSize: 16,
		fontWeight: "700",
	},
	footerNote: {
		textAlign: "center",
		color: "#9CA3AF",
		fontSize: 12,
		marginTop: 18,
	},
	spinnerTextStyle: {
		color: "#FFFFFF",
	},

	// Bottom sheets
	sheet: {
		borderTopLeftRadius: 24,
		borderTopRightRadius: 24,
	},
	sheetContent: {
		paddingHorizontal: 20,
		paddingTop: 6,
	},
	sheetTitle: {
		fontSize: 18,
		fontWeight: "800",
		color: "#1E1B4B",
		marginBottom: 12,
	},
	sheetRow: {
		flexDirection: "row",
		alignItems: "center",
		paddingVertical: 10,
	},
	sheetRowText: {
		fontSize: 16,
		fontWeight: "600",
		color: "#1F2937",
	},
	nameInput: {
		borderWidth: 1,
		borderColor: "#C7D2FE",
		backgroundColor: "#F5F7FF",
		borderRadius: 14,
		paddingHorizontal: 14,
		paddingVertical: 12,
		fontSize: 16,
		color: "#1F2937",
	},
	primaryButton: {
		marginTop: 16,
		backgroundColor: "#4F46E5",
		borderRadius: 14,
		paddingVertical: 14,
		alignItems: "center",
	},
	primaryButtonText: {
		color: "#FFFFFF",
		fontSize: 16,
		fontWeight: "700",
	},
});

export default observer(UserProfileComponent);
