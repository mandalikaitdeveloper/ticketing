import { describe, expect, it } from "vitest";
import { assignmentFieldsSchema } from "@/features/ticket/assignment-form.schema";

// QA r2 N5: every required field of the assignment dialogs carries its own message, so one empty submit lists them all.
const EMPTY: Record<string, unknown> = {
    priority: undefined, assignee_id: undefined, start_mode: "now", start_date: "", start_time: "", target_date: "", target_time: "",
};

function messages(schema: ReturnType<typeof assignmentFieldsSchema>, value: unknown): Record<string, string> {
    const result = schema.safeParse(value);
    if (result.success) return {};
    return Object.fromEntries(result.error.issues.map((issue) => [String(issue.path[0]), issue.message]));
}

describe("assignmentFieldsSchema", () => {
    it("assign: an empty form fails on the four fields at once, each with its own message", () => {
        expect(messages(assignmentFieldsSchema({ needsStaff: true, requiresTarget: true }), EMPTY)).toEqual({
            priority: "Prioritas wajib dipilih",
            assignee_id: "Staf IT wajib dipilih",
            target_date: "Tanggal selesai wajib diisi",
            target_time: "Jam selesai wajib diisi",
        });
    });

    it("reassign: staff is required, the target is optional", () => {
        expect(messages(assignmentFieldsSchema({ needsStaff: true, requiresTarget: false }), { ...EMPTY, priority: "high" }))
            .toEqual({ assignee_id: "Staf IT wajib dipilih" });
    });

    it("change priority: neither staff nor target is required", () => {
        expect(messages(assignmentFieldsSchema({ needsStaff: false, requiresTarget: false }), { ...EMPTY, priority: "low" })).toEqual({});
    });

    it("assign: a filled form passes", () => {
        const staff = "7fe500f9-e9fa-4e1a-8fa7-985bb6428df1";
        expect(messages(
            assignmentFieldsSchema({ needsStaff: true, requiresTarget: true }),
            { priority: "high", assignee_id: staff, start_mode: "now", start_date: "", start_time: "", target_date: "2099-12-16", target_time: "19:30" },
        )).toEqual({});
    });

    it("AC78: a scheduled start without date and time names both fields, the mode now names neither", () => {
        const schema = assignmentFieldsSchema({ needsStaff: false, requiresTarget: false, requiresStart: true });
        const filled = { ...EMPTY, priority: "high" };
        expect(messages(schema, { ...filled, start_mode: "scheduled" }))
            .toEqual({ start_date: "Tanggal mulai wajib diisi", start_time: "Jam mulai wajib diisi" });
        expect(messages(schema, { ...filled, start_mode: "scheduled", start_date: "2099-12-16" })).toEqual({ start_time: "Jam mulai wajib diisi" });
        expect(messages(assignmentFieldsSchema({ needsStaff: false, requiresTarget: false, requiresStart: false }), { ...filled, start_mode: "now" })).toEqual({});
    });

    it("a missing start mode asks for a choice", () => {
        expect(messages(assignmentFieldsSchema({ needsStaff: false, requiresTarget: false }), { ...EMPTY, priority: "high", start_mode: undefined }))
            .toEqual({ start_mode: "Pilih cara mulai" });
    });

    it("assign: an empty string as the staff id is the same missing message, not a format error", () => {
        expect(messages(assignmentFieldsSchema({ needsStaff: true, requiresTarget: true }),
            { priority: "high", assignee_id: "", start_mode: "now", start_date: "", start_time: "", target_date: "2099-12-16", target_time: "19:30" })).toEqual({ assignee_id: "Staf IT wajib dipilih" });
    });
});
