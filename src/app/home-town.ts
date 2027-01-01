import axios from "axios";
import { BASE_URL } from "../config";

export type HomeTown = { place: string; latitude: number; longitude: number };

const client = axios.create({ baseURL: BASE_URL, timeout: 30000 });

const homeTownUrl = (mobileNumber: string) => "/users/" + encodeURIComponent(mobileNumber) + "/home_town";
const headersFor = (token: string) => ({ headers: { Accept: "application/json", token } });

/** Reads the signed-in user's home town from the server into the store. Null when none is set or it can't be read. */
export const loadHomeTown = async (appStore: any): Promise<HomeTown | null> => {
	const { mobileNumber, accessToken } = appStore.user;
	if (!mobileNumber || !accessToken) return null;
	try {
		const response = await client.get(homeTownUrl(mobileNumber), headersFor(accessToken));
		if (response.data?.success != "true") return null;
		const town: HomeTown | null = response.data.home_town?.place ? response.data.home_town : null;
		appStore.user.setHomeTown(town);
		return town;
	} catch (err) {
		console.log(err);
		return null;
	}
};

/** Saves the home town, or removes it with null; throws with the server's message when it can't. */
export const saveHomeTown = async (appStore: any, town: HomeTown | null): Promise<HomeTown | null> => {
	let response;
	try {
		response = await client.put(homeTownUrl(appStore.user.mobileNumber), { home_town: town }, headersFor(appStore.user.accessToken));
	} catch (err: any) {
		throw new Error(err?.response?.data?.message || "Please check your connection and try again.");
	}
	if (response.data?.success != "true") throw new Error(response.data?.message || "Please try again.");
	const saved: HomeTown | null = town ? (response.data.home_town || town) : null;
	appStore.user.setHomeTown(saved);
	return saved;
};
