import { z } from "zod";
import {
    RequestTicketAssignSchema, RequestTicketChangeTypeSchema, RequestTicketRejectSchema, TicketStartModeEnumSchema,
    type RequestTicketAssignDTO, type RequestTicketChangePriorityDTO, type RequestTicketReassignDTO,
} from "@ticketing/shared/ticket/ticket.schema";
import { parseWibTarget } from "@/lib/wib-datetime";

// `.pick()` throws on the assign schema since the start pairing check (a refinement), so the fields come from `.shape`.
const AssignmentFieldsSchema = z.object({
    priority: RequestTicketAssignSchema.shape.priority,
    assignee_id: RequestTicketAssignSchema.shape.assignee_id.optional(),
    start_mode: TicketStartModeEnumSchema,
    start_date: z.string(),
    start_time: z.string(),
    target_date: z.string(),
    target_time: z.string(),
    helper_ids: z.array(z.string()),
});

// The message of the PIC-in-helpers check. The shape rules (guid, 100 at most, no duplicate) come from the shared schema.
export const HELPER_INVALID_MESSAGE = "Pendamping tidak valid";

/**
 * Form fields of the assign, reassign, and priority dialogs. Each required field has its own rule, so an empty submit
 * shows every message at once (QA r2 N5). A rule on the whole object does not do that: Zod 4 skips an object-level
 * refine when a field already has a type error, so the message of a field that was checked there never showed.
 * `requiresTarget` is true for "Tugaskan": the date and the time of the target are both required there.
 * `requiresStart` is true while the start mode is "Jadwalkan" and the start has to be filled: the date and the time of the start are both required.
 */
export const assignmentFieldsSchema = (
    { needsStaff, requiresTarget, requiresStart = false }: { needsStaff: boolean; requiresTarget: boolean; requiresStart?: boolean },
): z.ZodType<AssignmentFields, AssignmentFields> =>
    z.object({
        priority: RequestTicketAssignSchema.shape.priority,
        assignee_id: needsStaff ? RequestTicketAssignSchema.shape.assignee_id : RequestTicketAssignSchema.shape.assignee_id.optional(),
        start_mode: TicketStartModeEnumSchema,
        start_date: requiresStart
            ? z.string({ message: "Tanggal mulai wajib diisi" }).min(1, "Tanggal mulai wajib diisi")
            : z.string(),
        start_time: requiresStart
            ? z.string({ message: "Jam mulai wajib diisi" }).min(1, "Jam mulai wajib diisi")
            : z.string(),
        target_date: requiresTarget
            ? z.string({ message: "Tanggal selesai wajib diisi" }).min(1, "Tanggal selesai wajib diisi")
            : z.string(),
        target_time: requiresTarget
            ? z.string({ message: "Jam selesai wajib diisi" }).min(1, "Jam selesai wajib diisi")
            : z.string(),
        helper_ids: RequestTicketAssignSchema.shape.helper_ids.unwrap(),
    }).superRefine((fields, ctx) => {
        // The PIC is not a helper (AC94). The shared schema checks the rest. The server checks again (422 on `helper_ids`).
        const pic = fields.assignee_id?.toLowerCase();
        if (pic !== undefined && fields.helper_ids.some((id) => id.toLowerCase() === pic)) {
            ctx.addIssue({ code: "custom", path: ["helper_ids"], message: HELPER_INVALID_MESSAGE });
        }
    });

/** The helper list that a save sends, or nothing when the saved list stays the same (order, case, and repeats do not count). */
export function changedHelpers(next: readonly string[], saved: readonly string[]): string[] | undefined {
    const nextIds = new Set(next.map((id) => id.toLowerCase()));
    const savedIds = new Set(saved.map((id) => id.toLowerCase()));
    const same = nextIds.size === savedIds.size && [...nextIds].every((id) => savedIds.has(id));
    return same ? undefined : [...next];
}

/** A person who becomes the PIC leaves the helper list (AC99). */
export const withoutPerson = (ids: readonly string[], personId: string): string[] =>
    ids.filter((id) => id.toLowerCase() !== personId.toLowerCase());
export const RejectFieldsSchema = RequestTicketRejectSchema.pick({ reason: true });
export const ChangeTypeFieldsSchema = RequestTicketChangeTypeSchema.pick({ type: true, category_id: true });

export type AssignmentFields = z.input<typeof AssignmentFieldsSchema>;
/** The start keys of the three requests, taken from the shared input DTOs, so a change of the contract shows here. */
type StartKeys = "start_mode" | "planned_start_at";
export type StartRequest = Pick<RequestTicketAssignDTO, StartKeys> & Pick<RequestTicketReassignDTO, StartKeys>
    & Pick<RequestTicketChangePriorityDTO, StartKeys>;
export type StartFieldName = "start_date" | "start_time";

export function changedTarget(
    fields: Pick<AssignmentFields, "target_date" | "target_time">,
    previous: Pick<AssignmentFields, "target_date" | "target_time">,
    locked: boolean,
): { target_at?: string; error?: string; field?: "target_date" | "target_time" } {
    if (locked || (fields.target_date === previous.target_date && fields.target_time === previous.target_time)) return {};
    // The message goes on the field that failed (DS-O04), so the person sees what to fix.
    if (!DATE_PATTERN.test(fields.target_date)) return { error: "Isi tanggal selesai yang valid.", field: "target_date" };
    if (!TIME_PATTERN.test(fields.target_time)) return { error: "Isi jam selesai yang valid.", field: "target_time" };
    const target_at = parseWibTarget(fields.target_date, fields.target_time);
    if (!target_at) return { error: "Isi tanggal selesai yang valid.", field: "target_date" };
    if (new Date(target_at).getTime() <= Date.now()) return { error: "Target selesai harus lebih dari waktu sekarang.", field: "target_date" };
    return { target_at };
}

/**
 * The start keys of the request, or an error on one field (ADR 0024). "Mulai sekarang" always counts as a change.
 * A scheduled start that equals the stored start sends nothing and is not checked again, so an older ticket without a
 * start, or a start that is now in the past, never blocks an unrelated edit (BR26 checks a changed start only).
 * `required` is true for "Tugaskan", which always sends a start.
 */
export function changedStart(
    fields: Pick<AssignmentFields, "start_mode" | "start_date" | "start_time">,
    previous: Pick<AssignmentFields, "start_date" | "start_time">,
    { locked, required, now = Date.now() }: { locked: boolean; required: boolean; now?: number },
): { start?: StartRequest; error?: string; field?: StartFieldName } {
    if (locked) return {};
    if (fields.start_mode === "now") return { start: { start_mode: "now" } };
    if (!required && fields.start_date === previous.start_date && fields.start_time === previous.start_time) return {};
    if (!fields.start_date) return { error: "Tanggal mulai wajib diisi", field: "start_date" };
    if (!fields.start_time) return { error: "Jam mulai wajib diisi", field: "start_time" };
    if (!DATE_PATTERN.test(fields.start_date)) return { error: "Isi tanggal mulai yang valid.", field: "start_date" };
    if (!TIME_PATTERN.test(fields.start_time)) return { error: "Isi jam mulai yang valid.", field: "start_time" };
    const planned_start_at = parseWibTarget(fields.start_date, fields.start_time);
    if (!planned_start_at) return { error: "Isi tanggal mulai yang valid.", field: "start_date" };
    if (Date.parse(planned_start_at) <= now) return { error: "Pilih waktu mulai setelah waktu sekarang.", field: "start_date" };
    return { start: { start_mode: "scheduled", planned_start_at } };
}

export const TARGET_ORDER_MESSAGE = "Target selesai harus setelah target mulai.";

/**
 * Finish after start (BR26, AC81, AC88). It compares the start and the finish that the save would leave: a changed part
 * counts as typed, an unchanged part as stored. For "Mulai sekarang" the start is now, so the finish that stays, also the
 * stored one, has to be after now. It checks nothing after work begins (`startEditable` false, Q10) or while a value is
 * empty or malformed. The server checks again.
 */
export function targetOrderError(
    fields: Pick<AssignmentFields, "start_mode" | "start_date" | "start_time" | "target_date" | "target_time">,
    stored: { planned_start_at: Date | string | null; target_at: Date | string | null },
    previous: Pick<AssignmentFields, "start_date" | "start_time" | "target_date" | "target_time">,
    { startEditable, now = Date.now() }: { startEditable: boolean; now?: number },
): string | undefined {
    if (!startEditable) return;
    const finishUnchanged = fields.target_date === previous.target_date && fields.target_time === previous.target_time;
    const finish = finishUnchanged ? instant(stored.target_at) : instant(parseWibTarget(fields.target_date, fields.target_time));
    if (finish === undefined) return;
    if (fields.start_mode === "now") return finish > now ? undefined : TARGET_ORDER_MESSAGE;
    const startUnchanged = fields.start_date === previous.start_date && fields.start_time === previous.start_time;
    const start = startUnchanged ? instant(stored.planned_start_at) : instant(parseWibTarget(fields.start_date, fields.start_time));
    if (start === undefined) return;
    return finish > start ? undefined : TARGET_ORDER_MESSAGE;
}

function instant(value: Date | string | null | undefined): number | undefined {
    if (value === null || value === undefined) return;
    const time = new Date(value).getTime();
    return Number.isNaN(time) ? undefined : time;
}

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const TIME_PATTERN = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
