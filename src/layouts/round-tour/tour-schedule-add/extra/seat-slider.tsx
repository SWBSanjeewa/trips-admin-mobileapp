import React, { useMemo, useRef, useState } from "react";
import { View, Text, StyleSheet, PanResponder, LayoutChangeEvent } from "react-native";

type SeatSliderProps = {
	label: string;
	value: number;
	minimumValue: number;
	maximumValue: number;
	onValueChange: (value: number) => void;
	disabled?: boolean;
	color?: string;
};

const THUMB_SIZE = 24;

// Whole-number slider built on PanResponder, so it needs no native module.
export const SeatSlider = ({
	label,
	value,
	minimumValue,
	maximumValue,
	onValueChange,
	disabled = false,
	color = "#4F46E5",
}: SeatSliderProps): React.ReactElement => {
	const [trackWidth, setTrackWidth] = useState(0);
	const [dragging, setDragging] = useState(false);

	// PanResponder is created once; keep the latest props in a ref for its handlers.
	const latest = useRef({ trackWidth, minimumValue, maximumValue, onValueChange, value, disabled });
	latest.current = { trackWidth, minimumValue, maximumValue, onValueChange, value, disabled };
	const startX = useRef(0);

	const range = Math.max(maximumValue - minimumValue, 0);
	const clamped = Math.min(Math.max(value, minimumValue), maximumValue);
	const ratio = range > 0 ? (clamped - minimumValue) / range : 0;
	const usable = Math.max(trackWidth - THUMB_SIZE, 0);
	const thumbLeft = ratio * usable;

	const panResponder = useMemo(() => {
		const valueAt = (x: number): number => {
			const { trackWidth: width, minimumValue: min, maximumValue: max } = latest.current;
			const travel = Math.max(width - THUMB_SIZE, 1);
			const r = Math.min(Math.max((x - THUMB_SIZE / 2) / travel, 0), 1);
			return Math.round(min + r * (max - min));
		};
		const emit = (x: number) => {
			const next = valueAt(x);
			if (next !== latest.current.value) latest.current.onValueChange(next);
		};
		return PanResponder.create({
			onStartShouldSetPanResponder: () => !latest.current.disabled,
			onMoveShouldSetPanResponder: () => !latest.current.disabled,
			onPanResponderTerminationRequest: () => false,
			onPanResponderGrant: (evt) => {
				setDragging(true);
				startX.current = evt.nativeEvent.locationX;
				emit(startX.current);
			},
			onPanResponderMove: (_, gesture) => emit(startX.current + gesture.dx),
			onPanResponderRelease: () => setDragging(false),
			onPanResponderTerminate: () => setDragging(false),
		});
	}, []);

	const onLayout = (e: LayoutChangeEvent) => setTrackWidth(e.nativeEvent.layout.width);
	const activeColor = disabled ? "#D1D5DB" : color;

	return (
		<View style={[styles.container, disabled && styles.disabled]}>
			<View style={styles.header}>
				<Text style={styles.label}>{label}</Text>
				<View style={[styles.valueBadge, { backgroundColor: disabled ? "#F3F4F6" : color + "1A" }]}>
					<Text style={[styles.valueText, { color: disabled ? "#9CA3AF" : color }]}>
						{disabled ? "—" : clamped}
					</Text>
				</View>
			</View>

			<View
				style={styles.touchArea}
				onLayout={onLayout}
				{...panResponder.panHandlers}
				accessible
				accessibilityRole="adjustable"
				accessibilityLabel={label}
				accessibilityValue={{ min: minimumValue, max: maximumValue, now: clamped }}
				accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
				onAccessibilityAction={(e) => {
					if (disabled) return;
					const step = e.nativeEvent.actionName === "increment" ? 1 : -1;
					onValueChange(Math.min(Math.max(clamped + step, minimumValue), maximumValue));
				}}
			>
				<View pointerEvents="none" style={styles.track}>
					<View style={[styles.fill, { width: thumbLeft + THUMB_SIZE / 2, backgroundColor: activeColor }]} />
				</View>
				<View
					pointerEvents="none"
					style={[
						styles.thumb,
						{ left: thumbLeft, borderColor: activeColor },
						dragging && styles.thumbActive,
					]}
				/>
			</View>

			<View style={styles.scale}>
				<Text style={styles.scaleText}>{minimumValue}</Text>
				<Text style={styles.scaleText}>{maximumValue}</Text>
			</View>
		</View>
	);
};

const styles = StyleSheet.create({
	container: {
		marginBottom: 6,
	},
	disabled: {
		opacity: 0.6,
	},
	header: {
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "space-between",
		marginBottom: 4,
	},
	label: {
		fontSize: 12,
		fontWeight: "600",
		color: "#374151",
		letterSpacing: 0.3,
	},
	valueBadge: {
		minWidth: 36,
		alignItems: "center",
		borderRadius: 10,
		paddingHorizontal: 8,
		paddingVertical: 2,
	},
	valueText: {
		fontSize: 14,
		fontWeight: "700",
	},
	touchArea: {
		height: 36,
		justifyContent: "center",
	},
	track: {
		height: 6,
		borderRadius: 3,
		backgroundColor: "#E5E7EB",
		overflow: "hidden",
	},
	fill: {
		height: 6,
		borderRadius: 3,
	},
	thumb: {
		position: "absolute",
		width: THUMB_SIZE,
		height: THUMB_SIZE,
		borderRadius: THUMB_SIZE / 2,
		backgroundColor: "#FFFFFF",
		borderWidth: 3,
		shadowColor: "#000",
		shadowOffset: { width: 0, height: 2 },
		shadowOpacity: 0.15,
		shadowRadius: 3,
		elevation: 3,
	},
	thumbActive: {
		transform: [{ scale: 1.15 }],
	},
	scale: {
		flexDirection: "row",
		justifyContent: "space-between",
	},
	scaleText: {
		fontSize: 11,
		color: "#9CA3AF",
	},
});
