export type LatLng = { latitude: number; longitude: number };

/** Where a point lies along a line: metres driven from its start, and how far the point is from the line. */
export type RoutePosition = { along: number; off: number };

const R = 6371000;
const RAD = Math.PI / 180;

/** Metres between two points, along the earth. */
export const metresBetween = (a: LatLng, b: LatLng): number => {
	const dLat = (b.latitude - a.latitude) * RAD, dLon = (b.longitude - a.longitude) * RAD;
	const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.latitude * RAD) * Math.cos(b.latitude * RAD) * Math.sin(dLon / 2) ** 2;
	return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
};

/** Metres from the line's start at each of its points. */
export const lengthsAlong = (line: LatLng[]): number[] => {
	const lengths = [0];
	for (let i = 1; i < line.length; i++) lengths.push(lengths[i - 1] + metresBetween(line[i - 1], line[i]));
	return lengths;
};

/**
 * The closest place on the line to the point. Each piece of the line is short enough to be treated as flat,
 * so the point is projected onto it in metres around the piece's middle.
 * When two pieces are about as close (a road passing the same place twice), the earlier one wins.
 */
export const positionAlong = (line: LatLng[], point: LatLng, lengths: number[] = lengthsAlong(line)): RoutePosition => {
	if (line.length === 0) return { along: 0, off: Infinity };
	if (line.length === 1) return { along: 0, off: metresBetween(line[0], point) };
	let best: RoutePosition = { along: 0, off: Infinity };
	for (let i = 1; i < line.length; i++) {
		const a = line[i - 1], b = line[i];
		const cos = Math.cos(((a.latitude + b.latitude) / 2) * RAD);
		const bx = (b.longitude - a.longitude) * RAD * R * cos, by = (b.latitude - a.latitude) * RAD * R;
		const px = (point.longitude - a.longitude) * RAD * R * cos, py = (point.latitude - a.latitude) * RAD * R;
		const piece = bx * bx + by * by;
		const t = piece > 0 ? Math.max(0, Math.min(1, (px * bx + py * by) / piece)) : 0;
		const off = Math.hypot(px - t * bx, py - t * by);
		// "About as close": within 1 m, so the earlier piece keeps it.
		if (off < best.off - 1) best = { along: lengths[i - 1] + t * (lengths[i] - lengths[i - 1]), off };
	}
	return best;
};
