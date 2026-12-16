import type { Context } from "hono";
import { logActivity } from "../../../lib/activity-logger.js";
import { sendSuccess } from "../../../lib/api.response.js";
import { ValidationError } from "../../../lib/errors.js";
import { getValidated } from "../../../lib/validator.js";
import type { RequestUser } from "../../../types/index.js";
import { readMultipart } from "./internal/multipart.shared.js";
import * as ticketService from "./ticket.service.js";
import { RequestTicketCreateSchema } from "./ticket.schema.js";
import type {
    ParamTicketDTO, QueryTicketChangeDTO, QueryTicketDTO, RequestTicketCancelDTO, RequestTicketEditDTO,
} from "./ticket.schema.js";

/** The session `sub` is the only identity the service gets (S05, S10). A body never names the requester. */
const sessionSub = (c: Context): string => (c.get("user") as RequestUser).id;

export const listHandler = async (c: Context) => {
    const query = getValidated<QueryTicketDTO>(c, "query");
    return sendSuccess(c, await ticketService.listTickets(sessionSub(c), query), 200);
};

export const categoriesHandler = async (c: Context) => sendSuccess(c, await ticketService.listCategories(sessionSub(c)), 200);

export const detailHandler = async (c: Context) => {
    const { number } = getValidated<ParamTicketDTO>(c, "param");
    return sendSuccess(c, await ticketService.getTicket(sessionSub(c), number), 200);
};

export const changesHandler = async (c: Context) => {
    const { number } = getValidated<ParamTicketDTO>(c, "param");
    const query = getValidated<QueryTicketChangeDTO>(c, "query");
    return sendSuccess(c, await ticketService.listTicketChanges(sessionSub(c), number, query), 200);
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
