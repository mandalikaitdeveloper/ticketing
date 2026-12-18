import { describe, expect, it } from "vitest";
import { assignmentFieldsSchema } from "@/features/ticket/assignment-form.schema";

// QA r2 N5: every required field of the assignment dialogs carries its own message, so one empty submit lists them all.
const EMPTY: Record<string, unknown> = {
    priority: undefined, assignee_id: undefined, start_mode: "now", start_date: "", start_time: "", target_date: "", target_time: "", helper_ids: [],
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
            { priority: "high", assignee_id: staff, start_mode: "now", start_date: "", start_time: "", target_date: "2099-12-16", target_time: "19:30", helper_ids: [] },
        )).toEqual({});
    });

    // AC94, AB24: the wording of the 422 of the API, shown before the request leaves.
    describe("helper_ids (AC94)", () => {
        const pic = "7fe500f9-e9fa-4e1a-8fa7-985bb6428df1";
        const andi = "11111111-1111-4111-8111-111111111111";
        const citra = "22222222-2222-4222-8222-222222222222";
        const filled = { priority: "high", assignee_id: pic, start_mode: "now", start_date: "", start_time: "", target_date: "2099-12-16", target_time: "19:30" };
        const schema = assignmentFieldsSchema({ needsStaff: true, requiresTarget: true });

        it("two different helpers pass, and an empty list passes", () => {
            expect(messages(schema, { ...filled, helper_ids: [andi, citra] })).toEqual({});
            expect(messages(schema, { ...filled, helper_ids: [] })).toEqual({});
        });

        it("the PIC among the helpers fails with Pendamping tidak valid", () => {
            expect(messages(schema, { ...filled, helper_ids: [andi, pic] })).toEqual({ helper_ids: "Pendamping tidak valid" });
        });

        it("a duplicate helper fails with Pendamping tidak valid", () => {
            expect(messages(schema, { ...filled, helper_ids: [andi, andi] })).toEqual({ helper_ids: "Pendamping tidak valid" });
        });

        it("the same id in another case fails as a duplicate and as the PIC (F4)", () => {
            expect(messages(schema, { ...filled, helper_ids: [andi, andi.toUpperCase()] })).toEqual({ helper_ids: "Pendamping tidak valid" });
            expect(messages(schema, { ...filled, helper_ids: [pic.toUpperCase()] })).toEqual({ helper_ids: "Pendamping tidak valid" });
        });

        it("an id that is not a guid fails with Pendamping tidak valid, as in the shared schema (F4)", () => {
            expect(messages(schema, { ...filled, helper_ids: ["not-a-guid"] })).toEqual({ helper_ids: "Pendamping tidak valid" });
        });

        it("more than 100 helpers fail with Pendamping tidak valid", () => {
            const many = Array.from({ length: 101 }, (_, index) => `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`);
            expect(messages(schema, { ...filled, helper_ids: many })).toEqual({ helper_ids: "Pendamping tidak valid" });
        });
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
            { priority: "high", assignee_id: "", start_mode: "now", start_date: "", start_time: "", target_date: "2099-12-16", target_time: "19:30", helper_ids: [] })).toEqual({ assignee_id: "Staf IT wajib dipilih" });
    });
});
