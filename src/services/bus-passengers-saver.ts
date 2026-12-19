// Edit Bus is the only page that sends a bus's passenger list to the server. It stays open under the
// passenger pages and registers here, so they can save through it and wait for the server's answer.

export type PassengersChange = (passengers: any[]) => any[];
// Rejects with a message to show when the change wasn't saved; the store is then left as it was.
type Saver = (change: PassengersChange) => Promise<void>;

let current: { busId: string; save: Saver } | undefined;

export const registerPassengersSaver = (busId: string, save: Saver): (() => void) => {
	const entry = { busId, save };
	current = entry;
	return () => {
		if (current === entry) current = undefined;
	};
};

// Undefined for a bus that isn't on the server yet (Add Bus): its passengers are saved with the bus.
export const getPassengersSaver = (busId: string): Saver | undefined =>
	busId && current?.busId === busId ? current.save : undefined;
