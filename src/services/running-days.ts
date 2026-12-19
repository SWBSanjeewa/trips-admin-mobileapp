import { format } from "date-fns";

type Journey = { runningDays?: string; extraDates?: string[] };

// Running days are stored as "2,3,4,5,6" with 1 = Sunday.
export const runsRegularly = (journey: Journey, date: Date): boolean =>
	(journey.runningDays || "").split(",").map((d) => parseInt(d, 10)).includes(date.getDay() + 1);

// Ticked on the Schedule page: the journey runs on this one date as well.
export const isExtraDate = (journey: Journey, date: Date): boolean =>
	(journey.extraDates || []).includes(format(date, "yyyy-MM-dd"));

export const runsOnDate = (journey: Journey, date: Date): boolean =>
	runsRegularly(journey, date) || isExtraDate(journey, date);
