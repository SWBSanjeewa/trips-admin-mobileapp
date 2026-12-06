// Shared display helpers for tour schedules (list card and details screen).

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
