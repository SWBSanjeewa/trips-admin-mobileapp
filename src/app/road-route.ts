import axios from "axios";
import { GOOGLE_MAPS_API_KEY } from "../config";

export type LatLng = { latitude: number; longitude: number };
export type RoadRoute = { coordinates: LatLng[]; distanceMeters: number; durationSeconds: number };

// Up to 10 stops between the ends keeps each request at Google's basic price.
const MAX_BETWEEN = 10;
const ROUTES_URL = "https://routes.googleapis.com/directions/v2:computeRoutes";

// Google's encoded polyline to points.
export const decodePolyline = (encoded: string): LatLng[] => {
	const points: LatLng[] = [];
	let index = 0, lat = 0, lng = 0;
	while (index < encoded.length) {
		for (const which of [0, 1]) {
			let shift = 0, result = 0, byte: number;
			do {
				byte = encoded.charCodeAt(index++) - 63;
				result |= (byte & 0x1f) << shift;
				shift += 5;
			} while (byte >= 0x20);
			const delta = result & 1 ? ~(result >> 1) : result >> 1;
			if (which === 0) lat += delta; else lng += delta;
		}
		points.push({ latitude: lat / 1e5, longitude: lng / 1e5 });
	}
	return points;
};

const waypoint = (p: LatLng) => ({ location: { latLng: { latitude: p.latitude, longitude: p.longitude } } });

const fetchLeg = async (points: LatLng[]): Promise<RoadRoute> => {
	const { data } = await axios.post(ROUTES_URL, {
		origin: waypoint(points[0]),
		destination: waypoint(points[points.length - 1]),
		intermediates: points.slice(1, -1).map(waypoint),
		travelMode: "DRIVE",
	}, {
		headers: {
			"Content-Type": "application/json",
			"X-Goog-Api-Key": GOOGLE_MAPS_API_KEY,
			"X-Goog-FieldMask": "routes.distanceMeters,routes.duration,routes.polyline.encodedPolyline",
		},
		timeout: 20000,
	});
	const route = data?.routes?.[0];
	if (!route?.polyline?.encodedPolyline) throw new Error("No road route found");
	return {
		coordinates: decodePolyline(route.polyline.encodedPolyline),
		distanceMeters: Number(route.distanceMeters) || 0,
		durationSeconds: parseInt(String(route.duration || "0"), 10) || 0,   // "1234s"
	};
};

// Asked once per set of stops while the app runs.
const cache = new Map<string, Promise<RoadRoute>>();
export const routeKey = (points: LatLng[]): string => points.map((p) => `${p.latitude.toFixed(5)},${p.longitude.toFixed(5)}`).join("|");

/** The road route through the points in order, by car. Long lists are asked in parts and joined. */
export const fetchRoadRoute = (points: LatLng[]): Promise<RoadRoute> => {
	// The same place twice in a row adds nothing.
	const stops = points.filter((p, i) => i === 0 || routeKey([p]) !== routeKey([points[i - 1]]));
	const key = routeKey(stops);
	const known = cache.get(key);
	if (known) return known;
	const asked = (async () => {
		if (stops.length < 2) return { coordinates: stops, distanceMeters: 0, durationSeconds: 0 };
		const legs: LatLng[][] = [];
		for (let start = 0; start < stops.length - 1; start += MAX_BETWEEN + 1) {
			legs.push(stops.slice(start, start + MAX_BETWEEN + 2));
		}
		const parts = await Promise.all(legs.map(fetchLeg));
		return {
			coordinates: parts.flatMap((part, i) => (i === 0 ? part.coordinates : part.coordinates.slice(1))),
			distanceMeters: parts.reduce((sum, part) => sum + part.distanceMeters, 0),
			durationSeconds: parts.reduce((sum, part) => sum + part.durationSeconds, 0),
		};
	})();
	cache.set(key, asked);
	// A failed answer isn't kept, so it is asked again next time.
	asked.catch(() => cache.delete(key));
	return asked;
};

export const formatDistance = (meters: number): string =>
	meters >= 10000 ? `${Math.round(meters / 1000)} km` : meters >= 1000 ? `${(meters / 1000).toFixed(1)} km` : `${meters} m`;

export const formatDriveTime = (seconds: number): string => {
	const minutes = Math.round(seconds / 60);
	const h = Math.floor(minutes / 60), m = minutes % 60;
	return h ? `${h} h${m ? ` ${m} min` : ""}` : `${m} min`;
};
