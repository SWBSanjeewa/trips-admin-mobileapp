import React, { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Easing, StyleProp, StyleSheet, Text, TextStyle, View, ViewStyle } from "react-native";

export interface MarqueeTextProps {
	children: string;
	style?: StyleProp<TextStyle>;
	containerStyle?: StyleProp<ViewStyle>;
	/** Scrolling speed in points per second. */
	speed?: number;
	/** Pause at each end, in milliseconds. */
	pause?: number;
}

/**
 * One line of text that slides back and forth when it is wider than its space, and stays still, centred, when it fits.
 * With Reduce Motion on, it stays still and ends with "…" instead.
 */
export const MarqueeText = ({ children, style, containerStyle, speed = 40, pause = 1500 }: MarqueeTextProps): React.ReactElement => {
	const [boxWidth, setBoxWidth] = useState(0);
	const [textWidth, setTextWidth] = useState(0);
	const [reduceMotion, setReduceMotion] = useState(false);
	const offset = useRef(new Animated.Value(0)).current;

	useEffect(() => {
		AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion).catch(() => {});
		const sub = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduceMotion);
		return () => sub.remove();
	}, []);

	const overflow = Math.ceil(textWidth - boxWidth);
	const moves = boxWidth > 0 && overflow > 1 && !reduceMotion;

	const measured = boxWidth > 0 && textWidth > 0;

	useEffect(() => {
		// Centred when it fits; starts from the left when it has to slide.
		offset.setValue(moves ? 0 : Math.max(0, (boxWidth - textWidth) / 2));
		if (!moves) return;
		const duration = (overflow / speed) * 1000;
		const loop = Animated.loop(Animated.sequence([
			Animated.delay(pause),
			Animated.timing(offset, { toValue: -overflow, duration, easing: Easing.linear, useNativeDriver: true }),
			Animated.delay(pause),
			Animated.timing(offset, { toValue: 0, duration, easing: Easing.linear, useNativeDriver: true }),
		]));
		loop.start();
		return () => loop.stop();
	}, [moves, overflow, speed, pause, boxWidth, textWidth]);

	if (reduceMotion) {
		return (
			<View style={[styles.box, containerStyle]}>
				<Text style={[style, styles.centred]} numberOfLines={1} accessibilityRole="header">{children}</Text>
			</View>
		);
	}

	return (
		<View
			style={[styles.box, containerStyle]}
			onLayout={(e) => setBoxWidth(e.nativeEvent.layout.width)}
			accessible
			accessibilityRole="header"
			accessibilityLabel={children}>
			{/* Gives the box the height of one line; it is never seen. */}
			<Text style={[style, styles.spacer]} numberOfLines={1} importantForAccessibility="no-hide-descendants">{children}</Text>
			{/* A very wide row, out of the layout, lets the text take its full one-line width; the box clips what doesn't fit. */}
			<Animated.View style={[styles.track, { opacity: measured ? 1 : 0, transform: [{ translateX: offset }] }]}>
				<Text style={style} onLayout={(e) => setTextWidth(e.nativeEvent.layout.width)}>{children}</Text>
			</Animated.View>
		</View>
	);
};

const styles = StyleSheet.create({
	box: { flex: 1, overflow: "hidden", justifyContent: "center" },
	spacer: { opacity: 0 },
	centred: { textAlign: "center" },
	track: { position: "absolute", left: 0, top: 0, bottom: 0, width: 10000, flexDirection: "row", alignItems: "center" },
});
