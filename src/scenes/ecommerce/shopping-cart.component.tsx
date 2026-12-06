import { TopNavigation, TopNavigationAction } from "@ui-kitten/components";
import React from "react";
import { StyleSheet } from "react-native";

import { SearchIcon } from "../../components/icons";
import { SafeAreaLayout } from "../../components/safe-area-layout.component";
import ContentView from "../../layouts/ecommerce/shopping-cart";
import { BackButton } from "../../components/back-button.component";

export const ShoppingCartScreen = ({ navigation }): React.ReactElement => {
	const onSearchActionPress = (): void => {
		navigation.navigate("ProductList");
	};

	const renderBackAction = (): React.ReactElement => (
		<BackButton onPress={navigation.goBack} />
	);

	const renderSearchAction = (): React.ReactElement => (
		<TopNavigationAction icon={SearchIcon} onPress={onSearchActionPress} />
	);

	return (
		<SafeAreaLayout style={styles.container} insets="top">
			<TopNavigation
				title="Shopping Cart"
				accessoryLeft={renderBackAction}
				accessoryRight={renderSearchAction}
			/>
			<ContentView />
		</SafeAreaLayout>
	);
};

const styles = StyleSheet.create({
	container: {
		flex: 1,
	},
});
