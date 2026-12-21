import axios from "axios";
import { BASE_URL } from "../config";

const client = axios.create({ baseURL: BASE_URL, timeout: 20000 });

export type TransactionStatus = "STARTED" | "PENDING" | "PAID" | "FAILED" | "CANCELLED" | "CHARGEDBACK";
// TopUp, TourPayment (amount below 0) or TourRefund.
export type AccountTransaction = { id: string; type: string; amount: number; currency: string; status: TransactionStatus; method?: string; description?: string; createdTime: string };
export type Account = {
	balance: number;
	currency: string;
	transactions: AccountTransaction[];
	// Used for the last top-up.
	email: string;
	topUp: { enabled: boolean; sandbox: boolean; min: number; max: number };
};

const config = (token: string) => ({ headers: { Accept: "application/json", token } });

export const fetchAccount = async (token: string): Promise<Account> => {
	const { data } = await client.get("/accounts/me", config(token));
	if (typeof data?.balance !== "number") throw new Error("Unexpected account response");
	return data;
};

// Returns the page where the card is entered, on PayHere's site.
export const startTopUp = async (token: string, amount: number, email: string): Promise<{ id: string; checkoutUrl: string }> => {
	const { data } = await client.post("/accounts/topups", { amount, email }, config(token));
	if (!data?.checkoutUrl) throw new Error("Unexpected top-up response");
	return data;
};

export const fetchTopUp = async (token: string, id: string): Promise<AccountTransaction> => {
	const { data } = await client.get(`/accounts/topups/${id}`, config(token));
	return data.topUp;
};

// PayHere sends the customer to one of these when done.
export const isPaymentDone = (url: string): boolean => url.startsWith(`${BASE_URL}/accounts/payhere/return`);
export const isPaymentCancelled = (url: string): boolean => url.startsWith(`${BASE_URL}/accounts/payhere/cancel`);

export const formatMoney = (amount: number, currency = "LKR"): string => {
	const [whole, cents] = Math.abs(amount).toFixed(2).split(".");
	return `${amount < 0 ? "-" : ""}${currency} ${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",")}.${cents}`;
};
