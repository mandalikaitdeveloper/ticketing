import { describe, expect, it } from "vitest";
import { PERMISSIONS } from "@/shared/permissions";
import { backTarget, workHeaderEntries, workMenuEntries, type WorkMenuRow } from "@/features/ticket/work/work-actions";

const K = PERMISSIONS.ticketing;
const row: WorkMenuRow = {
    allowed_actions: ["start", "request_info", "resolve", "close", "close_without_response"],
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

const allKeys = holds(K.ticketWork, K.ticketCloseAssigned, K.ticketReopenOwn);
const header = (overrides: Partial<typeof row>) => workHeaderEntries({ ...row, ...overrides }, allKeys);

describe("workHeaderEntries (ui.md → Ticket detail header)", () => {
    it("puts 'Mulai Proses' first and primary for a new ticket (AC10)", () => {
        expect(header({ allowed_actions: ["start"] })).toEqual([{ kind: "start", label: "Mulai Proses", primary: true }]);
    });

    it("gives in_progress 'Tandai Selesai' as the primary and 'Minta Info' as the second action (AC16, AC19)", () => {
        expect(header({ allowed_actions: ["request_info", "resolve"] })).toEqual([
            { kind: "resolve", label: "Tandai Selesai", primary: true },
            { kind: "request_info", label: "Minta Info", primary: false },
        ]);
    });

    it("gives the worker no primary action in waiting_requester, only the outline close (S10)", () => {
        expect(header({ allowed_actions: ["close_without_response"], no_response_close_open: true })).toEqual([
            { kind: "close_without_response", label: "Tutup Tanpa Tanggapan", primary: false },
        ]);
        const [entry] = header({ allowed_actions: ["close_without_response"] });
        expect(entry).toMatchObject({ disabledText: "Dapat ditutup mulai Senin, 18 Jan 2027, 10.00" });
    });

    it("keeps 'Tutup Tiket' primary, and disabled with its text while the server flag is false (AC47, AC51, AC55)", () => {
        expect(header({ allowed_actions: ["close"] })).toEqual([
            { kind: "close", label: "Tutup Tiket", primary: true, disabledText: "Dapat ditutup mulai Senin, 18 Jan 2027, 10.00" },
        ]);
        expect(header({ allowed_actions: ["close"], close_open: true })).toEqual([{ kind: "close", label: "Tutup Tiket", primary: true }]);
    });

    it("shows 'Masih Bermasalah' to the Requester by the reopen key (AC21)", () => {
        expect(header({ allowed_actions: ["reopen", "reply"] })).toEqual([{ kind: "reopen", label: "Masih Bermasalah", primary: true }]);
        expect(workHeaderEntries({ ...row, allowed_actions: ["reopen"] }, holds(K.ticketWork))).toEqual([]);
    });

    it("keeps only the first primary for a resolved ticket with reopen and close permissions", () => {
        const entries = workHeaderEntries({ ...row, allowed_actions: ["reopen", "close"], close_open: true },
            holds(K.ticketReopenOwn, K.ticketCloseAssigned));
        expect(entries.filter((entry) => entry.primary).map((entry) => entry.kind)).toEqual(["reopen"]);
        expect(entries.map((entry) => entry.kind)).toEqual(["reopen", "close"]);
    });

    it("lists nothing for a key the person does not hold or an action the answer does not list", () => {
        expect(workHeaderEntries({ ...row, allowed_actions: ["start", "close"] }, holds())).toEqual([]);
        expect(header({ allowed_actions: ["edit", "cancel", "reply"] })).toEqual([]);
    });
});

describe("backTarget", () => {
    it("sends read-all to the queue, read-assigned without read-own to the worklist, the rest to Tiket Saya", () => {
        expect(backTarget(holds(K.ticketReadAll, K.ticketReadAssigned))).toBe("assignment");
        expect(backTarget(holds(K.ticketReadAssigned))).toBe("worklist");
        expect(backTarget(holds(K.ticketReadAssigned, K.ticketReadOwn))).toBe("mine");
        expect(backTarget(holds(K.ticketReadAssigned, K.ticketReadOwn), "pic")).toBe("worklist");
        // AC95: a helper holds the same two keys and gets the IT view, although the answer lists no work action.
        expect(backTarget(holds(K.ticketReadAssigned, K.ticketReadOwn), "helper")).toBe("worklist");
        expect(backTarget(holds(K.ticketReadAssigned, K.ticketReadOwn), "requester")).toBe("mine");
        expect(backTarget(holds(K.ticketReadAssigned, K.ticketReadOwn), "none")).toBe("mine");
        expect(backTarget(holds(K.ticketReadOwn))).toBe("mine");
    });
});
