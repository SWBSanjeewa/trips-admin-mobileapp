// Number of bookable passenger seats in a vehicle seat layout.
// Mirrors the seat numbering in src/components/bus-seat/index.tsx:
//  - front row: driver plus an optional passenger seat
//  - every other row: left + right columns
//  - the aisle becomes a seat on the last row, and on the rows above it
//    when foldable seats are configured
// Door and empty seats take a seat number but cannot be booked, so they are excluded.
export const getSeatLayoutCapacity = (layout: any): number => {
	if (!layout) return 0;
	const rows = Number(layout.noOfRows) || 0;
	const columns = (Number(layout.noOfColumnsLeft) || 0) + (Number(layout.noOfColumnsRight) || 0);
	const foldable = Number(layout.noOfFoldableSeats) || 0;
	const hasFrontSeat = String(layout.hasFrontRowPassengerSeat).toLowerCase() === "true";
	if (rows <= 0 || columns <= 0) return 0;

	const passengerRows = rows - 1;
	let aisleSeats = 0;
	if (passengerRows > 0) {
		aisleSeats = foldable > 0 && foldable < passengerRows ? foldable + 1 : 1;
	}
	const numbered = (hasFrontSeat ? 1 : 0) + passengerRows * columns + aisleSeats;

	const unavailable = new Set(
		[...(layout.doorSeatNumbers || []), ...(layout.emptySeatNumbers || [])]
			.map(Number)
			.filter(n => n >= 1 && n <= numbered)
	);
	return numbered - unavailable.size;
};
