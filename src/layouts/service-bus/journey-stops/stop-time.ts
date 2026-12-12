const TIME = /^(\d{1,2}):(\d{2})\s*(AM|PM)?/i;

/** The stop's time, or "" when it has none. Copied stops have no time yet; older copies were saved as "00.00 AM". */
export const stopTime = (stop?: { time?: string } | null): string => (TIME.test(stop?.time || "") ? stop.time : "");

/** "05:30 PM" -> today at 17:30, for the time picker; now when there is no time. */
export const toDate = (time?: string): Date => {
	const date = new Date();
	const match = TIME.exec(time || "");
	if (!match) return date;
	let hours = parseInt(match[1], 10);
	if (match[3]) hours = (hours % 12) + (match[3].toUpperCase() === "PM" ? 12 : 0);
	date.setHours(hours, parseInt(match[2], 10), 0, 0);
	return date;
};
