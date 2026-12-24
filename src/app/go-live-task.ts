import * as Location from "expo-location";
import * as TaskManager from "expo-task-manager";
import AsyncStorage from "@react-native-async-storage/async-storage";
import axios from "axios";
import { format } from "date-fns";

import { BASE_URL } from "../config";

/**
 * Go Live: sends the phone's position for one journey of a bus to the server, also while the app is in the
 * background or the screen is off, until it is stopped. The task is defined when this file is first imported
 * (App imports it), so the phone can wake the app for it at any time.
 */
export const GO_LIVE_TASK = "go-live-location";
const SESSION_KEY = "goLiveSession";
// Positions not sent yet (no connection) are kept up to this many and sent together later.
const QUEUE_LIMIT = 200;

export type GoLiveSession = {
	busId: string;
	journeyType: "Journey" | "ReturnJourney";
	date: string; // the day it was started, "2026-12-24"
	token: string;
	title: string; // the bus's title, to say which bus is live
	startedAt: number;
};

export type PassedStop = { place: string; time: string };
type Point = { latitude: number; longitude: number; accuracy: number | null; speed: number | null; heading: number | null; recordedAt: number; clock: string };

export type GoLiveStatus = {
	session: GoLiveSession | null;
	lastFix: Point | null; // the newest position the phone gave
	lastSentAt: number | null; // when the server last took positions
	sending: boolean;
	error: string; // why the last send failed; "" when it went through
	waiting: number; // positions not sent yet
	passed: PassedStop[]; // stops the server says were passed today
	driven: { latitude: number; longitude: number }[]; // this session's way, for the map
};

const client = axios.create({ baseURL: BASE_URL, timeout: 20000 });

let status: GoLiveStatus = { session: null, lastFix: null, lastSentAt: null, sending: false, error: "", waiting: 0, passed: [], driven: [] };
let queue: Point[] = [];
const listeners = new Set<(s: GoLiveStatus) => void>();

const publish = (change: Partial<GoLiveStatus>) => {
	status = { ...status, ...change, waiting: queue.length };
	listeners.forEach((l) => l(status));
};

/** Calls back with every change of the Go Live state, at once with the current one; returns the unsubscribe. */
export const watchGoLive = (listener: (s: GoLiveStatus) => void): (() => void) => {
	listeners.add(listener);
	listener(status);
	return () => { listeners.delete(listener); };
};

const readSession = async (): Promise<GoLiveSession | null> => {
	if (status.session) return status.session;
	try {
		const saved = await AsyncStorage.getItem(SESSION_KEY);
		return saved ? JSON.parse(saved) : null;
	} catch {
		return null;
	}
};

const today = () => format(new Date(), "yyyy-MM-dd");
const body = (s: GoLiveSession) => ({ busId: s.busId, journeyType: s.journeyType, date: s.date });
const headers = (s: GoLiveSession) => ({ Accept: "application/json", token: s.token });
const messageOf = (err: any): string =>
	err?.response?.data?.message || (err?.response ? `Server error ${err.response.status}` : "No connection, will keep trying");

const toPoint = (l: Location.LocationObject): Point => ({
	latitude: l.coords.latitude,
	longitude: l.coords.longitude,
	accuracy: l.coords.accuracy ?? null,
	// iOS gives -1 when it doesn't know.
	speed: l.coords.speed !== null && l.coords.speed >= 0 ? l.coords.speed : null,
	heading: l.coords.heading !== null && l.coords.heading >= 0 ? l.coords.heading : null,
	recordedAt: l.timestamp,
	clock: format(new Date(l.timestamp), "HH:mm:ss"),
});

let sendingNow = false;

// Sends the waiting positions; on failure they wait for the next ones.
const flush = async (session: GoLiveSession) => {
	if (sendingNow || !queue.length) return;
	sendingNow = true;
	const batch = queue.slice(0, QUEUE_LIMIT);
	publish({ sending: true });
	try {
		const response = await client.post("/routes/live/update", { ...body(session), points: batch }, { headers: headers(session) });
		queue = queue.slice(batch.length);
		const passed = Array.isArray(response.data?.stoppings) ? response.data.stoppings : status.passed;
		publish({ sending: false, error: "", lastSentAt: Date.now(), passed });
	} catch (err: any) {
		// Points the server refused (not usable) are dropped; others wait for the connection.
		if (err?.response?.status === 400) queue = queue.slice(batch.length);
		publish({ sending: false, error: messageOf(err) });
	} finally {
		sendingNow = false;
	}
};

TaskManager.defineTask<{ locations: Location.LocationObject[] }>(GO_LIVE_TASK, async ({ data, error }) => {
	if (error) {
		publish({ error: error.message || "Location is not available" });
		return;
	}
	const session = await readSession();
	if (!session) {
		// Nothing to send for: the session was lost, so stop using the GPS.
		Location.stopLocationUpdatesAsync(GO_LIVE_TASK).catch(() => {});
		return;
	}
	// A journey is live for its day only.
	if (session.date !== today()) {
		await stopGoLive();
		return;
	}
	if (!status.session) publish({ session });
	const points = (data?.locations || []).map(toPoint).sort((a, b) => a.recordedAt - b.recordedAt);
	if (!points.length) return;
	queue = [...queue, ...points].slice(-QUEUE_LIMIT);
	const driven = [...status.driven, ...points.map(({ latitude, longitude }) => ({ latitude, longitude }))].slice(-1000);
	publish({ lastFix: points[points.length - 1], driven });
	await flush(session);
});

/** The journey being sent now, if the phone is still sending; clears a session the phone stopped. */
export const currentGoLive = async (): Promise<GoLiveSession | null> => {
	const session = await readSession();
	const running = await Location.hasStartedLocationUpdatesAsync(GO_LIVE_TASK).catch(() => false);
	if (session && running && session.date === today()) {
		if (!status.session) publish({ session });
		return session;
	}
	if (running) await Location.stopLocationUpdatesAsync(GO_LIVE_TASK).catch(() => {});
	if (session) await AsyncStorage.removeItem(SESSION_KEY).catch(() => {});
	if (status.session) publish({ session: null });
	return null;
};

/** Tells the server the journey is live and starts sending; throws with a message to show when it can't. */
export const startGoLive = async (session: Omit<GoLiveSession, "date" | "startedAt">): Promise<GoLiveSession> => {
	const full: GoLiveSession = { ...session, date: today(), startedAt: Date.now() };
	let passed: PassedStop[] = [];
	try {
		const response = await client.post("/routes/live/start", body(full), { headers: headers(full) });
		passed = Array.isArray(response.data?.stoppings) ? response.data.stoppings : [];
	} catch (err: any) {
		throw new Error(err?.response ? messageOf(err) : "No connection. Connect to the internet and try again.");
	}
	await AsyncStorage.setItem(SESSION_KEY, JSON.stringify(full));
	queue = [];
	publish({ session: full, lastFix: null, lastSentAt: null, error: "", passed, driven: [] });
	try {
		await Location.startLocationUpdatesAsync(GO_LIVE_TASK, {
			accuracy: Location.Accuracy.BestForNavigation,
			timeInterval: 5000,
			distanceInterval: 10,
			activityType: Location.ActivityType.AutomotiveNavigation,
			pausesUpdatesAutomatically: false,
			showsBackgroundLocationIndicator: true,
			foregroundService: {
				notificationTitle: `Live: ${full.title || "bus"}`,
				notificationBody: `Sending the ${full.journeyType === "ReturnJourney" ? "return journey" : "journey"} location. Open the app to stop.`,
				notificationColor: "#4F46E5",
				killServiceOnDestroy: false,
			},
		});
	} catch (err: any) {
		await AsyncStorage.removeItem(SESSION_KEY).catch(() => {});
		publish({ session: null });
		client.post("/routes/live/stop", body(full), { headers: headers(full) }).catch(() => {});
		throw new Error(err?.message || "Could not start the location updates");
	}
	return full;
};

/** Stops sending, sends what is left, and tells the server the journey is no longer live. */
export const stopGoLive = async (): Promise<void> => {
	const session = await readSession();
	await Location.stopLocationUpdatesAsync(GO_LIVE_TASK).catch(() => {});
	await AsyncStorage.removeItem(SESSION_KEY).catch(() => {});
	if (session) {
		await flush(session).catch(() => {});
		await client.post("/routes/live/stop", body(session), { headers: headers(session) }).catch((err) => console.log("Could not tell the server Go Live stopped", err?.message));
	}
	queue = [];
	publish({ session: null, sending: false, error: "" });
};
