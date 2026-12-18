import { z } from "zod";
import {
    RequestTicketAssignSchema, RequestTicketChangeTypeSchema, RequestTicketRejectSchema,
} from "@ticketing/shared/ticket/ticket.schema";
import { parseWibTarget } from "@/lib/wib-datetime";

// `.pick()` throws on the assign schema since the start pairing check (a refinement), so the fields come from `.shape`.
const AssignmentFieldsSchema = z.object({
    priority: RequestTicketAssignSchema.shape.priority,
    assignee_id: RequestTicketAssignSchema.shape.assignee_id.optional(),
    target_date: z.string(),
    target_time: z.string(),
});

/**
 * Form fields of the assign, reassign, and priority dialogs. Each required field has its own rule, so an empty submit
 * shows every message at once (QA r2 N5). A rule on the whole object does not do that: Zod 4 skips an object-level
 * refine when a field already has a type error, so the message of a field that was checked there never showed.
 * `requiresTarget` is true for "Tugaskan": the date and the time of the target are both required there.
 */
export const assignmentFieldsSchema = (
    { needsStaff, requiresTarget }: { needsStaff: boolean; requiresTarget: boolean },
): z.ZodType<AssignmentFields, AssignmentFields> =>
    z.object({
        priority: RequestTicketAssignSchema.shape.priority,
        assignee_id: needsStaff ? RequestTicketAssignSchema.shape.assignee_id : RequestTicketAssignSchema.shape.assignee_id.optional(),
        target_date: requiresTarget
            ? z.string({ message: "Tanggal target wajib diisi" }).min(1, "Tanggal target wajib diisi")
            : z.string(),
        target_time: requiresTarget
            ? z.string({ message: "Jam target wajib diisi" }).min(1, "Jam target wajib diisi")
            : z.string(),
    });
export const RejectFieldsSchema = RequestTicketRejectSchema.pick({ reason: true });
export const ChangeTypeFieldsSchema = RequestTicketChangeTypeSchema.pick({ type: true, category_id: true });

export type AssignmentFields = z.input<typeof AssignmentFieldsSchema>;

export function changedTarget(
    fields: Pick<AssignmentFields, "target_date" | "target_time">,
    previous: Pick<AssignmentFields, "target_date" | "target_time">,
    locked: boolean,
): { target_at?: string; error?: string; field?: "target_date" | "target_time" } {
    if (locked || (fields.target_date === previous.target_date && fields.target_time === previous.target_time)) return {};
    // The message goes on the field that failed (DS-O04), so the person sees what to fix.
    if (!DATE_PATTERN.test(fields.target_date)) return { error: "Isi tanggal target yang valid.", field: "target_date" };
    if (!TIME_PATTERN.test(fields.target_time)) return { error: "Isi jam target yang valid.", field: "target_time" };
    const target_at = parseWibTarget(fields.target_date, fields.target_time);
    if (!target_at) return { error: "Isi tanggal target yang valid.", field: "target_date" };
    if (new Date(target_at).getTime() <= Date.now()) return { error: "Target harus lebih dari waktu sekarang.", field: "target_date" };
    return { target_at };
}

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const TIME_PATTERN = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
