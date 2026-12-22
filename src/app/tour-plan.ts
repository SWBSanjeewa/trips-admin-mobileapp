import axios from "axios";
import { format } from "date-fns/format";
import { addDays } from "date-fns/addDays";
import { BASE_URL } from "../config";

// One thing in a tour schedule's plan, as the server keeps it.
export type PlanItem = {
	id: string;
	kind: string;
	day: number;            // 1 is the first day
	time: string;           // "13:30", or ""
	endTime?: string;       // "14:30" when it is between two times, else ""
	durationMinutes: number;// 0 when not set
	title: string;
	place: string;
	latitude: string;
	longitude: string;
	note: string;
};

// The same kinds as the server's helpers/tourPlan.js, with how each is shown.
export const PLAN_KINDS: { kind: string; icon: any; color: string; bg: string }[] = [
	{ kind: "Start", icon: "flag", color: "#047857", bg: "#D1FAE5" },
	{ kind: "Visit", icon: "place", color: "#4F46E5", bg: "#EEF2FF" },
	{ kind: "Breakfast", icon: "free-breakfast", color: "#B45309", bg: "#FEF3C7" },
	{ kind: "Lunch", icon: "restaurant", color: "#B45309", bg: "#FEF3C7" },
	{ kind: "Tea", icon: "local-cafe", color: "#92400E", bg: "#FDE68A" },
	{ kind: "Dinner", icon: "dinner-dining", color: "#B45309", bg: "#FEF3C7" },
	{ kind: "Activity", icon: "hiking", color: "#0E7490", bg: "#CFFAFE" },
	{ kind: "Night stay", icon: "hotel", color: "#6D28D9", bg: "#EDE9FE" },
	{ kind: "End", icon: "sports-score", color: "#DC2626", bg: "#FEE2E2" },
];
export const planKindOf = (kind: string) => PLAN_KINDS.find((k) => k.kind === kind) || PLAN_KINDS[1];

export const formatPlanTime = (time: string): string => {
	const match = /^(\d{2}):(\d{2})$/.exec(time || "");
	if (!match) return "";
	// Today, not an old date: Sri Lanka's clock was half an hour different before 2006.
	const date = new Date();
	date.setHours(Number(match[1]), Number(match[2]), 0, 0);
	return format(date, "h:mm a");
};

// "12:30 PM – 1:30 PM" when between two times, else the one time.
export const formatPlanTimes = (item: { time: string; endTime?: string }): string =>
	[formatPlanTime(item.time), formatPlanTime(item.endTime || "")].filter(Boolean).join(" – ");

export const formatDuration = (minutes: number): string => {
	if (!minutes) return "";
	const h = Math.floor(minutes / 60), m = minutes % 60;
	return [h ? `${h} h` : "", m ? `${m} min` : ""].filter(Boolean).join(" ");
};

// "Day 2 · Sun, 1 Jan" from the schedule's start date.
export const dayLabel = (startDate: string, day: number): string => {
	const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(startDate || "");
	if (!match) return `Day ${day}`;
	const date = addDays(new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])), day - 1);
	return `Day ${day} · ${format(date, "EEE, d MMM")}`;
};

export const planTitleOf = (item: PlanItem): string => item.title || (item.place && item.kind === "Visit" ? item.place : item.kind);

// Saves the whole plan; returns the plan as the server saved it (sorted, with ids).
export const saveTourPlan = async (scheduleId: string, plan: PlanItem[], token: string): Promise<PlanItem[]> => {
	const { data } = await axios.put(`${BASE_URL}/tourSchedules/${scheduleId}/tourPlan`, { tourPlan: plan }, {
		headers: { Accept: "application/json", token }, timeout: 20000,
	});
	if (data?.success !== "true" || !Array.isArray(data.tourPlan)) throw new Error(data?.message || "The server refused the change");
	return data.tourPlan;
};

export const planErrorMessage = (err: any): string =>
	err?.response?.data?.message || err?.message || "Please check your connection and try again.";
