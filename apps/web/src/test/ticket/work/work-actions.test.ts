import { describe, expect, it } from "vitest";
import { PERMISSIONS } from "@/shared/permissions";
import { workMenuEntries } from "@/features/ticket/work/work-actions";

const K = PERMISSIONS.ticketing;
const row = {
    allowed_actions: ["start", "request_info", "resolve", "close", "close_without_response"] as const,
    close_open: false,
    close_allowed_at: new Date("2027-01-18T03:00:00Z"),
    no_response_close_open: false,
    no_response_close_at: new Date("2027-01-18T03:00:00Z"),
};
const holds = (...keys: string[]) => (key: string) => keys.includes(key);

describe("workMenuEntries (D1, D4, S10 AC35)", () => {
    it("lists only the actions that the answer lists and the person holds a key for", () => {
        expect(workMenuEntries({ ...row, allowed_actions: ["start"] }, holds(K.ticketWork))).toEqual([{ action: "start", label: "Mulai Proses" }]);
        expect(workMenuEntries({ ...row, allowed_actions: ["start"] }, holds(K.ticketCloseAssigned))).toEqual([]);
        expect(workMenuEntries({ ...row, allowed_actions: ["edit", "reply"] }, holds(K.ticketWork))).toEqual([]);
    });

    it("accepts either close key for both close entries", () => {
        for (const key of [K.ticketCloseAssigned, K.ticketCloseAll]) {
            expect(workMenuEntries(row, holds(key)).map((entry) => entry.action)).toEqual(["close", "close_without_response"]);
        }
    });

    it("disables a close entry that the server flag refuses, with the moment as text, and reads no browser clock", () => {
        const entries = workMenuEntries(row, holds(K.ticketCloseAll));
        expect(entries).toEqual([
            { action: "close", label: "Tutup Tiket", disabledText: "Dapat ditutup mulai Senin, 18 Jan 2027, 10.00" },
            { action: "close_without_response", label: "Tutup Tanpa Tanggapan", disabledText: "Dapat ditutup mulai Senin, 18 Jan 2027, 10.00" },
        ]);
        const open = workMenuEntries({ ...row, close_open: true, no_response_close_open: true }, holds(K.ticketCloseAll));
        expect(open).toEqual([
            { action: "close", label: "Tutup Tiket" },
            { action: "close_without_response", label: "Tutup Tanpa Tanggapan" },
        ]);
    });

    it("keeps a refused entry disabled without a moment text when the answer names none", () => {
        const [entry] = workMenuEntries({ ...row, allowed_actions: ["close"], close_allowed_at: null }, holds(K.ticketCloseAll));
        expect(entry).toEqual({ action: "close", label: "Tutup Tiket", disabledText: "Belum dapat ditutup" });
    });
});
