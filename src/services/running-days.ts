import { format } from "date-fns";

type Journey = { runningDays?: string };
// The bus's own dates, for both journeys. A date is in one list at most.
type BusDates = { extraDates?: string[]; notRunningDates?: string[] };

const key = (date: Date) => format(date, "yyyy-MM-dd");

// Running days are stored as "2,3,4,5,6" with 1 = Sunday.
export const runsRegularly = (journey: Journey, date: Date): boolean =>
	(journey.runningDays || "").split(",").map((d) => parseInt(d, 10)).includes(date.getDay() + 1);

// Ticked on the Schedule page: the bus runs on this one date as well.
export const isExtraDate = (bus: BusDates, date: Date): boolean =>
	(bus.extraDates || []).includes(key(date));

// Ticked on the Schedule page: the bus doesn't run on this date, even on a running day.
export const isNotRunningDate = (bus: BusDates, date: Date): boolean =>
	(bus.notRunningDates || []).includes(key(date));

export const runsOnDate = (bus: BusDates, journey: Journey, date: Date): boolean =>
	!isNotRunningDate(bus, date) && (runsRegularly(journey, date) || isExtraDate(bus, date));
