import { describe, expect, it } from "vitest";
import { changedTarget } from "@/features/ticket/assignment-form.schema";

// Review of N5: the message of a bad target went on Tanggal Target even when the time was the bad part (DS-O04: the
// message sits at the field and says how to fix it). `changedTarget` names the field that failed.
const none = { target_date: "", target_time: "" };

describe("changedTarget names the field of its error", () => {
    it("a bad time: the error is for Jam Target", () => {
        expect(changedTarget({ target_date: "2099-12-16", target_time: "99:99" }, none, false))
            .toEqual({ error: "Isi jam target yang valid.", field: "target_time" });
    });

    it("a bad date: the error is for Tanggal Target", () => {
        expect(changedTarget({ target_date: "16-12-2099", target_time: "19:30" }, none, false))
            .toEqual({ error: "Isi tanggal target yang valid.", field: "target_date" });
    });

    it("a date that does not exist: the error is for Tanggal Target", () => {
        expect(changedTarget({ target_date: "2099-02-31", target_time: "19:30" }, none, false))
            .toEqual({ error: "Isi tanggal target yang valid.", field: "target_date" });
    });

    it("a target in the past: the error is for Tanggal Target", () => {
        expect(changedTarget({ target_date: "2000-01-01", target_time: "10:00" }, none, false))
            .toEqual({ error: "Target harus lebih dari waktu sekarang.", field: "target_date" });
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
