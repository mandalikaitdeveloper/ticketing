import type { Context } from "hono";
import { logActivity } from "../../../lib/activity-logger.js";
import { sendSuccess } from "../../../lib/api.response.js";
import { ValidationError } from "../../../lib/errors.js";
import { getValidated } from "../../../lib/validator.js";
import { readMultipart } from "./internal/multipart.shared.js";
import { sessionActor, sessionSub } from "./internal/session.shared.js";
import * as ticketService from "./ticket.service.js";
import { RequestTicketCreateSchema } from "./ticket.schema.js";
import type {
    ParamTicketDTO, ParsedTicketAssignDTO, ParsedTicketChangePriorityDTO, ParsedTicketChangeTypeDTO, ParsedTicketReassignDTO,
    ParsedTicketRejectDTO, QueryTicketAssignmentDTO, QueryTicketChangeDTO, QueryTicketDTO, QueryTicketTargetSuggestionDTO,
    RequestTicketCancelDTO, RequestTicketEditDTO,
} from "./ticket.schema.js";

// The session `sub` is the only identity the service gets (S05, S10). The effective keys come from the session, never from a body.

/** The parts that a change-priority save changed, as the subject of the activity log: "prioritas", "prioritas dan pendamping", "prioritas, jadwal, dan pendamping". */
function changedParts(changes: { priorityChanged?: boolean | undefined; scheduleChanged?: boolean | undefined; helpersChanged?: boolean | undefined }): string {
    const parts = [
        ...(changes.priorityChanged ? ["prioritas"] : []),
        ...(changes.scheduleChanged ? ["jadwal"] : []),
        ...(changes.helpersChanged ? ["pendamping"] : []),
    ];
    const [first] = parts;
    if (first === undefined) return "prioritas";
    if (parts.length === 1) return first;
    return `${parts.slice(0, -1).join(", ")}${parts.length > 2 ? "," : ""} dan ${parts.at(-1)}`;
}

export const listHandler = async (c: Context) => {
    const query = getValidated<QueryTicketDTO>(c, "query");
    return sendSuccess(c, await ticketService.listTickets(sessionSub(c), query), 200);
};

export const categoriesHandler = async (c: Context) => sendSuccess(c, await ticketService.listCategories(sessionSub(c)), 200);

export const detailHandler = async (c: Context) => {
    const { number } = getValidated<ParamTicketDTO>(c, "param");
    return sendSuccess(c, await ticketService.getTicket(sessionSub(c), number, sessionActor(c)), 200);
};

export const changesHandler = async (c: Context) => {
    const { number } = getValidated<ParamTicketDTO>(c, "param");
    const query = getValidated<QueryTicketChangeDTO>(c, "query");
    return sendSuccess(c, await ticketService.listTicketChanges(sessionSub(c), number, query, sessionActor(c)), 200);
};

/**
 * 201 on a first create, 200 on a replay. The activity log row is written on a first create only (S02).
 * The body is `multipart/form-data` since S3 (N2, H06): the text parts parse with the strict shared schema (the accepted
 * H02 pattern of the `file-upload` skill), and the part `files` goes to the service as bytes. The log line names the
 * ticket and never a file name or a link (BR21).
 */
export const createHandler = async (c: Context) => {
    const { fields, files } = await readMultipart(c);
    const parsed = RequestTicketCreateSchema.safeParse(fields);
    if (!parsed.success) throw new ValidationError("Validasi gagal", parsed.error.issues);
    const ticket = await ticketService.createTicket(sessionSub(c), parsed.data, sessionActor(c), files);
    if (!ticket.replayed) await logActivity(c, "CREATE", `Tiket TKT-${ticket.number}`);
    return sendSuccess(c, ticket, ticket.replayed ? 200 : 201);
};

/** The activity log row is written only when a value changed. A no-op edit writes no row (A1). */
export const editHandler = async (c: Context) => {
    const { number } = getValidated<ParamTicketDTO>(c, "param");
    const body = getValidated<RequestTicketEditDTO>(c, "json");
    const { ticket, changed } = await ticketService.editTicket(sessionSub(c), number, body, sessionActor(c));
    if (changed) await logActivity(c, "UPDATE", `Ubah tiket TKT-${number}`);
    return sendSuccess(c, ticket, 200);
};

export const cancelHandler = async (c: Context) => {
    const { number } = getValidated<ParamTicketDTO>(c, "param");
    const body = getValidated<RequestTicketCancelDTO>(c, "json");
    const ticket = await ticketService.cancelTicket(sessionSub(c), number, body, sessionActor(c));
    await logActivity(c, "UPDATE", `Batalkan tiket TKT-${number}`);
    return sendSuccess(c, ticket, 200);
};

// ---- S5: the IT Admin endpoints ----

export const queueHandler = async (c: Context) => {
    const query = getValidated<QueryTicketAssignmentDTO>(c, "query");
    return sendSuccess(c, await ticketService.listAssignmentQueue(sessionSub(c), query, sessionActor(c)), 200);
};

export const assigneesHandler = async (c: Context) => sendSuccess(c, await ticketService.listAssignees(sessionSub(c)), 200);

export const suggestionHandler = async (c: Context) => {
    const { number } = getValidated<ParamTicketDTO>(c, "param");
    const query = getValidated<QueryTicketTargetSuggestionDTO>(c, "query");
    return sendSuccess(c, await ticketService.suggestTarget(sessionSub(c), number, query), 200);
};

/** Each S5 action writes the activity log after the service succeeded. A 409 or a 422 throws before this line (S02). */
export const assignHandler = async (c: Context) => {
    const { number } = getValidated<ParamTicketDTO>(c, "param");
    const body = getValidated<ParsedTicketAssignDTO>(c, "json");
    const ticket = await ticketService.assignTicket(sessionSub(c), number, body, sessionActor(c));
    await logActivity(c, "UPDATE", `Tugaskan tiket TKT-${number}`);
    return sendSuccess(c, ticket, 200);
};

export const reassignHandler = async (c: Context) => {
    const { number } = getValidated<ParamTicketDTO>(c, "param");
    const body = getValidated<ParsedTicketReassignDTO>(c, "json");
    const ticket = await ticketService.reassignTicket(sessionSub(c), number, body, sessionActor(c));
    await logActivity(c, "UPDATE", `Alihkan tiket TKT-${number}`);
    return sendSuccess(c, ticket, 200);
};

export const rejectHandler = async (c: Context) => {
    const { number } = getValidated<ParamTicketDTO>(c, "param");
    const body = getValidated<ParsedTicketRejectDTO>(c, "json");
    const ticket = await ticketService.rejectTicket(sessionSub(c), number, body, sessionActor(c));
    await logActivity(c, "UPDATE", `Tolak tiket TKT-${number}`);
    return sendSuccess(c, ticket, 200);
};

/** The activity log row is written only when a value changed. */
export const changeTypeHandler = async (c: Context) => {
    const { number } = getValidated<ParamTicketDTO>(c, "param");
    const body = getValidated<ParsedTicketChangeTypeDTO>(c, "json");
    const { ticket, changed } = await ticketService.changeTicketType(sessionSub(c), number, body, sessionActor(c));
    if (changed) await logActivity(c, "UPDATE", `Ubah jenis tiket TKT-${number}`);
    return sendSuccess(c, ticket, 200);
};

export const changePriorityHandler = async (c: Context) => {
    const { number } = getValidated<ParamTicketDTO>(c, "param");
    const body = getValidated<ParsedTicketChangePriorityDTO>(c, "json");
    const { ticket, changed, priorityChanged, scheduleChanged, helpersChanged } = await ticketService.changeTicketPriority(sessionSub(c), number, body, sessionActor(c));
    if (changed) {
        await logActivity(c, "UPDATE", `Ubah ${changedParts({ priorityChanged, scheduleChanged, helpersChanged })} tiket TKT-${number}`);
    }
    return sendSuccess(c, ticket, 200);
};
