import { Hono } from "hono";
import { PERMISSIONS } from "../../../../lib/permissions.js";
import { validate } from "../../../../lib/validator.js";
import { requireAnyPerm, requirePerm } from "../../../../middleware/permission.js";
import type { RequestUser } from "../../../../types/index.js";
import { limitDeleteBody, limitLinkBody, limitUpload } from "../internal/body-limit.shared.js";
import { ParamTicketSchema } from "../ticket.schema.js";
import { deleteAttachmentHandler, deleteReplyHandler, linkHandler, listRepliesHandler, postReplyHandler } from "./reply.controller.js";
import {
    ParamTicketAttachmentSchema, ParamTicketReplySchema, QueryTicketReplySchema, RequestTicketAttachmentDeleteSchema,
    RequestTicketReplyDeleteSchema,
} from "./reply.schema.js";

/**
 * The reply endpoints of a ticket (api.md → Guard per route), mounted by the ticket route. Every registration names its keys
 * itself (S01, BSEC001). The thread read and the file link use the three read keys. The thread post uses the three reply keys.
 * The service builds the row scope from the keys that the person holds and answers 404 outside it (rbac BR4, BR5). The two delete
 * routes use `ticket:reply-own` and the own rows only (BR25).
 */
const replyRoute = new Hono<{ Variables: { user: RequestUser } }>();

replyRoute.get(
    "/:number/replies",
    requireAnyPerm(PERMISSIONS.ticketing.ticketReadOwn, PERMISSIONS.ticketing.ticketReadAssigned, PERMISSIONS.ticketing.ticketReadAll),
    validate("param", ParamTicketSchema),
    validate("query", QueryTicketReplySchema),
    listRepliesHandler,
);
replyRoute.post(
    "/:number/replies",
    requireAnyPerm(PERMISSIONS.ticketing.ticketReplyOwn, PERMISSIONS.ticketing.ticketReplyAssigned, PERMISSIONS.ticketing.ticketReplyAll),
    limitUpload,
    validate("param", ParamTicketSchema),
    postReplyHandler,
);
replyRoute.delete(
    "/:number/replies/:reply_id",
    requirePerm(PERMISSIONS.ticketing.ticketReplyOwn),
    limitDeleteBody,
    validate("param", ParamTicketReplySchema),
    validate("json", RequestTicketReplyDeleteSchema),
    deleteReplyHandler,
);
replyRoute.delete(
    "/:number/attachments/:attachment_id",
    requirePerm(PERMISSIONS.ticketing.ticketReplyOwn),
    limitDeleteBody,
    validate("param", ParamTicketAttachmentSchema),
    validate("json", RequestTicketAttachmentDeleteSchema),
    deleteAttachmentHandler,
);
// A POST, not a GET: it writes the link row, its answer is a bearer token, and a prefetch must never issue a link (api.md).
replyRoute.post(
    "/:number/attachments/:attachment_id/links",
    requireAnyPerm(PERMISSIONS.ticketing.ticketReadOwn, PERMISSIONS.ticketing.ticketReadAssigned, PERMISSIONS.ticketing.ticketReadAll),
    limitLinkBody,
    validate("param", ParamTicketAttachmentSchema),
    linkHandler,
);

export default replyRoute;
