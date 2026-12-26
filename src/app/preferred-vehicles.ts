// A tour's preferred vehicles grouped by their vehicle's seat layout, for showing them by layout.
// "Any vehicle" entries and vehicles without a known layout get groups of their own, placed last.

export const ANY_VEHICLE_KEY = "any";
export const NO_LAYOUT_KEY = "none";

export type SeatLayoutGroup = { key: string; title: string; vehicles: any[]; count: number };

export const seatLayoutKeyOf = (v: any): string =>
	v?.vehicleSeatLayoutId || (v?.vehicleId ? NO_LAYOUT_KEY : ANY_VEHICLE_KEY);

/** In order of first appearance; count is the number of different vehicles (one may be in several classes). */
export const groupBySeatLayout = (list: any[] = []): SeatLayoutGroup[] => {
	const groups: SeatLayoutGroup[] = [];
	list.forEach((v) => {
		const key = seatLayoutKeyOf(v);
		let group = groups.find((g) => g.key === key);
		if (!group) {
			const title = key === ANY_VEHICLE_KEY ? "Any vehicle" : key === NO_LAYOUT_KEY ? "No seat layout" : v.vehicleSeatLayoutTitle || "Untitled seat layout";
			group = { key, title, vehicles: [], count: 0 };
			groups.push(group);
		}
		group.vehicles.push(v);
	});
	groups.forEach((g) => {
		g.count = new Set(g.vehicles.map((v) => `${v.transportServiceId}_${v.vehicleId}`)).size;
	});
	const last = (g: SeatLayoutGroup) => (g.key === NO_LAYOUT_KEY ? 1 : g.key === ANY_VEHICLE_KEY ? 2 : 0);
	return groups.map((g, i) => ({ g, i })).sort((a, b) => last(a.g) - last(b.g) || a.i - b.i).map(({ g }) => g);
};
