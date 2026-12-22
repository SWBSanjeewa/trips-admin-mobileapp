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

export type DayTiming = { day: number; changed: number; startsAt: string; skipped?: string; pastMidnight?: boolean };

/**
 * The plan with each day's times worked out from the road route: from the day's first time (on day 1 the
 * schedule's start time when it has none), each item's stay is added and then the drive to the next place.
 * legsByDay[day] holds the drives between that day's places, in plan order. Items without a place are
 * where the one before them is. Days that would run past midnight keep their times from there on.
 */
export const timesFromRoute = (plan: PlanItem[], legsByDay: Record<number, RoadLeg[]>, days: number[], scheduleStartTime: string):
	{ plan: PlanItem[]; days: DayTiming[] } => {
	const next = plan.map((item) => ({ ...item }));
	const result: DayTiming[] = [];
	days.forEach((day) => {
		const items = next.filter((item) => item.day === day);
		const legs = legsByDay[day];
		if (!items.length) return;
		if (!legs) { result.push({ day, changed: 0, startsAt: "", skipped: "no road route" }); return; }
		const first = toMinutes(items[0].time) ?? (day === 1 ? toMinutes(scheduleStartTime) : null);
		if (first === null) { result.push({ day, changed: 0, startsAt: "", skipped: "its first item has no time" }); return; }
		let clock = first, placeIndex = -1, changed = 0, pastMidnight = false;
		for (const item of items) {
			if (hasPlace(item)) {
				// The drive from the last place to this one (none before the day's first place).
				if (placeIndex >= 0) clock += (legs[placeIndex]?.durationSeconds || 0) / 60;
				placeIndex++;
			}
			const at = item === items[0] ? first : rounded(clock);
			if (at >= DAY) { pastMidnight = true; break; }
			const stay = stayOf(item);
			const time = toTime(at);
			const endTime = item.endTime ? toTime(at + stay) : "";
			if (time !== item.time || endTime !== (item.endTime || "")) changed++;
			item.time = time;
			if (item.endTime) item.endTime = endTime;
			clock += stay;   // kept exact, so rounding doesn't add up
		}
		result.push({ day, changed, startsAt: toTime(first), pastMidnight });
	});
	return { plan: next, days: result };
};
