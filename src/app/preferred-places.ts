import axios from "axios";
import { BASE_URL } from "../config";

// A tour's preferred place to stay or eat for one comfort class, as the server keeps it.
export type PreferredPlace = {
	id: string;
	kind: string;          // one of PLACE_KINDS
	comfortClass: string;
	name: string;
	place: string;         // the name the map gave it
	latitude: string;
	longitude: string;
	note: string;
};

// The same kinds as the server's helpers/preferredPlaces.js, with how each is shown.
export const PLACE_KINDS: { kind: string; section: string; title: string; icon: any }[] = [
	{ kind: "Night stay", section: "PREFERRED NIGHT STAY", title: "Night Stay", icon: "hotel" },
	{ kind: "Breakfast", section: "PREFERRED BREAKFAST LOCATION", title: "Breakfast", icon: "free-breakfast" },
	{ kind: "Lunch", section: "PREFERRED LUNCH LOCATION", title: "Lunch", icon: "restaurant" },
];
export const placeKindOf = (kind: string) => PLACE_KINDS.find((k) => k.kind === kind) || PLACE_KINDS[0];

export const placeNameOf = (p: PreferredPlace): string => p.name || p.place || "Unnamed place";

export const newPlaceId = (): string => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

// Saves the whole list in its order.
export const savePreferredPlaces = async (tourId: string, places: PreferredPlace[], token: string): Promise<void> => {
	const { data } = await axios.put(`${BASE_URL}/tours/${tourId}/preferredPlaces`, { preferredPlaces: places }, {
		headers: { Accept: "application/json", token }, timeout: 20000,
	});
	if (data?.success !== "true") throw new Error(data?.message || "The server refused the change");
};

export const placeErrorMessage = (err: any): string =>
	err?.response?.data?.message || err?.message || "Please check your connection and try again.";
