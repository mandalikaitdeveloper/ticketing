import { Hono } from "hono";
import { PERMISSIONS } from "../../../../lib/permissions.js";
import { validate } from "../../../../lib/validator.js";
import { requireAnyPerm, requirePerm, requireRole } from "../../../../middleware/permission.js";
import type { RequestUser } from "../../../../types/index.js";
import { limitDeleteBody, limitLinkBody, limitUpload } from "../internal/body-limit.shared.js";
import { ParamTicketSchema } from "../ticket.schema.js";
import { deleteAttachmentHandler, deleteReplyHandler, linkHandler, listRepliesHandler, postReplyHandler } from "./reply.controller.js";
import {
    ParamTicketAttachmentSchema, ParamTicketReplySchema, QueryTicketReplySchema, RequestTicketAttachmentDeleteSchema,
    RequestTicketReplyDeleteSchema,
} from "./reply.schema.js";

/**
 * The reply endpoints of a ticket (api.md → Endpoints), mounted by the ticket route. Every registration names its gate
 * itself (S01, BSEC001). The thread read, the thread post, and the file link use the ticket reader gate of S6: the Requester,
 * the IT Staff, and the IT Admin, scoped by role in the service (S05, S6 BR3). The two delete routes keep the Requester gate
 * (S6 BR17): `requirePerm` then `requireRole("requester")`.
 */
const replyRoute = new Hono<{ Variables: { user: RequestUser } }>();

replyRoute.get(
    "/:number/replies",
    requireAnyPerm(PERMISSIONS.ticketing.roleRequester, PERMISSIONS.ticketing.roleItStaff, PERMISSIONS.ticketing.roleItAdmin),
    requireRole("requester", "it_staff", "it_admin"),
    validate("param", ParamTicketSchema),
    validate("query", QueryTicketReplySchema),
    listRepliesHandler,
);
replyRoute.post(
    "/:number/replies",
    requireAnyPerm(PERMISSIONS.ticketing.roleRequester, PERMISSIONS.ticketing.roleItStaff, PERMISSIONS.ticketing.roleItAdmin),
    requireRole("requester", "it_staff", "it_admin"),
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
    requireAnyPerm(PERMISSIONS.ticketing.roleRequester, PERMISSIONS.ticketing.roleItStaff, PERMISSIONS.ticketing.roleItAdmin),
    requireRole("requester", "it_staff", "it_admin"),
    limitLinkBody,
    validate("param", ParamTicketAttachmentSchema),
    linkHandler,
);

export default replyRoute;
