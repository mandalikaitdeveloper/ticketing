import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { PayloadTooLargeError } from "../../../lib/errors.js";
import { PERMISSIONS } from "../../../lib/permissions.js";
import { validate } from "../../../lib/validator.js";
import { requirePerm, requireRole } from "../../../middleware/permission.js";
import type { RequestUser } from "../../../types/index.js";
import { cancelHandler, categoriesHandler, changesHandler, createHandler, detailHandler, editHandler, listHandler } from "./ticket.controller.js";
import {
    ParamTicketSchema, QueryTicketChangeSchema, QueryTicketSchema, RequestTicketCancelSchema, RequestTicketCreateSchema,
    RequestTicketEditSchema,
} from "./ticket.schema.js";

const ticketRoute = new Hono<{ Variables: { user: RequestUser } }>();

// The Requester gate of every route (flow.md → Access gate, N5, S01, S20): the key, then the derived role.
// requirePerm lets an is_system account and a person with two role keys pass; requireRole refuses both.
// Each registration names requirePerm itself: the BSEC001 scan reads every registration (no shared array).

// S06: a ticket body holds four short fields, so 32 KiB is far above any valid request.
const MAX_BODY_BYTES = 32 * 1024;
const limitBody = bodyLimit({
    maxSize: MAX_BODY_BYTES,
    onError: () => {
        throw new PayloadTooLargeError("Request body exceeds 32 KiB");
    },
});

ticketRoute.get("/", requirePerm(PERMISSIONS.ticketing.roleRequester), requireRole("requester"), validate("query", QueryTicketSchema), listHandler);
ticketRoute.post("/", requirePerm(PERMISSIONS.ticketing.roleRequester), requireRole("requester"), limitBody, validate("json", RequestTicketCreateSchema), createHandler);
// A static path before `/:number`, so a word never reaches the ticket lookup (api.md).
ticketRoute.get("/categories", requirePerm(PERMISSIONS.ticketing.roleRequester), requireRole("requester"), categoriesHandler);
ticketRoute.get("/:number", requirePerm(PERMISSIONS.ticketing.roleRequester), requireRole("requester"), validate("param", ParamTicketSchema), detailHandler);
ticketRoute.get(
    "/:number/changes",
    requirePerm(PERMISSIONS.ticketing.roleRequester),
    requireRole("requester"),
    validate("param", ParamTicketSchema),
    validate("query", QueryTicketChangeSchema),
    changesHandler,
);
ticketRoute.patch(
    "/:number",
    requirePerm(PERMISSIONS.ticketing.roleRequester),
    requireRole("requester"),
    limitBody,
    validate("param", ParamTicketSchema),
    validate("json", RequestTicketEditSchema),
    editHandler,
);
ticketRoute.post(
    "/:number/cancel",
    requirePerm(PERMISSIONS.ticketing.roleRequester),
    requireRole("requester"),
    limitBody,
    validate("param", ParamTicketSchema),
    validate("json", RequestTicketCancelSchema),
    cancelHandler,
);

export default ticketRoute;
