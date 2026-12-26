// A tour's preferred vehicles grouped by their vehicle's seat layout, for showing them by layout.
// The layouts the tour's schedules use come first, in their order, even with no vehicles yet. Then other
// layouts of preferred vehicles, then vehicles without a known layout, then "any vehicle" entries.

import axios from "axios";

import { BASE_URL } from "../config";

export const ANY_VEHICLE_KEY = "any";
export const NO_LAYOUT_KEY = "none";

export type ScheduleSeatLayout = { id: string; title: string; scheduleCount: number; comfortClasses?: string[] };
// comfortClasses: those of the schedules using the layout, for adding vehicles to it.
export type SeatLayoutGroup = { key: string; title: string; vehicles: any[]; count: number; scheduleCount: number; comfortClasses: string[] };

/** A real seat layout, one whose vehicles can be listed; not "any vehicle" or "no seat layout". */
export const isSeatLayoutKey = (key: string): boolean => !!key && key !== ANY_VEHICLE_KEY && key !== NO_LAYOUT_KEY;

export const seatLayoutKeyOf = (v: any): string =>
	v?.vehicleSeatLayoutId || (v?.vehicleId ? NO_LAYOUT_KEY : ANY_VEHICLE_KEY);

/** count is the number of different vehicles (one may be in several classes). */
export const groupBySeatLayout = (list: any[] = [], scheduleLayouts: ScheduleSeatLayout[] = []): SeatLayoutGroup[] => {
	const groups: SeatLayoutGroup[] = scheduleLayouts.map((l) => ({
		key: l.id, title: l.title || "Untitled seat layout", vehicles: [], count: 0, scheduleCount: l.scheduleCount || 0,
		comfortClasses: Array.isArray(l.comfortClasses) ? l.comfortClasses : [],
	}));
	const fromSchedules = groups.length;
	list.forEach((v) => {
		const key = seatLayoutKeyOf(v);
		let group = groups.find((g) => g.key === key);
		if (!group) {
			const title = key === ANY_VEHICLE_KEY ? "Any vehicle" : key === NO_LAYOUT_KEY ? "No seat layout" : v.vehicleSeatLayoutTitle || "Untitled seat layout";
			group = { key, title, vehicles: [], count: 0, scheduleCount: 0, comfortClasses: [] };
			groups.push(group);
		}
		group.vehicles.push(v);
	});
	groups.forEach((g) => {
		g.count = new Set(g.vehicles.map((v) => `${v.transportServiceId}_${v.vehicleId}`)).size;
	});
	const last = (g: SeatLayoutGroup, i: number) => (i < fromSchedules ? 0 : g.key === NO_LAYOUT_KEY ? 2 : g.key === ANY_VEHICLE_KEY ? 3 : 1);
	return groups.map((g, i) => ({ g, i })).sort((a, b) => last(a.g, a.i) - last(b.g, b.i) || a.i - b.i).map(({ g }) => g);
};

/**
 * Saves a tour's whole preferred vehicles list, in its order; the server only takes the ids.
 * Throws with a message to show when it is not saved.
 */
export const savePreferredVehicles = async (tourId: string, token: string, list: { comfortClass: string; transportServiceId: string; vehicleId: string }[]): Promise<void> => {
	try {
		const body = { preferredVehicles: list.map(({ comfortClass, transportServiceId, vehicleId }) => ({ comfortClass, transportServiceId, vehicleId })) };
		const response = await axios.put(`${BASE_URL}/tours/${encodeURIComponent(tourId)}/preferredVehicles`, body, {
			headers: { Accept: "application/json", token }, timeout: 20000,
		});
		if (response.data?.success !== "true") throw new Error(response.data?.message || "The server refused the change");
	} catch (err: any) {
		console.log(err);
		throw new Error(err?.response ? err.response.data?.message || `The server returned an error (${err.response.status}).`
			: err?.request ? "Please check your connection and try again." : err?.message || "Please try again.");
	}
};
