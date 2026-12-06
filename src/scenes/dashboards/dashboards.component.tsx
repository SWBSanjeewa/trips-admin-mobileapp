import { Tab, TopNavigation } from "@ui-kitten/components";
import React from "react";

import { BrandTabBar } from "../../components/brand-tab-bar.component";
import { GridIcon, ListIcon } from "../../components/icons";
import { SafeAreaLayout } from "../../components/safe-area-layout.component";
import { BackButton } from "../../components/back-button.component";

export const DashboardScreen = ({ navigation, state }): React.ReactElement => {
	const onTabSelect = (index: number): void => {
		navigation.navigate(state.routeNames[index]);
	};

	const renderBackAction = (): React.ReactElement => (
		<BackButton onPress={navigation.goBack} />
	);

	return (
		<SafeAreaLayout insets="top">
			<TopNavigation title="Dashboards" accessoryLeft={renderBackAction} />
			<BrandTabBar selectedIndex={state.index} onSelect={onTabSelect}>
				<Tab icon={GridIcon} />
				<Tab icon={ListIcon} />
			</BrandTabBar>
		</SafeAreaLayout>
	);
};
