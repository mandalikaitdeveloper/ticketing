import type { Context } from "hono";
import { logActivity } from "../../../../lib/activity-logger.js";
import { sendSuccess } from "../../../../lib/api.response.js";
import { ValidationError } from "../../../../lib/errors.js";
import { getValidated } from "../../../../lib/validator.js";
import { readMultipart } from "../internal/multipart.shared.js";
import { sessionActor, sessionSub } from "../internal/session.shared.js";
import type { ParamTicketDTO } from "../ticket.schema.js";
import {
    RequestTicketReplySchema, type ParamTicketAttachmentDTO, type ParamTicketReplyDTO, type QueryTicketReplyDTO,
    type RequestTicketAttachmentDeleteDTO, type RequestTicketReplyDeleteDTO,
} from "./reply.schema.js";
import * as replyService from "./reply.service.js";

/**
 * The viewer role of a thread read and of a link (S6 BR3). The reader gate admits three roles, so a missing role
 * falls back to the Requester: the narrowest scope, never a wider read.
 */
const viewerRole = (c: Context) => sessionActor(c).role ?? "requester";

export const listRepliesHandler = async (c: Context) => {
    const { number } = getValidated<ParamTicketDTO>(c, "param");
    const query = getValidated<QueryTicketReplyDTO>(c, "query");
    return sendSuccess(c, await replyService.listReplies(sessionSub(c), number, query, viewerRole(c)), 200);
};

/** 200 with the reply in its deleted state. The activity log row is written only when a row changed (S02, A12). */
export const deleteReplyHandler = async (c: Context) => {
    const { number, reply_id } = getValidated<ParamTicketReplyDTO>(c, "param");
    const body = getValidated<RequestTicketReplyDeleteDTO>(c, "json");
    const result = await replyService.deleteReply(sessionSub(c), number, reply_id, body);
    if (result.changed) await logActivity(c, "DELETE", `Hapus balasan tiket TKT-${number}`);
    return sendSuccess(c, result.reply, 200);
};

export const deleteAttachmentHandler = async (c: Context) => {
    const { number, attachment_id } = getValidated<ParamTicketAttachmentDTO>(c, "param");
    const body = getValidated<RequestTicketAttachmentDeleteDTO>(c, "json");
    const result = await replyService.deleteAttachment(sessionSub(c), number, attachment_id, body);
    if (result.changed) await logActivity(c, "DELETE", `Hapus lampiran tiket TKT-${number}`);
    return sendSuccess(c, result.attachment, 200);
};

/**
 * 201 with the link. The link is a bearer token: no cache keeps it (`no-store`), and the activity log row holds the ticket
 * number and the file id, never the link (BR21, BR30). Every issue writes a row (AC62).
 */
export const linkHandler = async (c: Context) => {
    const { number, attachment_id } = getValidated<ParamTicketAttachmentDTO>(c, "param");
    const link = await replyService.issueAttachmentLink(sessionSub(c), number, attachment_id, viewerRole(c));
    await logActivity(c, "CREATE", `Tautan lampiran tiket TKT-${number} berkas ${attachment_id}`);
    c.header("Cache-Control", "no-store");
    return sendSuccess(c, link, 201);
};

/**
 * 201 on a first post, 200 on a replay. The body is `multipart/form-data`: the text parts parse with the strict shared
 * schema, the part `files` goes to the service as bytes. The activity log row is written on a first post only, and names
 * the ticket: never the text, a file name, or a link (S02, BR21).
 */
export const postReplyHandler = async (c: Context) => {
    const { number } = getValidated<ParamTicketDTO>(c, "param");
    const { fields, files } = await readMultipart(c);
    const parsed = RequestTicketReplySchema.safeParse(fields);
    if (!parsed.success) throw new ValidationError("Validasi gagal", parsed.error.issues);
    const reply = await replyService.postReply(sessionSub(c), number, parsed.data, files, sessionActor(c));
    if (!reply.replayed) await logActivity(c, "CREATE", `Balasan tiket TKT-${number}`);
    return sendSuccess(c, reply, reply.replayed ? 200 : 201);
};
