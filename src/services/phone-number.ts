// Users are registered with their country code ("+94771234567"), but a number may be typed as
// "077 123 4567" or "0094771234567". Same rules as fullNumber in the backend's helpers/busPeople.js.
export const fullNumber = (number?: string | null, countryCode?: string | null): string => {
	const digits = (number || "").replace(/[^+\d]/g, "");
	if (!digits || digits.startsWith("+")) return digits;
	if (digits.startsWith("00")) return "+" + digits.slice(2);
	const code = (countryCode || "").replace(/\D/g, "");
	if (!code) return digits;
	return digits.startsWith(code) && digits.length >= code.length + 8 ? "+" + digits : "+" + code + digits.replace(/^0/, "");
};
