import axios from "axios";
import { BASE_URL } from "../config";

const client = axios.create({ baseURL: BASE_URL, timeout: 20000 });

export type TransactionStatus = "STARTED" | "PENDING" | "PAID" | "FAILED" | "CANCELLED" | "CHARGEDBACK";
// BankTransfer, BankTransferReversal or TourPayment (amount below 0), TourRefund, or TopUp (by card, before bank transfers).
export type AccountTransaction = { id: string; type: string; amount: number; currency: string; status: TransactionStatus; method?: string; description?: string; createdTime: string };
export type BankAccount = { bankName: string; branch: string; accountName: string; accountNumber: string };
export type Account = {
	balance: number;
	currency: string;
	transactions: AccountTransaction[];
	// Balances are test money until the server takes real money.
	testMoney: boolean;
	// Where to send money, and the reference to give the transfer. bank is null until the server has its details.
	bankTransfer: { bank: BankAccount | null; reference: string };
};

const config = (token: string) => ({ headers: { Accept: "application/json", token } });

export const fetchAccount = async (token: string): Promise<Account> => {
	const { data } = await client.get("/accounts/me", config(token));
	if (typeof data?.balance !== "number") throw new Error("Unexpected account response");
	return data;
};

export const formatMoney = (amount: number, currency = "LKR"): string => {
	const [whole, cents] = Math.abs(amount).toFixed(2).split(".");
	return `${amount < 0 ? "-" : ""}${currency} ${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",")}.${cents}`;
};

// ---------- Admins: crediting bank transfers ----------

export type AccountUser = { userId: string; name: string; mobileNumber: string; balance: number };
export type Credit = {
	id: string; userId: string; name: string; mobileNumber: string; amount: number; currency: string;
	bankReference: string; note: string; creditedBy: string; createdTime: string; reversed: boolean;
};

export const findAccountUsers = async (token: string, search: string): Promise<AccountUser[]> => {
	const { data } = await client.get("/accounts/admin/users", { ...config(token), params: { search } });
	return data.users;
};

export const fetchCredits = async (token: string): Promise<Credit[]> => {
	const { data } = await client.get("/accounts/admin/credits", config(token));
	return data.credits;
};

// The same id can be sent again safely: it is credited once.
export const creditBankTransfer = async (token: string, credit: { id: string; userId: string; amount: number; bankReference: string; note: string; allowDuplicate?: boolean }): Promise<{ credit: Credit; balance: number }> => {
	const { data } = await client.post("/accounts/admin/credits", credit, config(token));
	return data;
};

export const reverseCredit = async (token: string, id: string): Promise<void> => {
	await client.post(`/accounts/admin/credits/${id}/reverse`, {}, config(token));
};

// For a new credit; unique enough to tell two credits apart.
export const newCreditId = (): string => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
