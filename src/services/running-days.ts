import { format } from "date-fns";

type Journey = { runningDays?: string };
// One date of the whole bus, with why it was set. (Plain "2026-12-19" strings are read too.)
export type BusDate = { date: string; note?: string };
// The bus's own dates, for both journeys. A date is in one list at most.
type BusDates = { extraDates?: (BusDate | string)[]; notRunningDates?: (BusDate | string)[] };

const key = (date: Date) => format(date, "yyyy-MM-dd");
const find = (list: (BusDate | string)[] | undefined, date: Date): BusDate | undefined => {
	const wanted = key(date);
	const found = (list || []).find((d) => (typeof d === "string" ? d : d?.date) === wanted);
	return typeof found === "string" ? { date: found, note: "" } : found;
};

// Running days are stored as "2,3,4,5,6" with 1 = Sunday.
export const runsRegularly = (journey: Journey, date: Date): boolean =>
	(journey.runningDays || "").split(",").map((d) => parseInt(d, 10)).includes(date.getDay() + 1);

// Ticked on the Schedule page: the bus runs on this one date as well.
export const isExtraDate = (bus: BusDates, date: Date): boolean => !!find(bus.extraDates, date);

// Ticked on the Schedule page: the bus doesn't run on this date, even on a running day.
export const isNotRunningDate = (bus: BusDates, date: Date): boolean => !!find(bus.notRunningDates, date);

// Why the date was made an extra or a not-running day, or "".
export const busDateNote = (bus: BusDates, date: Date): string =>
	(find(bus.notRunningDates, date) || find(bus.extraDates, date))?.note || "";

export const runsOnDate = (bus: BusDates, journey: Journey, date: Date): boolean =>
	!isNotRunningDate(bus, date) && (runsRegularly(journey, date) || isExtraDate(bus, date));
