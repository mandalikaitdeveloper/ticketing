import { describe, expect, it } from "vitest";
import { changedHelpers, changedStart, changedTarget, targetOrderError, withoutPerson } from "@/features/ticket/assignment-form.schema";

// Helpers of the three dialogs (AC98, AC99). Reassign and change-priority send the list only when it changed.
describe("changedHelpers: what the helper list sends", () => {
    it("the same list sends nothing, in any order", () => {
        expect(changedHelpers(["a", "b"], ["b", "a"])).toBeUndefined();
        expect(changedHelpers([], [])).toBeUndefined();
    });

    it("an added, removed, or replaced helper sends the whole new list", () => {
        expect(changedHelpers(["a", "b"], ["a"])).toEqual(["a", "b"]);
        expect(changedHelpers(["a"], ["a", "b"])).toEqual(["a"]);
        expect(changedHelpers(["a", "c"], ["a", "b"])).toEqual(["a", "c"]);
    });

    it("AC98: removing the last helper sends an empty list", () => {
        expect(changedHelpers([], ["a"])).toEqual([]);
    });

    it("compares ids without regard to case", () => {
        expect(changedHelpers(["A"], ["a"])).toBeUndefined();
    });

    it("a next list with a duplicate of a saved id is a change, not the same list", () => {
        expect(changedHelpers(["a", "a"], ["a", "b"])).toEqual(["a", "a"]);
        expect(changedHelpers(["A", "a"], ["a", "b"])).toEqual(["A", "a"]);
    });
});

describe("withoutPerson: a person chosen as PIC leaves the helpers", () => {
    it("drops the PIC and keeps the others in order", () => {
        expect(withoutPerson(["a", "b", "c"], "b")).toEqual(["a", "c"]);
    });

    it("keeps the list when the PIC is not in it", () => {
        expect(withoutPerson(["a"], "z")).toEqual(["a"]);
    });
});

// Review of N5: the message of a bad target went on Tanggal Selesai even when the time was the bad part (DS-O04: the
// message sits at the field and says how to fix it). `changedTarget` names the field that failed.
const none = { target_date: "", target_time: "" };

describe("changedTarget names the field of its error", () => {
    it("a bad time: the error is for Jam Selesai", () => {
        expect(changedTarget({ target_date: "2099-12-16", target_time: "99:99" }, none, false))
            .toEqual({ error: "Isi jam selesai yang valid.", field: "target_time" });
    });

    it("a bad date: the error is for Tanggal Selesai", () => {
        expect(changedTarget({ target_date: "16-12-2099", target_time: "19:30" }, none, false))
            .toEqual({ error: "Isi tanggal selesai yang valid.", field: "target_date" });
    });

    it("a date that does not exist: the error is for Tanggal Selesai", () => {
        expect(changedTarget({ target_date: "2099-02-31", target_time: "19:30" }, none, false))
            .toEqual({ error: "Isi tanggal selesai yang valid.", field: "target_date" });
    });

    it("a target in the past: the error is for Tanggal Selesai", () => {
        expect(changedTarget({ target_date: "2000-01-01", target_time: "10:00" }, none, false))
            .toEqual({ error: "Target selesai harus lebih dari waktu sekarang.", field: "target_date" });
    });

    it("a valid future target gives target_at and no error", () => {
        const result = changedTarget({ target_date: "2099-12-16", target_time: "19:30" }, none, false);
        expect(result).toEqual({ target_at: "2099-12-16T19:30:00+07:00" });
    });

    it("an unchanged or locked target gives nothing", () => {
        expect(changedTarget({ target_date: "2099-12-16", target_time: "19:30" }, { target_date: "2099-12-16", target_time: "19:30" }, false)).toEqual({});
        expect(changedTarget({ target_date: "x", target_time: "y" }, none, true)).toEqual({});
    });
});

// Planned start (ADR 0024, N10). `now` is passed in, so no test reads the clock.
const NOW = Date.parse("2026-12-20T03:00:00Z");
const noStart = { start_date: "", start_time: "" };
const open = { locked: false, required: true, now: NOW };
const edit = { locked: false, required: false, now: NOW };

describe("changedStart: what the start sends", () => {
    it("a default assign sends the mode now and no time (AC79)", () => {
        expect(changedStart({ start_mode: "now", ...noStart }, noStart, open)).toEqual({ start: { start_mode: "now" } });
    });

    it("a scheduled start sends the mode and an offset time in WIB (AC77)", () => {
        expect(changedStart({ start_mode: "scheduled", start_date: "2027-01-12", start_time: "13:00" }, noStart, open))
            .toEqual({ start: { start_mode: "scheduled", planned_start_at: "2027-01-12T13:00:00+07:00" } });
    });

    it("AC78: a scheduled start needs both parts, each message on its own field", () => {
        expect(changedStart({ start_mode: "scheduled", start_date: "", start_time: "13:00" }, noStart, open))
            .toEqual({ error: "Tanggal mulai wajib diisi", field: "start_date" });
        expect(changedStart({ start_mode: "scheduled", start_date: "2027-01-12", start_time: "" }, noStart, open))
            .toEqual({ error: "Jam mulai wajib diisi", field: "start_time" });
        expect(changedStart({ start_mode: "scheduled", ...noStart }, noStart, open))
            .toEqual({ error: "Tanggal mulai wajib diisi", field: "start_date" });
    });

    it("a malformed date or time names its field", () => {
        expect(changedStart({ start_mode: "scheduled", start_date: "12-01-2027", start_time: "13:00" }, noStart, open))
            .toEqual({ error: "Isi tanggal mulai yang valid.", field: "start_date" });
        expect(changedStart({ start_mode: "scheduled", start_date: "2027-01-12", start_time: "99:99" }, noStart, open))
            .toEqual({ error: "Isi jam mulai yang valid.", field: "start_time" });
    });

    it("AC80: a scheduled start that is not after now is refused with the wording of ui.md", () => {
        expect(changedStart({ start_mode: "scheduled", start_date: "2026-12-20", start_time: "10:00" }, noStart, open))
            .toEqual({ error: "Pilih waktu mulai setelah waktu sekarang.", field: "start_date" });
    });

    it("an edit that leaves the start sends no start key, also for an older ticket without a start", () => {
        const stored = { start_date: "2020-01-02", start_time: "09:00" };
        // The stored start is in the past: an unchanged start is not checked again (BR26 checks a changed start only).
        expect(changedStart({ start_mode: "scheduled", ...stored }, stored, edit)).toEqual({});
        expect(changedStart({ start_mode: "scheduled", ...noStart }, noStart, edit)).toEqual({});
    });

    it("an edit that picks Mulai sekarang or a new time sends it", () => {
        const stored = { start_date: "2027-01-02", start_time: "09:00" };
        expect(changedStart({ start_mode: "now", ...stored }, stored, edit)).toEqual({ start: { start_mode: "now" } });
        expect(changedStart({ start_mode: "scheduled", start_date: "2027-01-02", start_time: "10:00" }, stored, edit))
            .toEqual({ start: { start_mode: "scheduled", planned_start_at: "2027-01-02T10:00:00+07:00" } });
    });

    it("a start that the person cannot change sends nothing", () => {
        expect(changedStart({ start_mode: "now", ...noStart }, noStart, { ...edit, locked: true })).toEqual({});
    });
});

describe("targetOrderError: finish after start (AC81, AC88, Q10)", () => {
    // Stored start 13.00 WIB and finish 16.00 WIB.
    const stored = { planned_start_at: new Date("2027-01-12T06:00:00Z"), target_at: new Date("2027-01-12T09:00:00Z") };
    const previous = { start_date: "2027-01-12", start_time: "13:00", target_date: "2027-01-12", target_time: "16:00" };
    const fields = { start_mode: "scheduled" as "now" | "scheduled", ...previous };
    const order = (change: Partial<typeof fields>, startEditable = true) =>
        targetOrderError({ ...fields, ...change }, stored, previous, { startEditable });
    const message = "Target selesai harus setelah target mulai.";

    it("passes when the finish is after the start", () => {
        expect(order({})).toBeUndefined();
    });

    it("AC81: a finish at or before the start fails", () => {
        expect(order({ target_time: "13:00" })).toBe(message);
        expect(order({ target_time: "12:30" })).toBe(message);
    });

    it("AC88: a manual finish of 16.00 stays, and a start that moves to 17.00 flags it", () => {
        expect(order({ start_time: "17:00" })).toBe(message);
    });

    it("an older ticket without a start has nothing to compare", () => {
        expect(targetOrderError(fields, { planned_start_at: null, target_at: stored.target_at }, { ...previous, start_date: "", start_time: "" },
            { startEditable: true })).toBeUndefined();
    });

    it("Q10: after work begins the start is read-only and no order error shows", () => {
        expect(order({ start_time: "17:00" }, false)).toBeUndefined();
    });

    it("F3: the mode now compares the finish with now, a stored finish too", () => {
        const nowAfterFinish = Date.parse("2027-01-12T10:00:00Z");
        const nowBeforeFinish = Date.parse("2027-01-12T08:00:00Z");
        const now = (change: Partial<typeof fields>, at: number, startEditable = true) =>
            targetOrderError({ ...fields, start_mode: "now", ...change }, stored, previous, { startEditable, now: at });
        expect(now({}, nowAfterFinish)).toBe(message);
        expect(now({}, nowBeforeFinish)).toBeUndefined();
        expect(now({ target_time: "18:00" }, nowAfterFinish)).toBeUndefined();
        expect(now({ target_time: "09:00" }, nowAfterFinish)).toBe(message);
        expect(now({}, nowAfterFinish, false)).toBeUndefined(); // Q10
    });

    it("an incomplete value shows no order error yet", () => {
        expect(order({ start_time: "1" })).toBeUndefined();
        expect(order({ target_time: "" })).toBeUndefined();
    });
});
