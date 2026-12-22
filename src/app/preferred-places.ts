import axios from "axios";
import { BASE_URL } from "../config";

// A tour's preferred location to stay, eat or visit, as the server keeps it.
export type PreferredPlace = {
	id: string;
	name: string;
	place: string;            // the name the map gave it
	latitude: string;
	longitude: string;
	note: string;
	comfortClasses: string[]; // the comfort classes it suits
	tags: string[];           // from PLACE_TAGS
};

// The same tags as the server's helpers/preferredPlaces.js, with how each is shown.
export const PLACE_TAGS: { tag: string; icon: any; color: string; bg: string }[] = [
	{ tag: "Night stay", icon: "hotel", color: "#6D28D9", bg: "#EDE9FE" },
	{ tag: "Breakfast", icon: "free-breakfast", color: "#B45309", bg: "#FEF3C7" },
	{ tag: "Lunch", icon: "restaurant", color: "#B45309", bg: "#FEF3C7" },
	{ tag: "Dinner", icon: "dinner-dining", color: "#B45309", bg: "#FEF3C7" },
	{ tag: "Activity", icon: "hiking", color: "#0E7490", bg: "#CFFAFE" },
];
export const placeTagOf = (tag: string) => PLACE_TAGS.find((t) => t.tag === tag) || PLACE_TAGS[0];

export const placeNameOf = (p: PreferredPlace): string => p.name || p.place || "Unnamed location";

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
