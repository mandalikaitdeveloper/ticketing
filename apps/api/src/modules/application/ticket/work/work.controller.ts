import type { Context } from "hono";
import { logActivity } from "../../../../lib/activity-logger.js";
import { sendSuccess } from "../../../../lib/api.response.js";
import { ValidationError } from "../../../../lib/errors.js";
import { getValidated } from "../../../../lib/validator.js";
import { readMultipart } from "../internal/multipart.shared.js";
import { sessionActor, sessionSub } from "../internal/session.shared.js";
import type { ParamTicketDTO } from "../ticket.schema.js";
import {
    RequestTicketReopenSchema, RequestTicketRequestInfoSchema, RequestTicketResolveSchema,
    type QueryTicketWorklistDTO, type RequestTicketCloseDTO, type RequestTicketCloseNoResponseDTO, type RequestTicketStartDTO,
} from "./work.schema.js";
import * as workService from "./work.service.js";

export const worklistHandler = async (c: Context) => {
    const query = getValidated<QueryTicketWorklistDTO>(c, "query");
    return sendSuccess(c, await workService.listWorklist(sessionSub(c), query, sessionActor(c)), 200);
};

/** Each status action writes the activity log after the service succeeded. A 4xx throws before this line (S02). */
export const startHandler = async (c: Context) => {
    const { number } = getValidated<ParamTicketDTO>(c, "param");
    const body = getValidated<RequestTicketStartDTO>(c, "json");
    const ticket = await workService.startTicket(sessionSub(c), number, body, sessionActor(c));
    await logActivity(c, "UPDATE", `Mulai proses tiket TKT-${number}`);
    return sendSuccess(c, ticket, 200);
};

export const closeHandler = async (c: Context) => {
    const { number } = getValidated<ParamTicketDTO>(c, "param");
    const body = getValidated<RequestTicketCloseDTO>(c, "json");
    const ticket = await workService.closeTicket(sessionSub(c), number, body, sessionActor(c));
    await logActivity(c, "UPDATE", `Tutup tiket TKT-${number}`);
    return sendSuccess(c, ticket, 200);
};

/** Close a silent ticket with a reason (S10 T15). The activity log names the ticket only, never the reason (S02). */
export const closeNoResponseHandler = async (c: Context) => {
    const { number } = getValidated<ParamTicketDTO>(c, "param");
    const body = getValidated<RequestTicketCloseNoResponseDTO>(c, "json");
    const ticket = await workService.closeWithoutResponse(sessionSub(c), number, body, sessionActor(c));
    await logActivity(c, "UPDATE", `Tutup tiket TKT-${number} tanpa tanggapan`);
    return sendSuccess(c, ticket, 200);
};

/**
 * The three text actions are `multipart/form-data` (the S3 post): the text parts parse with the strict shared schema, the part
 * `files` goes to the service as bytes. The answer is 200 for a first post and for a replay. The activity log row is written on a
 * first post only and names the ticket: never the text, a file name, or a link (S02, BR21).
 */
async function readTextAction(c: Context, schema: typeof RequestTicketResolveSchema) {
    const { number } = getValidated<ParamTicketDTO>(c, "param");
    const { fields, files } = await readMultipart(c);
    const parsed = schema.safeParse(fields);
    if (!parsed.success) throw new ValidationError("Validasi gagal", parsed.error.issues);
    return { number, body: parsed.data, files };
}

export const requestInfoHandler = async (c: Context) => {
    const { number, body, files } = await readTextAction(c, RequestTicketRequestInfoSchema);
    const result = await workService.requestInfo(sessionSub(c), number, body, files, sessionActor(c));
    if (!result.replayed) await logActivity(c, "UPDATE", `Minta informasi tiket TKT-${number}`);
    return sendSuccess(c, result, 200);
};

export const resolveHandler = async (c: Context) => {
    const { number, body, files } = await readTextAction(c, RequestTicketResolveSchema);
    const result = await workService.resolveTicket(sessionSub(c), number, body, files, sessionActor(c));
    if (!result.replayed) await logActivity(c, "UPDATE", `Selesaikan tiket TKT-${number}`);
    return sendSuccess(c, result, 200);
};

export const reopenHandler = async (c: Context) => {
    const { number, body, files } = await readTextAction(c, RequestTicketReopenSchema);
    const result = await workService.reopenTicket(sessionSub(c), number, body, files, sessionActor(c));
    if (!result.replayed) await logActivity(c, "UPDATE", `Buka kembali tiket TKT-${number}`);
    return sendSuccess(c, result, 200);
};
