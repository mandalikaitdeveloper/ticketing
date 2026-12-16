import type { Context } from "hono";
import { deriveRole, type TicketingRole } from "@ticketing/shared/rbac/roles";
import { logActivity } from "../../../lib/activity-logger.js";
import { sendSuccess } from "../../../lib/api.response.js";
import { ValidationError } from "../../../lib/errors.js";
import { getValidated } from "../../../lib/validator.js";
import { holdsItStaffKey } from "../../../middleware/permission.js";
import type { RequestUser } from "../../../types/index.js";
import { readMultipart } from "./internal/multipart.shared.js";
import * as ticketService from "./ticket.service.js";
import { RequestTicketCreateSchema } from "./ticket.schema.js";
import type {
    ParamTicketDTO, ParsedTicketAssignDTO, ParsedTicketChangePriorityDTO, ParsedTicketChangeTypeDTO, ParsedTicketReassignDTO,
    ParsedTicketRejectDTO, QueryTicketAssignmentDTO, QueryTicketChangeDTO, QueryTicketDTO, QueryTicketTargetSuggestionDTO,
    RequestTicketCancelDTO, RequestTicketEditDTO,
} from "./ticket.schema.js";

/** The session `sub` is the only identity the service gets (S05, S10). A body never names the requester. */
const sessionSub = (c: Context): string => (c.get("user") as RequestUser).id;

/**
 * The role of the viewer, derived from the session at each request (BR1). The reader gate lets only the three roles through,
 * so the fallback `requester` is the narrowest scope and never widens a read.
 */
const viewerRole = (c: Context): TicketingRole => {
    const user = c.get("user") as RequestUser;
    return deriveRole({ is_system: user.is_system, permissions: user.perms ?? [] }) ?? "requester";
};

/** The real IT Staff key of the session: with the role IT Admin it adds the worker actions to a read (S6 Q2). */
const readContext = (c: Context) => ({ holdsItStaffKey: holdsItStaffKey(c.get("user") as RequestUser) });

export const listHandler = async (c: Context) => {
    const query = getValidated<QueryTicketDTO>(c, "query");
    return sendSuccess(c, await ticketService.listTickets(sessionSub(c), query), 200);
};

export const categoriesHandler = async (c: Context) => sendSuccess(c, await ticketService.listCategories(sessionSub(c)), 200);

export const detailHandler = async (c: Context) => {
    const { number } = getValidated<ParamTicketDTO>(c, "param");
    return sendSuccess(c, await ticketService.getTicket(sessionSub(c), number, viewerRole(c), readContext(c)), 200);
};

export const changesHandler = async (c: Context) => {
    const { number } = getValidated<ParamTicketDTO>(c, "param");
    const query = getValidated<QueryTicketChangeDTO>(c, "query");
    return sendSuccess(c, await ticketService.listTicketChanges(sessionSub(c), number, query, viewerRole(c)), 200);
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
    const ticket = await ticketService.createTicket(sessionSub(c), parsed.data, files);
    if (!ticket.replayed) await logActivity(c, "CREATE", `Tiket TKT-${ticket.number}`);
    return sendSuccess(c, ticket, ticket.replayed ? 200 : 201);
};

/** The activity log row is written only when a value changed. A no-op edit writes no row (A1). */
export const editHandler = async (c: Context) => {
    const { number } = getValidated<ParamTicketDTO>(c, "param");
    const body = getValidated<RequestTicketEditDTO>(c, "json");
    const { ticket, changed } = await ticketService.editTicket(sessionSub(c), number, body);
    if (changed) await logActivity(c, "UPDATE", `Ubah tiket TKT-${number}`);
    return sendSuccess(c, ticket, 200);
};

export const cancelHandler = async (c: Context) => {
    const { number } = getValidated<ParamTicketDTO>(c, "param");
    const body = getValidated<RequestTicketCancelDTO>(c, "json");
    const ticket = await ticketService.cancelTicket(sessionSub(c), number, body);
    await logActivity(c, "UPDATE", `Batalkan tiket TKT-${number}`);
    return sendSuccess(c, ticket, 200);
};

// ---- S5: the IT Admin endpoints ----

export const queueHandler = async (c: Context) => {
    const query = getValidated<QueryTicketAssignmentDTO>(c, "query");
    return sendSuccess(c, await ticketService.listAssignmentQueue(sessionSub(c), query, readContext(c)), 200);
};

export const suggestionHandler = async (c: Context) => {
    const { number } = getValidated<ParamTicketDTO>(c, "param");
    const query = getValidated<QueryTicketTargetSuggestionDTO>(c, "query");
    return sendSuccess(c, await ticketService.suggestTarget(sessionSub(c), number, query), 200);
};

/** Each S5 action writes the activity log after the service succeeded. A 409 or a 422 throws before this line (S02). */
export const assignHandler = async (c: Context) => {
    const { number } = getValidated<ParamTicketDTO>(c, "param");
    const body = getValidated<ParsedTicketAssignDTO>(c, "json");
    const ticket = await ticketService.assignTicket(sessionSub(c), number, body);
    await logActivity(c, "UPDATE", `Tugaskan tiket TKT-${number}`);
    return sendSuccess(c, ticket, 200);
};

export const reassignHandler = async (c: Context) => {
    const { number } = getValidated<ParamTicketDTO>(c, "param");
    const body = getValidated<ParsedTicketReassignDTO>(c, "json");
    const ticket = await ticketService.reassignTicket(sessionSub(c), number, body);
    await logActivity(c, "UPDATE", `Alihkan tiket TKT-${number}`);
    return sendSuccess(c, ticket, 200);
};

export const rejectHandler = async (c: Context) => {
    const { number } = getValidated<ParamTicketDTO>(c, "param");
    const body = getValidated<ParsedTicketRejectDTO>(c, "json");
    const ticket = await ticketService.rejectTicket(sessionSub(c), number, body);
    await logActivity(c, "UPDATE", `Tolak tiket TKT-${number}`);
    return sendSuccess(c, ticket, 200);
};

/** The activity log row is written only when a value changed. */
export const changeTypeHandler = async (c: Context) => {
    const { number } = getValidated<ParamTicketDTO>(c, "param");
    const body = getValidated<ParsedTicketChangeTypeDTO>(c, "json");
    const { ticket, changed } = await ticketService.changeTicketType(sessionSub(c), number, body);
    if (changed) await logActivity(c, "UPDATE", `Ubah jenis tiket TKT-${number}`);
    return sendSuccess(c, ticket, 200);
};

export const changePriorityHandler = async (c: Context) => {
    const { number } = getValidated<ParamTicketDTO>(c, "param");
    const body = getValidated<ParsedTicketChangePriorityDTO>(c, "json");
    const { ticket, changed } = await ticketService.changeTicketPriority(sessionSub(c), number, body);
    if (changed) await logActivity(c, "UPDATE", `Ubah prioritas tiket TKT-${number}`);
    return sendSuccess(c, ticket, 200);
};
