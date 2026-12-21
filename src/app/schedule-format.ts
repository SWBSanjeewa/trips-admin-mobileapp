// Shared display helpers for tour schedules (list card and details screen).
import { addDays, format } from "date-fns";

export type ComfortClassStyle = { fg: string; bg: string; border: string; icon: any };

// Colour per comfort tier: gold for top, indigo for mid, grey for standard.
export const getComfortClassStyle = (comfortClass: string): ComfortClassStyle => {
	switch (comfortClass) {
		case "Super Luxury": return { fg: "#92400E", bg: "#FEF3C7", border: "#FCD34D", icon: "workspace-premium" };
		case "Luxury": return { fg: "#4338CA", bg: "#EEF2FF", border: "#C7D2FE", icon: "star" };
		default: return { fg: "#4B5563", bg: "#F3F4F6", border: "#E5E7EB", icon: "directions-bus" };
	}
};

// Whole rupees with thousands separators, e.g. 125000 -> "125,000".
export const formatAmount = (amount: number): string =>
	Math.round(amount).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");

// Per-seat price: lowest when full (total / max), highest at the minimum to run (total / min).
export const getPerSeatText = (totalPrice: number, minSeats: number, maxSeats: number): string => {
	if (!(totalPrice > 0 && maxSeats > 0)) return "—";
	if (minSeats > 0 && minSeats < maxSeats) {
		return `${formatAmount(totalPrice / maxSeats)} – ${formatAmount(totalPrice / minSeats)}`;
	}
	return formatAmount(totalPrice / maxSeats);
};

export const getSeatsText = (minSeats: number, maxSeats: number): string => {
	if (!(maxSeats > 0)) return "—";
	return minSeats > 0 ? `${minSeats}–${maxSeats}` : `Up to ${maxSeats}`;
};

// The seat numbers of a booking; none when it was made without choosing a seat.
export const bookingSeats = (booking: any): number[] => [...(booking?.seatNumbers || [])];

// A booking without seat numbers still takes one seat.
export const countBookedSeats = (bookings?: any[] | null): number =>
	(bookings || []).reduce((sum: number, b: any) => sum + Math.max(bookingSeats(b).length, 1), 0);

// Made by or for the person with this mobile number.
export const isBookingOf = (booking: any, mobileNumber: string): boolean =>
	!!mobileNumber && (booking?.mobileNumber === mobileNumber || booking?.bookedBy === mobileNumber);

// Bookings from a server that doesn't send a status yet only have the time they were confirmed.
export const isConfirmed = (booking: any): boolean =>
	booking?.status ? booking.status === "CONFIRMED" : !!booking?.confirmedTime;

export type PassengerBookings = { key: string; name: string; mobileNumber: string; bookings: any[]; seats: number[]; seatCount: number };

// Everything one person booked together, in order of their first seat; those without seat numbers come last.
export const groupBookings = (bookings: any[]): PassengerBookings[] => {
	const groups = new Map<string, any[]>();
	bookings.forEach((b) => {
		const key = b.mobileNumber || b.id;
		groups.set(key, [...(groups.get(key) || []), b]);
	});
	return [...groups]
		.map(([key, list]) => ({
			key,
			name: list.find((b) => b.name)?.name || "",
			mobileNumber: list[0].mobileNumber || "",
			bookings: list,
			seats: list.flatMap(bookingSeats).sort((a, b) => a - b),
			seatCount: countBookedSeats(list),
		}))
		.sort((a, b) => (a.seats[0] ?? 100000) - (b.seats[0] ?? 100000));
};

// Done once the last day has passed, whatever its status. Without a valid date it isn't done.
export const isScheduleDone = (schedule: { startDate?: string; noOfDays?: string }, now: Date = new Date()): boolean => {
	const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(schedule.startDate || "");
	if (!match) return false;
	const start = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
	const lastDay = addDays(start, Math.max(Number(schedule.noOfDays) || 1, 1) - 1);
	return format(lastDay, "yyyy-MM-dd") < format(now, "yyyy-MM-dd");
};

// The Upcoming list (soonest first) or the Done list (latest first).
export const schedulesFor = <T extends { startDate?: string; startTime?: string; noOfDays?: string }>(schedules: T[], done: boolean, now?: Date): T[] => {
	const when = (s: T) => `${s.startDate} ${s.startTime}`;
	return schedules
		.filter((s) => isScheduleDone(s, now) === done)
		.sort((a, b) => (done ? when(b).localeCompare(when(a)) : when(a).localeCompare(when(b))));
};

// Lifecycle of a tour schedule, in order. Cancelled is a separate exit, not a step.
export type ScheduleStatusStyle = { key: string; label: string; description: string; fg: string; bg: string; border: string; icon: any };

export const SCHEDULE_STATUSES: ScheduleStatusStyle[] = [
	{ key: "Tour Planned", label: "Tour Planned", description: "Not open for booking yet", fg: "#4338CA", bg: "#EEF2FF", border: "#C7D2FE", icon: "edit-calendar" },
	{ key: "Booking Start", label: "Booking Start", description: "Accepting bookings", fg: "#047857", bg: "#ECFDF5", border: "#A7F3D0", icon: "event-available" },
	{ key: "Booking Confirmation", label: "Booking Confirmation", description: "Confirming bookings and collecting payments", fg: "#B45309", bg: "#FFFBEB", border: "#FDE68A", icon: "payments" },
	{ key: "Tour Confirmation", label: "Tour Confirmation", description: "The tour is confirmed and will run", fg: "#0E7490", bg: "#ECFEFF", border: "#A5F3FC", icon: "verified" },
	{ key: "Tour Start", label: "Tour Start", description: "Tour is running", fg: "#6D28D9", bg: "#F5F3FF", border: "#DDD6FE", icon: "directions-bus" },
	{ key: "Tour Completed", label: "Tour Completed", description: "Tour finished", fg: "#1F2937", bg: "#F3F4F6", border: "#D1D5DB", icon: "flag" },
];

export const CANCELLED_STATUS: ScheduleStatusStyle =
	{ key: "Cancelled", label: "Cancelled", description: "Tour called off", fg: "#B91C1C", bg: "#FEF2F2", border: "#FECACA", icon: "cancel" };

export const DEFAULT_SCHEDULE_STATUS = "Tour Planned";

// A schedule without a known status is at Tour Planned.
export const normalizeScheduleStatus = (status?: string | null): string => {
	if (status === CANCELLED_STATUS.key) return status;
	return SCHEDULE_STATUSES.some(s => s.key === status) ? (status as string) : DEFAULT_SCHEDULE_STATUS;
};

export const getScheduleStatus = (status: string): ScheduleStatusStyle => {
	const current = normalizeScheduleStatus(status);
	return SCHEDULE_STATUSES.find(s => s.key === current) || CANCELLED_STATUS;
};

type BookingTimes = { status?: string; bookingStartTime?: string };

// The status right now: Tour Planned becomes Booking Start at bookingStartTime. The server does the same.
export const scheduleStatusNow = (schedule: BookingTimes, now: Date = new Date()): string => {
	const status = normalizeScheduleStatus(schedule.status);
	return status === "Tour Planned" && !!schedule.bookingStartTime && schedule.bookingStartTime <= format(now, "yyyy-MM-dd'T'HH:mm")
		? "Booking Start" : status;
};

// When a planned tour opens for booking by itself, e.g. "Sat, 26 Dec 2026, 8:00 AM"; "" when it won't.
export const bookingOpensAt = (schedule: BookingTimes, now: Date = new Date()): string => {
	const time = schedule.bookingStartTime || "";
	return normalizeScheduleStatus(schedule.status) === "Tour Planned" && time > format(now, "yyyy-MM-dd'T'HH:mm")
		? format(new Date(time), "EEE, d MMM yyyy, h:mm a") : "";
};

// The stage after the given one, or null once Tour Completed or Cancelled.
export const getNextScheduleStatus = (status: string): ScheduleStatusStyle | null => {
	const current = getScheduleStatus(status);
	if (current.key === CANCELLED_STATUS.key) return null;
	const index = SCHEDULE_STATUSES.findIndex(s => s.key === current.key);
	return SCHEDULE_STATUSES[index + 1] || null;
};

// A tour can be cancelled any time before it starts running.
export const canCancelSchedule = (status: string): boolean =>
	["Tour Planned", "Booking Start", "Booking Confirmation", "Tour Confirmation"].includes(getScheduleStatus(status).key);

// Seats can be booked from Booking Start until the tour starts.
export const canBookSchedule = (status: string): boolean =>
	["Booking Start", "Booking Confirmation", "Tour Confirmation"].includes(getScheduleStatus(status).key);

export type ScheduleTimes = { startDate?: string; startTime?: string; bookingStartTime?: string; bookingConfirmStartTime?: string; tourConfirmEndTime?: string };
type ScheduleTimeKey = "bookingStartTime" | "bookingConfirmStartTime" | "tourConfirmEndTime" | "departure";

/**
 * Checks: now < booking starts < booking confirmation starts < tour confirmation ends < departure.
 * The server checks the same (helpers/scheduleTimes.js). Times that aren't set are skipped.
 * Returns what is wrong, or "". With `changed`, only looks at those; `future` lists those that must be later than now.
 */
export const scheduleTimesProblem = (
	schedule: ScheduleTimes,
	{ changed, future = [], now = new Date() }: { changed?: ScheduleTimeKey[]; future?: ScheduleTimeKey[]; now?: Date } = {},
): string => {
	const { startDate, startTime } = schedule;
	const all: { key: ScheduleTimeKey; label: string; value?: string }[] = [
		{ key: "bookingStartTime", label: "Booking start", value: schedule.bookingStartTime },
		{ key: "bookingConfirmStartTime", label: "Booking confirmation start", value: schedule.bookingConfirmStartTime },
		{ key: "tourConfirmEndTime", label: "Tour confirmation end", value: schedule.tourConfirmEndTime },
		{ key: "departure", label: "Departure", value: startDate && startTime ? `${startDate}T${startTime}` : "" },
	];
	const steps = all.filter((step) => step.value);
	const nowText = format(now, "yyyy-MM-dd'T'HH:mm");
	const past = steps.find((step) => future.includes(step.key) && step.value! <= nowText);
	if (past) return `${past.label} must be later than now.`;
	for (let i = 0; i < steps.length; i++) {
		for (let j = i + 1; j < steps.length; j++) {
			const relevant = !changed || changed.includes(steps[i].key) || changed.includes(steps[j].key);
			if (relevant && steps[i].value! >= steps[j].value!) return `${steps[i].label} must be before ${steps[j].label.toLowerCase()}.`;
		}
	}
	return "";
};
