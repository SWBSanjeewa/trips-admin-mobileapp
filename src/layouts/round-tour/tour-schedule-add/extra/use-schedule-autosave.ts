import { useEffect, useRef, useState } from "react";
import { Alert } from "react-native";
import { reaction } from "mobx";
import { applySnapshot, getSnapshot } from "mobx-state-tree";
import { useStore } from "mobx-store-provider";
import axios from "axios";

import AppStore from "../../../../store/AppStore";
import { BASE_URL } from "../../../../config";
import { scheduleTimesProblem } from "../../../../app/schedule-format";

const client = axios.create({ baseURL: BASE_URL, timeout: 30000 });

export type ScheduleDeadline = "bookingStartTime" | "bookingConfirmStartTime" | "tourConfirmEndTime";
export type SchedulePart = ScheduleDeadline | "startDate" | "startTime" | "noOfDays" | "seats" | "price" | "comfortClass" | "tags" | "remarks";
export type SaveState = "saving" | "saved" | "failed";

type PartInfo = {
	label: string;
	// The fields of the schedule it saves.
	read: (schedule: any) => any;
	// How long to wait for more changes before saving.
	delay: number;
	// Typed text also saves when its field is left, and stays in the form when it can't be saved.
	typed?: boolean;
};

const PARTS: Record<SchedulePart, PartInfo> = {
	startDate: { label: "date", read: (s) => ({ startDate: s.startDate }), delay: 0 },
	startTime: { label: "time", read: (s) => ({ startTime: s.startTime }), delay: 0 },
	bookingStartTime: { label: "booking start", read: (s) => ({ bookingStartTime: s.bookingStartTime }), delay: 0 },
	bookingConfirmStartTime: { label: "booking confirmation start", read: (s) => ({ bookingConfirmStartTime: s.bookingConfirmStartTime }), delay: 0 },
	tourConfirmEndTime: { label: "tour confirmation end", read: (s) => ({ tourConfirmEndTime: s.tourConfirmEndTime }), delay: 0 },
	noOfDays: { label: "duration", read: (s) => ({ noOfDays: s.noOfDays }), delay: 700 },
	seats: {
		label: "seats",
		read: (s) => ({ vehicleSeatLayoutId: s.vehicleSeatLayoutId, minimumSeats: s.minimumSeats, maximumSeats: s.maximumSeats }),
		delay: 700,
	},
	price: { label: "price", read: (s) => ({ price: s.price }), delay: 1000, typed: true },
	comfortClass: { label: "comfort class", read: (s) => ({ comfortClass: s.comfortClass }), delay: 300 },
	tags: { label: "tags", read: (s) => ({ tags: [...s.tags] }), delay: 700 },
	remarks: { label: "remarks", read: (s) => ({ remarks: s.remarks.trim() }), delay: 1000, typed: true },
};
// Why these times can't be saved, or "". A departure may still be corrected after the tour has left.
const timesProblem = (part: SchedulePart, schedule: any): string => {
	if (part === "startDate" || part === "startTime") return scheduleTimesProblem(schedule, { changed: ["departure"] });
	if (part === "bookingStartTime" || part === "bookingConfirmStartTime" || part === "tourConfirmEndTime") {
		return scheduleTimesProblem(schedule, { changed: [part], future: [part] });
	}
	return "";
};
const PART_KEYS = Object.keys(PARTS) as SchedulePart[];

const errorMessage = (err: any): string =>
	err?.response ? err.response.data?.message || `The server returned an error (${err.response.status}).`
		: err?.request ? "Please check your connection and try again."
		: err?.message || "Please try again.";

type Options = {
	onSaved?: (part: SchedulePart) => void;
	// The form shows the saved values of this part again.
	onReverted?: (part: SchedulePart) => void;
};

/**
 * Edit Schedule: saves each part of the form on its own endpoint (PUT /tourSchedules/:id/...) as it changes.
 * The form works on appStore.tourSchedule, which must hold the schedule when the page opens. No id: does nothing.
 */
export const useScheduleAutosave = (id: string, options: Options = {}) => {
	const appStore = useStore(AppStore);
	const form: any = appStore.tourSchedule;
	const latestOptions = useRef(options);
	latestOptions.current = options;

	const [states, setStates] = useState<Partial<Record<SchedulePart, SaveState>>>({});
	// What the server last accepted, per part.
	const [synced] = useState<Record<string, any>>(() => Object.fromEntries(PART_KEYS.map((part) => [part, PARTS[part].read(form)])));
	const timers = useRef<Partial<Record<SchedulePart, ReturnType<typeof setTimeout>>>>({});
	const running = useRef<Partial<Record<SchedulePart, boolean>>>({});
	const again = useRef<Partial<Record<SchedulePart, boolean>>>({});
	// Set when the page closes: the store's form may hold another schedule after that.
	const closedWith = useRef<any>(null);

	const setSaveState = (part: SchedulePart, state?: SaveState) => {
		setStates((prev) => ({ ...prev, [part]: state }));
		if (state === "saved") {
			setTimeout(() => setStates((prev) => (prev[part] === "saved" ? { ...prev, [part]: undefined } : prev)), 1800);
		}
	};

	const put = async (part: SchedulePart, fields: any) => {
		let path: string = part;
		let body = fields;
		if (part === "seats") {
			const { vehicleSeatLayoutId, ...seats } = fields;
			if (vehicleSeatLayoutId !== synced.seats.vehicleSeatLayoutId) path = "seatLayout";
			else body = seats;
		}
		const { data } = await client.put(`/tourSchedules/${id}/${path}`, body, {
			headers: { Accept: "application/json", token: appStore.user.accessToken },
		});
		if (data?.success !== "true") throw new Error(data?.message || "The server refused the change.");
		return data;
	};

	const save = async (part: SchedulePart): Promise<void> => {
		clearTimeout(timers.current[part]);
		if (!id) return;
		if (running.current[part]) {
			again.current[part] = true;
			return;
		}
		running.current[part] = true;
		try {
			do {
				again.current[part] = false;
				const fields = PARTS[part].read(closedWith.current || form);
				if (JSON.stringify(fields) === JSON.stringify(synced[part])) {
					// A change that failed to save was undone by hand.
					setStates((prev) => (prev[part] === "failed" ? { ...prev, [part]: undefined } : prev));
					continue;
				}
				setSaveState(part, "saving");
				try {
					const problem = timesProblem(part, closedWith.current || form);
					if (problem) throw new Error(problem);
					const data = await put(part, fields);
					synced[part] = fields;
					// The details page and the lists show this one.
					appStore.tourSchedules.updateTourScheduleFields(id, fields);
					// Fewer minimum seats can move the schedule to Booking Confirmation.
					if (data.status) appStore.tourSchedules.setTourScheduleStatus(id, data.status);
					setSaveState(part, "saved");
					latestOptions.current.onSaved?.(part);
				} catch (err: any) {
					console.log(err);
					// Changed again meanwhile: try with the newer value.
					if (again.current[part]) continue;
					const typed = PARTS[part].typed;
					if (!closedWith.current && !typed) {
						applySnapshot(form, { ...(getSnapshot(form) as any), ...synced[part] });
						latestOptions.current.onReverted?.(part);
					}
					// Typed text stays in the form, to save again.
					setSaveState(part, typed ? "failed" : undefined);
					Alert.alert(`The ${PARTS[part].label} ${part === "seats" || part === "tags" || part === "remarks" ? "weren't" : "wasn't"} saved`, errorMessage(err));
				}
			} while (again.current[part]);
		} finally {
			running.current[part] = false;
		}
	};

	useEffect(() => {
		if (!id) return;
		// A live reload runs this again while the page stays open.
		closedWith.current = null;
		const stops = PART_KEYS.map((part) => reaction(
			() => JSON.stringify(PARTS[part].read(form)),
			() => {
				clearTimeout(timers.current[part]);
				timers.current[part] = setTimeout(() => save(part), PARTS[part].delay);
			},
		));
		return () => {
			stops.forEach((stop) => stop());
			// Leaving: save what is still waiting.
			closedWith.current = getSnapshot(form);
			PART_KEYS.forEach(save);
		};
	}, []);

	return { states, save };
};
