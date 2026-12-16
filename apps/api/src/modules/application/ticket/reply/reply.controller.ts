import type { Context } from "hono";
import { logActivity } from "../../../../lib/activity-logger.js";
import { sendSuccess } from "../../../../lib/api.response.js";
import { ValidationError } from "../../../../lib/errors.js";
import { getValidated } from "../../../../lib/validator.js";
import type { RequestUser } from "../../../../types/index.js";
import { readMultipart } from "../internal/multipart.shared.js";
import type { ParamTicketDTO } from "../ticket.schema.js";
import { RequestTicketReplySchema, type QueryTicketReplyDTO } from "./reply.schema.js";
import * as replyService from "./reply.service.js";

/** The session `sub` is the only identity the service gets (S05, S10). A body never names the sender or the role. */
const sessionSub = (c: Context): string => (c.get("user") as RequestUser).id;

export const listRepliesHandler = async (c: Context) => {
    const { number } = getValidated<ParamTicketDTO>(c, "param");
    const query = getValidated<QueryTicketReplyDTO>(c, "query");
    return sendSuccess(c, await replyService.listReplies(sessionSub(c), number, query), 200);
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
    const reply = await replyService.postReply(sessionSub(c), number, parsed.data, files);
    if (!reply.replayed) await logActivity(c, "CREATE", `Balasan tiket TKT-${number}`);
    return sendSuccess(c, reply, reply.replayed ? 200 : 201);
};
