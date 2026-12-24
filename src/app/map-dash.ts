import { Platform } from "react-native";

// Dashes for the straight lines. Android measures them in screen pixels, but the Google map on iPhone in metres
// along the ground: there, 8 m dashes cut a day's line into tens of thousands of pieces and the app runs out of
// memory. So on iPhone each line gets about 30 dashes, however long it is.
const DASHES_PER_LINE = 30;
const metresBetween = (a: { latitude: number; longitude: number }, b: { latitude: number; longitude: number }) => {
	const rad = Math.PI / 180, dLat = (b.latitude - a.latitude) * rad, dLon = (b.longitude - a.longitude) * rad;
	const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.latitude * rad) * Math.cos(b.latitude * rad) * Math.sin(dLon / 2) ** 2;
	return 2 * 6371000 * Math.asin(Math.min(1, Math.sqrt(h)));
};
export const dashPattern = (coordinates: { latitude: number; longitude: number }[]): number[] | undefined => {
	if (Platform.OS !== "ios") return [8, 8];
	let length = 0;
	for (let i = 1; i < coordinates.length; i++) length += metresBetween(coordinates[i - 1], coordinates[i]);
	// A line too short to dash is drawn solid.
	if (length < 100) return undefined;
	const dash = length / (DASHES_PER_LINE * 2);
	return [dash, dash];
};
