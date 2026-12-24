import axios from "axios";

import { BASE_URL } from "../config";
import { LatLng, decodePolyline, fetchRoadRoute } from "./road-route";
import { lengthsAlong, positionAlong } from "./route-position";

/**
 * The order a bus reaches its passengers on one journey, worked out once along the road and saved on the server.
 * It is saved with a fingerprint of the stops and of every passenger's pick-up and drop-off place; while those are
 * the same, the saved order (and road) is used as it is. A passenger added, removed or moved, or a stop changed,
 * gives a new fingerprint, and the order is worked out and saved again.
 */
export type JourneyType = "Journey" | "ReturnJourney";
// Metres along the road from the journey's start, and metres off it.
export type Placed = { along: number; off: number };
export type PassengerOrder = {
	road: LatLng[] | null; // null: worked out along the stops, the road couldn't be had
	pickup: Map<string, Placed>;
	dropoff: Map<string, Placed>;
	saved: boolean; // came from the server as it was
};

const client = axios.create({ baseURL: BASE_URL, timeout: 20000 });

/** How a passenger is told apart in the saved order: their mobile number, or their name when they have none. */
export const passengerKey = (p: any): string => (p?.mobileNumber ? String(p.mobileNumber) : `name:${p?.name || ""}`);

const pointOf = (latitude: any, longitude: any): LatLng | null => {
	const lat = Number(latitude), lng = Number(longitude);
	return Number.isFinite(lat) && Number.isFinite(lng) && !(lat === 0 && lng === 0) ? { latitude: lat, longitude: lng } : null;
};

// The passengers' places on one journey: "journey" or "returnJourney", then Start (pick up) or End (drop off).
const placesOf = (passengers: any[], prefix: string, end: "Start" | "End") =>
	passengers
		.map((p) => ({ key: passengerKey(p), point: pointOf(p[`${prefix}${end}Latitude`], p[`${prefix}${end}Longitude`]) }))
		.filter((p) => p.point) as { key: string; point: LatLng }[];

const coord = (p: LatLng) => `${p.latitude.toFixed(5)},${p.longitude.toFixed(5)}`;

// Two 32-bit FNV-1a hashes of the text, as 16 hex digits: short to save and to compare.
const hash = (text: string): string => {
	let a = 0x811c9dc5, b = 0x01000193 ^ text.length;
	for (let i = 0; i < text.length; i++) {
		const c = text.charCodeAt(i);
		a = Math.imul(a ^ c, 0x01000193);
		b = Math.imul(b ^ c, 0x5bd1e995) ^ (b >>> 15);
	}
	return (a >>> 0).toString(16).padStart(8, "0") + (b >>> 0).toString(16).padStart(8, "0");
};

/** The fingerprint of what the order depends on: the stops in order, and each passenger's two places. */
export const orderKey = (stops: LatLng[], passengers: any[], prefix: string): string => {
	const people = passengers
		.map((p) => {
			const up = pointOf(p[`${prefix}StartLatitude`], p[`${prefix}StartLongitude`]);
			const off = pointOf(p[`${prefix}EndLatitude`], p[`${prefix}EndLongitude`]);
			return `${passengerKey(p)}=${up ? coord(up) : "-"}>${off ? coord(off) : "-"}`;
		})
		.sort();
	return `v1:${hash(stops.map(coord).join("|") + "#" + people.join("|"))}`;
};

/** A line as a Google encoded polyline, the opposite of decodePolyline. */
export const encodePolyline = (line: LatLng[]): string => {
	let out = "", lastLat = 0, lastLng = 0;
	const put = (value: number) => {
		let v = value < 0 ? ~(value << 1) : value << 1;
		while (v >= 0x20) {
			out += String.fromCharCode((0x20 | (v & 0x1f)) + 63);
			v >>= 5;
		}
		out += String.fromCharCode(v + 63);
	};
	for (const p of line) {
		const lat = Math.round(p.latitude * 1e5), lng = Math.round(p.longitude * 1e5);
		put(lat - lastLat);
		put(lng - lastLng);
		lastLat = lat;
		lastLng = lng;
	}
	return out;
};

const toMap = (list: any[]): Map<string, Placed> =>
	new Map((Array.isArray(list) ? list : []).map((p) => [String(p.passenger), { along: Number(p.along) || 0, off: Number(p.off) || 0 }]));

const place = (line: LatLng[], places: { key: string; point: LatLng }[]): Map<string, Placed> => {
	const lengths = lengthsAlong(line);
	return new Map(places.map((p) => {
		const at = positionAlong(line, p.point, lengths);
		return [p.key, { along: Math.round(at.along), off: Math.round(at.off) }];
	}));
};

// Known answers while the app runs, by bus, journey and fingerprint.
const known = new Map<string, Promise<PassengerOrder>>();

/**
 * The passenger order of a journey: the saved one when it still fits, else worked out along the road and saved.
 * When the road can't be had, it is worked out along the stops and not saved, so it is tried again next time.
 */
export const loadPassengerOrder = (
	busId: string, journeyType: JourneyType, token: string, stops: LatLng[], passengers: any[],
): Promise<PassengerOrder> => {
	const prefix = journeyType === "ReturnJourney" ? "returnJourney" : "journey";
	const key = orderKey(stops, passengers, prefix);
	const cacheKey = `${busId}|${journeyType}|${key}`;
	const cached = known.get(cacheKey);
	if (cached) return cached;
	const headers = { Accept: "application/json", token };
	const path = `/passengerOrders/${busId}/${journeyType}`;
	const asked = (async (): Promise<PassengerOrder> => {
		try {
			const response = await client.get(path, { headers });
			const saved = response.data;
			if (saved?.found && saved.key === key) {
				const road = saved.road ? decodePolyline(saved.road) : null;
				return { road: road && road.length > 1 ? road : null, pickup: toMap(saved.pickup), dropoff: toMap(saved.dropoff), saved: true };
			}
		} catch (err: any) {
			console.log("Could not load the saved passenger order", err?.response?.status || err?.message);
		}
		const pickups = placesOf(passengers, prefix, "Start");
		const dropoffs = placesOf(passengers, prefix, "End");
		let road: LatLng[] | null = null;
		if (stops.length > 1) {
			try {
				const r = await fetchRoadRoute(stops);
				road = r.coordinates?.length > 1 ? r.coordinates : null;
			} catch (err: any) {
				console.log("Road route", err?.response?.data?.error?.message || err?.message);
			}
		}
		const line = road || stops;
		const order: PassengerOrder = { road, pickup: place(line, pickups), dropoff: place(line, dropoffs), saved: false };
		if (road) {
			const list = (m: Map<string, Placed>) => Array.from(m, ([passenger, p]) => ({ passenger, along: p.along, off: p.off }));
			client.put(path, { key, pickup: list(order.pickup), dropoff: list(order.dropoff), road: encodePolyline(road) }, { headers })
				.catch((err) => console.log("Could not save the passenger order", err?.response?.status || err?.message));
		}
		return order;
	})();
	known.set(cacheKey, asked);
	// Worked out without the road: asked again next time.
	asked.then((o) => { if (!o.road && stops.length > 1) known.delete(cacheKey); }, () => known.delete(cacheKey));
	return asked;
};
