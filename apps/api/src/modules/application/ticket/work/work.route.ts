import { Hono } from "hono";
import { PERMISSIONS } from "../../../../lib/permissions.js";
import { validate } from "../../../../lib/validator.js";
import { requireAnyPerm, requirePerm } from "../../../../middleware/permission.js";
import type { RequestUser } from "../../../../types/index.js";
import { limitDeleteBody, limitUpload } from "../internal/body-limit.shared.js";
import { ParamTicketSchema } from "../ticket.schema.js";
import { closeHandler, closeNoResponseHandler, reopenHandler, requestInfoHandler, resolveHandler, startHandler, worklistHandler } from "./work.controller.js";
import { QueryTicketWorklistSchema, RequestTicketCloseNoResponseSchema, RequestTicketCloseSchema, RequestTicketStartSchema } from "./work.schema.js";

/**
 * The work endpoints of the assignee (api.md → Guard per route), mounted by the ticket route before `/:number`.
 * Each registration names its key itself (S01, BSEC001). The key check runs before any ticket lookup (AB4); the service then
 * builds the row scope from the keys (assigned or all rows, own rows for reopen) and answers 404 outside it (BR5).
 *  - Worklist: `ticket:read-assigned`. Start, request info, resolve: `ticket:work` (assigned rows only).
 *  - Close and close without response: `ticket:close-assigned` or `ticket:close-all`.
 *  - Reopen: `ticket:reopen-own` (own rows).
 * The JSON routes take 32 KiB. The multipart routes take the 16 MiB of the S3 post (S06).
 */
const workRoute = new Hono<{ Variables: { user: RequestUser } }>();

workRoute.get(
    "/worklist",
    requirePerm(PERMISSIONS.ticketing.ticketReadAssigned),
    validate("query", QueryTicketWorklistSchema),
    worklistHandler,
);
workRoute.post(
    "/:number/start",
    requirePerm(PERMISSIONS.ticketing.ticketWork),
    limitDeleteBody,
    validate("param", ParamTicketSchema),
    validate("json", RequestTicketStartSchema),
    startHandler,
);
workRoute.post(
    "/:number/request-info",
    requirePerm(PERMISSIONS.ticketing.ticketWork),
    limitUpload,
    validate("param", ParamTicketSchema),
    requestInfoHandler,
);
workRoute.post(
    "/:number/resolve",
    requirePerm(PERMISSIONS.ticketing.ticketWork),
    limitUpload,
    validate("param", ParamTicketSchema),
    resolveHandler,
);
workRoute.post(
    "/:number/reopen",
    requirePerm(PERMISSIONS.ticketing.ticketReopenOwn),
    limitUpload,
    validate("param", ParamTicketSchema),
    reopenHandler,
);
workRoute.post(
    "/:number/close",
    requireAnyPerm(PERMISSIONS.ticketing.ticketCloseAssigned, PERMISSIONS.ticketing.ticketCloseAll),
    limitDeleteBody,
    validate("param", ParamTicketSchema),
    validate("json", RequestTicketCloseSchema),
    closeHandler,
);
workRoute.post(
    "/:number/close-without-response",
    requireAnyPerm(PERMISSIONS.ticketing.ticketCloseAssigned, PERMISSIONS.ticketing.ticketCloseAll),
    limitDeleteBody,
    validate("param", ParamTicketSchema),
    validate("json", RequestTicketCloseNoResponseSchema),
    closeNoResponseHandler,
);

export default workRoute;
