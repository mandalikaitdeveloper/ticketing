import { Hono } from "hono";
import { PERMISSIONS } from "../../../../lib/permissions.js";
import { validate } from "../../../../lib/validator.js";
import { requirePerm, requireRole } from "../../../../middleware/permission.js";
import type { RequestUser } from "../../../../types/index.js";
import { limitDeleteBody, limitLinkBody, limitUpload } from "../internal/body-limit.shared.js";
import { ParamTicketSchema } from "../ticket.schema.js";
import { deleteAttachmentHandler, deleteReplyHandler, linkHandler, listRepliesHandler, postReplyHandler } from "./reply.controller.js";
import {
    ParamTicketAttachmentSchema, ParamTicketReplySchema, QueryTicketReplySchema, RequestTicketAttachmentDeleteSchema,
    RequestTicketReplyDeleteSchema,
} from "./reply.schema.js";

/**
 * The reply endpoints of a ticket (api.md → Endpoints), mounted by the ticket route. Every registration names the Requester
 * gate itself: `requirePerm` then `requireRole("requester")` (S01, BSEC001). A route that names a ticket reads and writes
 * only an own ticket; the service scopes by the requester (S05).
 */
const replyRoute = new Hono<{ Variables: { user: RequestUser } }>();

replyRoute.get(
    "/:number/replies",
    requirePerm(PERMISSIONS.ticketing.roleRequester),
    requireRole("requester"),
    validate("param", ParamTicketSchema),
    validate("query", QueryTicketReplySchema),
    listRepliesHandler,
);
replyRoute.post(
    "/:number/replies",
    requirePerm(PERMISSIONS.ticketing.roleRequester),
    requireRole("requester"),
    limitUpload,
    validate("param", ParamTicketSchema),
    postReplyHandler,
);

replyRoute.delete(
    "/:number/replies/:reply_id",
    requirePerm(PERMISSIONS.ticketing.roleRequester),
    requireRole("requester"),
    limitDeleteBody,
    validate("param", ParamTicketReplySchema),
    validate("json", RequestTicketReplyDeleteSchema),
    deleteReplyHandler,
);
replyRoute.delete(
    "/:number/attachments/:attachment_id",
    requirePerm(PERMISSIONS.ticketing.roleRequester),
    requireRole("requester"),
    limitDeleteBody,
    validate("param", ParamTicketAttachmentSchema),
    validate("json", RequestTicketAttachmentDeleteSchema),
    deleteAttachmentHandler,
);
// A POST, not a GET: it writes the link row, its answer is a bearer token, and a prefetch must never issue a link (api.md).
replyRoute.post(
    "/:number/attachments/:attachment_id/links",
    requirePerm(PERMISSIONS.ticketing.roleRequester),
    requireRole("requester"),
    limitLinkBody,
    validate("param", ParamTicketAttachmentSchema),
    linkHandler,
);

export default replyRoute;
