import { Hono } from "hono";
import { PERMISSIONS } from "../../../../lib/permissions.js";
import { validate } from "../../../../lib/validator.js";
import { requireAnyPerm, requirePerm, requireRole } from "../../../../middleware/permission.js";
import type { RequestUser } from "../../../../types/index.js";
import { limitDeleteBody, limitUpload } from "../internal/body-limit.shared.js";
import { ParamTicketSchema } from "../ticket.schema.js";
import { closeHandler, closeNoResponseHandler, reopenHandler, requestInfoHandler, resolveHandler, startHandler, worklistHandler } from "./work.controller.js";
import { QueryTicketWorklistSchema, RequestTicketCloseNoResponseSchema, RequestTicketCloseSchema, RequestTicketStartSchema } from "./work.schema.js";

/**
 * The work endpoints of the assignee (api.md → Endpoints), mounted by the ticket route before `/:number`.
 * Each registration names its gate itself (S01, BSEC001). The role check runs before any ticket lookup (AB4).
 *  - Worker gate: `requirePerm(IT Staff key)`, `requireRole("it_staff", "it_admin")`. The service then needs the real key and the assignment.
 *  - Close gate: `requireAnyPerm(IT Staff key, IT Admin key)`, `requireRole("it_staff", "it_admin")`.
 *  - Requester gate (S2): reopen.
 * The JSON routes take 32 KiB. The multipart routes take the 16 MiB of the S3 post (S06).
 */
const workRoute = new Hono<{ Variables: { user: RequestUser } }>();

workRoute.get(
    "/worklist",
    requirePerm(PERMISSIONS.ticketing.roleItStaff),
    requireRole("it_staff", "it_admin"),
    validate("query", QueryTicketWorklistSchema),
    worklistHandler,
);
workRoute.post(
    "/:number/start",
    requirePerm(PERMISSIONS.ticketing.roleItStaff),
    requireRole("it_staff", "it_admin"),
    limitDeleteBody,
    validate("param", ParamTicketSchema),
    validate("json", RequestTicketStartSchema),
    startHandler,
);
workRoute.post(
    "/:number/request-info",
    requirePerm(PERMISSIONS.ticketing.roleItStaff),
    requireRole("it_staff", "it_admin"),
    limitUpload,
    validate("param", ParamTicketSchema),
    requestInfoHandler,
);
workRoute.post(
    "/:number/resolve",
    requirePerm(PERMISSIONS.ticketing.roleItStaff),
    requireRole("it_staff", "it_admin"),
    limitUpload,
    validate("param", ParamTicketSchema),
    resolveHandler,
);
workRoute.post(
    "/:number/reopen",
    requirePerm(PERMISSIONS.ticketing.roleRequester),
    requireRole("requester"),
    limitUpload,
    validate("param", ParamTicketSchema),
    reopenHandler,
);
workRoute.post(
    "/:number/close",
    requireAnyPerm(PERMISSIONS.ticketing.roleItStaff, PERMISSIONS.ticketing.roleItAdmin),
    requireRole("it_staff", "it_admin"),
    limitDeleteBody,
    validate("param", ParamTicketSchema),
    validate("json", RequestTicketCloseSchema),
    closeHandler,
);
workRoute.post(
    "/:number/close-without-response",
    requireAnyPerm(PERMISSIONS.ticketing.roleItStaff, PERMISSIONS.ticketing.roleItAdmin),
    requireRole("it_staff", "it_admin"),
    limitDeleteBody,
    validate("param", ParamTicketSchema),
    validate("json", RequestTicketCloseNoResponseSchema),
    closeNoResponseHandler,
);

export default workRoute;
