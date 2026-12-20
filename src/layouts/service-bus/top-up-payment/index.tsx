import React, { useRef, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useNavigation, useRoute } from "@react-navigation/native";
import { WebView } from "react-native-webview";

import { isPaymentCancelled, isPaymentDone } from "../../../services/account";

/** PayHere's own payment page: the card is entered there and never reaches this app or our server. */
const TopUpPayment = (): React.ReactElement => {
	const navigation = useNavigation<any>();
	const { id, checkoutUrl } = useRoute<any>().params;
	const [failed, setFailed] = useState(false);
	const closed = useRef(false);

	// True when the page is one of ours that ends the payment. Android may report it only after loading it, so this runs twice.
	const closeIfFinished = (url: string): boolean => {
		const done = isPaymentDone(url);
		if (!done && !isPaymentCancelled(url)) return false;
		if (!closed.current) {
			closed.current = true;
			// The Account page asks the server whether it was really paid.
			navigation.popTo("Account", done ? { returnedTopUp: id } : {}, { merge: true });
		}
		return true;
	};

	if (failed) {
		return (
			<View style={styles.center}>
				<Text style={styles.title}>Could not open the payment page</Text>
				<Text style={styles.text}>Please check your connection. If you already paid, go back: your balance will show it once it's confirmed.</Text>
				<TouchableOpacity style={styles.button} onPress={() => navigation.goBack()} accessibilityRole="button">
					<Text style={styles.buttonText}>Go back</Text>
				</TouchableOpacity>
			</View>
		);
	}

	return (
		<WebView
			source={{ uri: checkoutUrl }}
			style={styles.web}
			originWhitelist={["https://*", "about:*"]}
			setSupportMultipleWindows={false}
			startInLoadingState
			renderLoading={() => <View style={[StyleSheet.absoluteFill, styles.center]}><ActivityIndicator color="#4F46E5" /></View>}
			onShouldStartLoadWithRequest={(request) => !closeIfFinished(request.url)}
			onNavigationStateChange={(state) => { closeIfFinished(state.url || ""); }}
			onError={() => { if (!closed.current) setFailed(true); }}
		/>
	);
};

export default TopUpPayment;

const styles = StyleSheet.create({
	web: { flex: 1, backgroundColor: "#F5F7FF" },
	center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 32, backgroundColor: "#F5F7FF" },
	title: { fontSize: 16, fontWeight: "700", color: "#1E1B4B" },
	text: { marginTop: 8, fontSize: 14, lineHeight: 20, color: "#6B7280", textAlign: "center" },
	button: { marginTop: 18, paddingHorizontal: 22, paddingVertical: 12, borderRadius: 14, backgroundColor: "#4F46E5" },
	buttonText: { fontSize: 15, fontWeight: "700", color: "#FFFFFF" },
});
