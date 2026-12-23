import { PlanItem } from "./tour-plan";
import { RoadLeg } from "./road-route";

const ROUND = 5;   // minutes
const DAY = 24 * 60;

const toMinutes = (time: string): number | null => {
	const match = /^(\d{2}):(\d{2})$/.exec(time || "");
	return match ? Number(match[1]) * 60 + Number(match[2]) : null;
};
const toTime = (minutes: number): string => {
	const m = ((Math.round(minutes) % DAY) + DAY) % DAY;
	return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
};
const rounded = (minutes: number) => Math.round(minutes / ROUND) * ROUND;
const hasPlace = (item: PlanItem) => !!item.latitude && !!item.longitude;

// How long it stays: from its "between" times, else its duration.
const stayOf = (item: PlanItem): number => {
	const start = toMinutes(item.time), end = toMinutes(item.endTime || "");
	if (start !== null && end !== null) return (end - start + DAY) % DAY;
	return item.durationMinutes || 0;
};

/**
 * The plan with its missing times worked out from the road route; times already set are kept as they are.
 * Through each day the clock is set by every item that has a time (on day 1 the schedule's start time
 * stands in for a first item without one); each item's stay is added, then the drive to the next place.
 * legsByDay[day] holds the drives between that day's places, in plan order; a day without it is left alone.
 * Items without a place are where the one before them is. Nothing is filled past midnight.
 */
export const fillMissingTimes = (plan: PlanItem[], legsByDay: Record<number, RoadLeg[]>, scheduleStartTime: string):
	{ plan: PlanItem[]; filled: number } => {
	const next = plan.map((item) => ({ ...item }));
	let filled = 0;
	const days = [...new Set(next.map((item) => item.day))];
	days.forEach((day) => {
		const legs = legsByDay[day];
		if (!legs) return;
		const items = next.filter((item) => item.day === day);
		let clock: number | null = day === 1 && !items[0].time ? toMinutes(scheduleStartTime) : null;
		let placeIndex = -1;
		for (const item of items) {
			if (hasPlace(item)) {
				// The drive from the last place to this one (none before the day's first place).
				if (placeIndex >= 0 && clock !== null) clock += (legs[placeIndex]?.durationSeconds || 0) / 60;
				placeIndex++;
			}
			const own = toMinutes(item.time);
			if (own !== null) {
				clock = own;
			} else if (clock !== null) {
				const at = item === items[0] ? clock : rounded(clock);
				if (at >= DAY) break;
				item.time = toTime(at);
				filled++;
			}
			if (clock !== null) clock += stayOf(item);
		}
	});
	return { plan: next, filled };
};
