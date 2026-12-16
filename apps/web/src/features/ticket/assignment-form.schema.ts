import { z } from "zod";
import {
    RequestTicketAssignSchema, RequestTicketChangeTypeSchema, RequestTicketRejectSchema,
} from "@ticketing/shared/ticket/ticket.schema";
import { parseWibTarget } from "@/lib/wib-datetime";

const AssignmentFieldsSchema = RequestTicketAssignSchema.pick({ priority: true, assignee_id: true })
    .partial({ assignee_id: true }).extend({ target_date: z.string(), target_time: z.string() });
export const assignmentFieldsSchema = (needsStaff: boolean) => AssignmentFieldsSchema.refine(
    (fields) => !needsStaff || fields.assignee_id !== undefined,
    { path: ["assignee_id"], message: "Staf IT wajib dipilih" },
);
export const RejectFieldsSchema = RequestTicketRejectSchema.pick({ reason: true });
export const ChangeTypeFieldsSchema = RequestTicketChangeTypeSchema.pick({ type: true, category_id: true });

export type AssignmentFields = z.input<typeof AssignmentFieldsSchema>;

export function changedTarget(
    fields: Pick<AssignmentFields, "target_date" | "target_time">,
    previous: Pick<AssignmentFields, "target_date" | "target_time">,
    locked: boolean,
) {
    if (locked || (fields.target_date === previous.target_date && fields.target_time === previous.target_time)) return {};
    const target_at = parseWibTarget(fields.target_date, fields.target_time);
    if (!target_at) return { error: "Isi tanggal dan jam target yang valid." };
    if (new Date(target_at).getTime() <= Date.now()) return { error: "Target harus lebih dari waktu sekarang." };
    return { target_at };
}
