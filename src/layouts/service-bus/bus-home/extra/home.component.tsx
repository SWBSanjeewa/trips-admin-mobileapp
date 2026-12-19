import { BottomNavigation, BottomNavigationTab } from "@ui-kitten/components";
import React,{useEffect} from "react";
import { StyleSheet, View, ScrollView, Image, TouchableOpacity, Text } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";

import { HomeOutlineIcon, PersonOutlineIcon } from "../../../../components/icons";

import axios, { AxiosResponse, AxiosRequestConfig, RawAxiosRequestHeaders } from 'axios';
import { SafeAreaProvider } from "react-native-safe-area-context";

import AppStore from "../../../../store/AppStore";
import { observer} from "mobx-react";
import { useStore } from "mobx-store-provider";

const getGreeting = (): string => {
	const hour = new Date().getHours();
	if (hour < 12) return "Good morning";
	if (hour < 17) return "Good afternoon";
	return "Good evening";
};

type Service = {
	key: string;
	title: string;
	description: string;
	image: any;
	accent: string;
	tint: string;
	onPress: () => void;
};

const HomeComponent = ({ navigation }): React.ReactElement => {

	const appStore = useStore(AppStore);

	const BASE_URL = 'https://routes.lk:7007';
	const client = axios.create({
		baseURL: BASE_URL,
		timeout: 500000,
	});

	const [selectedIndex, setSelectedIndex] = React.useState(0);

	const onStaffServicePress = (): void => {
		appStore.bus.setRouteType("staff-service");
		navigation.navigate("BusList", {reload: true, routeType: "staff-service"});
	};

	const onSchoolServicePress = (): void => {
		appStore.bus.setRouteType("school-service");
		navigation.navigate("BusList", {reload: true, routeType: "school-service"});
	};

	const onRouteBusPress = (): void => {
		appStore.bus.setRouteType("route");
		navigation.navigate("RouteBusList", {reload: true});
	};

	const onTourBusPress = (): void => {
		appStore.bus.setRouteType("tour");
		navigation.navigate("TourList", {reload: true});
	};

	const onSelect = (index: number): void => {
		if(index == 1)
			navigation.navigate("UserProfile");
	};

	const loadProfile = async() => {
		const config: AxiosRequestConfig = {
			headers: {
			  'Accept': 'application/json',
			} as RawAxiosRequestHeaders,
		  };
		  try {
			const response: AxiosResponse = await client.get('/users/'+appStore.user.mobileNumber , config);

			if(response.data.success == "true"){
				appStore.user.setName(response.data[0].name);
				appStore.user.setMobileNumber(response.data[0].mobileNumber);
			}

			console.log(JSON.stringify(response.data));
		} catch(err) {
			console.log(err);
		}
	}

	useEffect(() => {
		const fetch = async ()=>{
			await loadProfile();
		}
		fetch();
	}, []);

	const services: Service[] = [
		{
			key: "staff",
			title: "Staff Service",
			description: "Daily employee transport",
			image: require("./../../../../assets/images/routeslk/staff-bus.png"),
			accent: "#4F46E5",
			tint: "#EEF2FF",
			onPress: onStaffServicePress,
		},
		{
			key: "school",
			title: "School Service",
			description: "Safe rides for students",
			image: require("./../../../../assets/images/routeslk/school-bus.png"),
			accent: "#D97706",
			tint: "#FEF3C7",
			onPress: onSchoolServicePress,
		},
		{
			key: "tour",
			title: "Round Tours",
			description: "Multi-day trips & schedules",
			image: require("./../../../../assets/images/routeslk/van.png"),
			accent: "#059669",
			tint: "#D1FAE5",
			onPress: onTourBusPress,
		},
		{
			key: "route",
			title: "Route Bus",
			description: "Public routes & timetables",
			image: require("./../../../../assets/images/routeslk/highway-bus.png"),
			accent: "#DB2777",
			tint: "#FCE7F3",
			onPress: onRouteBusPress,
		},
	];

	const tips = [
		{ icon: "add-road", text: "Add your vehicles and assign drivers to get started." },
		{ icon: "event-available", text: "Create schedules so passengers always know when you leave." },
		{ icon: "my-location", text: "Go live during a journey to share real-time location." },
	];

	const firstName = (appStore.user.name || "").trim().split(" ")[0];

	return (
		<SafeAreaProvider>
			<ScrollView style={styles.screen} contentContainerStyle={styles.screenContent} showsVerticalScrollIndicator={false}>

				{/* Hero */}
				<LinearGradient
					colors={["#4F46E5", "#7C3AED"]}
					start={{ x: 0, y: 0 }}
					end={{ x: 1, y: 1 }}
					style={styles.hero}
				>
					<View style={styles.heroTopRow}>
						<View style={styles.brandRow}>
							<View style={styles.brandMark}>
								<MaterialIcons name="alt-route" size={18} color="#4F46E5" />
							</View>
							<Text style={styles.brandText}>Routes Admin</Text>
						</View>
						<View style={styles.heroActions}>
							<TouchableOpacity
								style={styles.heroButton}
								onPress={() => navigation.navigate("Notifications")}
								accessibilityRole="button"
								accessibilityLabel="Open notifications"
							>
								<MaterialIcons name="notifications" size={20} color="#FFFFFF" />
							</TouchableOpacity>
							<TouchableOpacity
								style={styles.heroButton}
								onPress={() => navigation.navigate("UserProfile")}
								accessibilityRole="button"
								accessibilityLabel="Open profile"
							>
								<MaterialIcons name="person" size={20} color="#FFFFFF" />
							</TouchableOpacity>
						</View>
					</View>

					<Text style={styles.greeting}>
						{getGreeting()}{firstName ? `, ${firstName}` : ""} 👋
					</Text>
					<Text style={styles.heroHeadline}>Manage every journey{"\n"}from one place.</Text>
					<Text style={styles.heroSubtext}>
						Keep your fleet, routes and tours organised, and your passengers informed.
					</Text>

					{/* Decorative circles */}
					<View style={[styles.heroCircle, { width: 180, height: 180, right: -60, top: -50 }]} />
					<View style={[styles.heroCircle, { width: 110, height: 110, right: 30, bottom: -50 }]} />
				</LinearGradient>

				{/* Services */}
				<View style={styles.sectionHeader}>
					<Text style={styles.sectionTitle}>Services</Text>
					<Text style={styles.sectionSubtitle}>Choose what you want to manage</Text>
				</View>

				<View style={styles.grid}>
					{services.map(service => (
						<TouchableOpacity
							key={service.key}
							style={styles.serviceCard}
							onPress={service.onPress}
							activeOpacity={0.85}
							accessibilityRole="button"
							accessibilityLabel={service.title}
						>
							<View style={[styles.serviceImageWrap, { backgroundColor: service.tint }]}>
								<Image source={service.image} style={styles.serviceImage} resizeMode="contain" />
							</View>
							<Text style={styles.serviceTitle}>{service.title}</Text>
							<Text style={styles.serviceDescription}>{service.description}</Text>
							<View style={styles.serviceFooter}>
								<Text style={[styles.serviceLink, { color: service.accent }]}>Open</Text>
								<MaterialIcons name="arrow-forward" size={16} color={service.accent} />
							</View>
						</TouchableOpacity>
					))}
				</View>

				{/* Getting started */}
				<View style={styles.tipsCard}>
					<View style={styles.tipsHeader}>
						<MaterialIcons name="lightbulb" size={20} color="#F59E0B" />
						<Text style={styles.tipsTitle}>Getting started</Text>
					</View>
					{tips.map((tip, i) => (
						<View key={tip.icon} style={[styles.tipRow, i === tips.length - 1 && { marginBottom: 0 }]}>
							<View style={styles.tipIcon}>
								<MaterialIcons name={tip.icon as any} size={16} color="#4F46E5" />
							</View>
							<Text style={styles.tipText}>{tip.text}</Text>
						</View>
					))}
				</View>

				<Text style={styles.footerNote}>Routes Admin · Travel smarter across Sri Lanka</Text>
			</ScrollView>

			<View style={styles.bottomBar}>
				<BottomNavigation
					appearance="noIndicator"
					selectedIndex={selectedIndex}
					onSelect={onSelect}
					style={{ backgroundColor: "#FFFFFF" }}>
					<BottomNavigationTab title='Home'
						icon={HomeOutlineIcon}/>
					<BottomNavigationTab title='Profile'
						icon={PersonOutlineIcon}/>
				</BottomNavigation>
			</View>
		</SafeAreaProvider>
	);
};

const styles = StyleSheet.create({
	screen: {
		flex: 1,
		backgroundColor: "#F5F7FF",
	},
	screenContent: {
		paddingBottom: 24,
	},

	// Hero
	hero: {
		marginHorizontal: 14,
		marginTop: 10,
		borderRadius: 26,
		padding: 20,
		paddingBottom: 26,
		overflow: "hidden",
	},
	heroTopRow: {
		flexDirection: "row",
		justifyContent: "space-between",
		alignItems: "center",
		marginBottom: 22,
		zIndex: 1,
	},
	brandRow: {
		flexDirection: "row",
		alignItems: "center",
	},
	brandMark: {
		width: 32,
		height: 32,
		borderRadius: 10,
		backgroundColor: "#FFFFFF",
		alignItems: "center",
		justifyContent: "center",
		marginRight: 8,
	},
	brandText: {
		color: "#FFFFFF",
		fontSize: 16,
		fontWeight: "800",
		letterSpacing: 0.3,
	},
	heroActions: {
		flexDirection: "row",
		gap: 10,
	},
	heroButton: {
		width: 38,
		height: 38,
		borderRadius: 12,
		backgroundColor: "rgba(255,255,255,0.2)",
		borderWidth: 1,
		borderColor: "rgba(255,255,255,0.35)",
		alignItems: "center",
		justifyContent: "center",
	},
	greeting: {
		color: "#E0E7FF",
		fontSize: 15,
		fontWeight: "600",
		zIndex: 1,
	},
	heroHeadline: {
		color: "#FFFFFF",
		fontSize: 26,
		lineHeight: 32,
		fontWeight: "800",
		marginTop: 6,
		zIndex: 1,
	},
	heroSubtext: {
		color: "#E0E7FF",
		fontSize: 14,
		lineHeight: 20,
		marginTop: 10,
		maxWidth: "90%",
		zIndex: 1,
	},
	heroCircle: {
		position: "absolute",
		borderRadius: 999,
		backgroundColor: "rgba(255,255,255,0.08)",
	},

	// Sections
	sectionHeader: {
		paddingHorizontal: 18,
		marginTop: 24,
		marginBottom: 12,
	},
	sectionTitle: {
		fontSize: 20,
		fontWeight: "800",
		color: "#1E1B4B",
	},
	sectionSubtitle: {
		fontSize: 13,
		color: "#6B7280",
		marginTop: 2,
	},

	// Service grid
	grid: {
		flexDirection: "row",
		flexWrap: "wrap",
		justifyContent: "space-between",
		paddingHorizontal: 14,
	},
	serviceCard: {
		width: "48%",
		backgroundColor: "#FFFFFF",
		borderRadius: 20,
		padding: 14,
		marginBottom: 14,
		shadowColor: "#312E81",
		shadowOffset: { width: 0, height: 6 },
		shadowOpacity: 0.08,
		shadowRadius: 12,
		elevation: 4,
	},
	serviceImageWrap: {
		height: 84,
		borderRadius: 14,
		alignItems: "center",
		justifyContent: "center",
		marginBottom: 12,
	},
	serviceImage: {
		width: "75%",
		height: 60,
	},
	serviceTitle: {
		fontSize: 16,
		fontWeight: "800",
		color: "#1F2937",
	},
	serviceDescription: {
		fontSize: 12,
		lineHeight: 16,
		color: "#6B7280",
		marginTop: 3,
		minHeight: 32,
	},
	serviceFooter: {
		flexDirection: "row",
		alignItems: "center",
		marginTop: 8,
	},
	serviceLink: {
		fontSize: 13,
		fontWeight: "700",
		marginRight: 4,
	},

	// Tips
	tipsCard: {
		backgroundColor: "#FFFFFF",
		marginHorizontal: 14,
		marginTop: 10,
		borderRadius: 20,
		padding: 16,
		borderWidth: 1,
		borderColor: "#EEF2FF",
	},
	tipsHeader: {
		flexDirection: "row",
		alignItems: "center",
		marginBottom: 14,
	},
	tipsTitle: {
		marginLeft: 8,
		fontSize: 17,
		fontWeight: "800",
		color: "#1E1B4B",
	},
	tipRow: {
		flexDirection: "row",
		alignItems: "flex-start",
		marginBottom: 12,
	},
	tipIcon: {
		width: 30,
		height: 30,
		borderRadius: 10,
		backgroundColor: "#EEF2FF",
		alignItems: "center",
		justifyContent: "center",
		marginRight: 12,
	},
	tipText: {
		flex: 1,
		fontSize: 14,
		lineHeight: 20,
		color: "#374151",
		marginTop: 4,
	},
	footerNote: {
		textAlign: "center",
		color: "#9CA3AF",
		fontSize: 12,
		marginTop: 22,
	},

	bottomBar: {
		borderTopWidth: 1,
		borderTopColor: "#EEF2FF",
		backgroundColor: "#FFFFFF",
	},
});

export default observer(HomeComponent);
