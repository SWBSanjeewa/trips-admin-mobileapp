import React from "react";
import { TouchableOpacity, StyleSheet, StyleProp, ViewStyle } from "react-native";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";

export interface BackButtonProps {
	onPress: () => void;
	style?: StyleProp<ViewStyle>;
	accessibilityLabel?: string;
}

// App-wide back button: soft indigo rounded square with a chevron.
// Use as TopNavigation's accessoryLeft: accessoryLeft={() => <BackButton onPress={navigation.goBack} />}
export const BackButton = ({ onPress, style, accessibilityLabel = "Go back" }: BackButtonProps): React.ReactElement => (
	<TouchableOpacity
		style={[styles.button, style]}
		onPress={onPress}
		activeOpacity={0.7}
		hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
		accessibilityRole="button"
		accessibilityLabel={accessibilityLabel}
	>
		<MaterialIcons name="arrow-back-ios-new" size={18} color="#4F46E5" />
	</TouchableOpacity>
);

const styles = StyleSheet.create({
	button: {
		width: 38,
		height: 38,
		borderRadius: 12,
		backgroundColor: "#EEF2FF",
		borderWidth: 1,
		borderColor: "#C7D2FE",
		alignItems: "center",
		justifyContent: "center",
		marginLeft: 4,
		marginRight: 8,
	},
});
