import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { PayloadTooLargeError } from "../../../lib/errors.js";
import { PERMISSIONS } from "../../../lib/permissions.js";
import { validate } from "../../../lib/validator.js";
import { requireAnyPerm, requirePerm, requireRole } from "../../../middleware/permission.js";
import type { RequestUser } from "../../../types/index.js";
import { limitUpload } from "./internal/body-limit.shared.js";
import replyRoute from "./reply/reply.route.js";
import summaryRoute from "./summary/summary.route.js";
import workRoute from "./work/work.route.js";
import {
    assignHandler, cancelHandler, categoriesHandler, changePriorityHandler, changesHandler, changeTypeHandler, createHandler, detailHandler,
    editHandler, listHandler, queueHandler, reassignHandler, rejectHandler, suggestionHandler,
} from "./ticket.controller.js";
import {
    ParamTicketSchema, QueryTicketAssignmentSchema, QueryTicketChangeSchema, QueryTicketSchema, QueryTicketTargetSuggestionSchema,
    RequestTicketAssignSchema, RequestTicketCancelSchema, RequestTicketChangePrioritySchema, RequestTicketChangeTypeSchema,
    RequestTicketEditSchema, RequestTicketReassignSchema, RequestTicketRejectSchema,
} from "./ticket.schema.js";

const ticketRoute = new Hono<{ Variables: { user: RequestUser } }>();

// Three gates (api.md → Gates, N6, S01, S20). Each registration names its guards itself: the BSEC001 scan reads every
// registration (no shared array).
//  - Requester gate (S2): requirePerm(requester key), then requireRole("requester"). requirePerm lets an is_system account
//    and a person with two role keys pass; requireRole refuses both (AC68).
//  - IT Admin gate (S5): requirePerm(IT Admin key), then requireRole("it_admin"). The role check runs before any lookup (AB1).
//  - Ticket reader gate (S5, widened by S6): requireAnyPerm(requester key, IT Staff key, IT Admin key), then
//    requireRole("requester", "it_staff", "it_admin"). The service scopes by role: the Requester reads own tickets, the IT Staff
//    the tickets assigned to that person now, the IT Admin any ticket (AB18, S6 BR3).
//  - The categories read keeps the S5 gate (Requester and IT Admin). The IT Staff has no screen that needs it.

// S06: a ticket body holds a few short fields, so 32 KiB is far above any valid request.
const MAX_BODY_BYTES = 32 * 1024;
const limitBody = bodyLimit({
    maxSize: MAX_BODY_BYTES,
    onError: () => {
        throw new PayloadTooLargeError("Request body exceeds 32 KiB");
    },
});

ticketRoute.get("/", requirePerm(PERMISSIONS.ticketing.roleRequester), requireRole("requester"), validate("query", QueryTicketSchema), listHandler);
// The create is multipart since S3 (N2, H06): 16 MiB, and the controller parses the text parts with RequestTicketCreateSchema.
ticketRoute.post("/", requirePerm(PERMISSIONS.ticketing.roleRequester), requireRole("requester"), limitUpload, createHandler);

// Static paths before `/:number`, so a word never reaches the ticket lookup (api.md).
ticketRoute.get("/assignments", requirePerm(PERMISSIONS.ticketing.roleItAdmin), requireRole("it_admin"), validate("query", QueryTicketAssignmentSchema), queueHandler);
ticketRoute.get("/categories", requireAnyPerm(PERMISSIONS.ticketing.roleRequester, PERMISSIONS.ticketing.roleItAdmin), requireRole("requester", "it_admin"), categoriesHandler);

// The work endpoints (S6): `/worklist` and the five actions. Mounted before `/:number`, so the word `worklist` never reaches the lookup.
ticketRoute.route("/", workRoute);

// The summary reads (S7): `/counters` and `/dashboard/*`. Mounted before `/:number`, so `counters` never reaches the lookup.
ticketRoute.route("/", summaryRoute);

ticketRoute.get(
    "/:number",
    requireAnyPerm(PERMISSIONS.ticketing.roleRequester, PERMISSIONS.ticketing.roleItStaff, PERMISSIONS.ticketing.roleItAdmin),
    requireRole("requester", "it_staff", "it_admin"),
    validate("param", ParamTicketSchema),
    detailHandler,
);
ticketRoute.get(
    "/:number/changes",
    requireAnyPerm(PERMISSIONS.ticketing.roleRequester, PERMISSIONS.ticketing.roleItStaff, PERMISSIONS.ticketing.roleItAdmin),
    requireRole("requester", "it_staff", "it_admin"),
    validate("param", ParamTicketSchema),
    validate("query", QueryTicketChangeSchema),
    changesHandler,
);
ticketRoute.get(
    "/:number/target-suggestion",
    requirePerm(PERMISSIONS.ticketing.roleItAdmin),
    requireRole("it_admin"),
    validate("param", ParamTicketSchema),
    validate("query", QueryTicketTargetSuggestionSchema),
    suggestionHandler,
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
ticketRoute.post(
    "/:number/assign",
    requirePerm(PERMISSIONS.ticketing.roleItAdmin),
    requireRole("it_admin"),
    limitBody,
    validate("param", ParamTicketSchema),
    validate("json", RequestTicketAssignSchema),
    assignHandler,
);
ticketRoute.post(
    "/:number/reassign",
    requirePerm(PERMISSIONS.ticketing.roleItAdmin),
    requireRole("it_admin"),
    limitBody,
    validate("param", ParamTicketSchema),
    validate("json", RequestTicketReassignSchema),
    reassignHandler,
);
ticketRoute.post(
    "/:number/reject",
    requirePerm(PERMISSIONS.ticketing.roleItAdmin),
    requireRole("it_admin"),
    limitBody,
    validate("param", ParamTicketSchema),
    validate("json", RequestTicketRejectSchema),
    rejectHandler,
);
ticketRoute.post(
    "/:number/change-type",
    requirePerm(PERMISSIONS.ticketing.roleItAdmin),
    requireRole("it_admin"),
    limitBody,
    validate("param", ParamTicketSchema),
    validate("json", RequestTicketChangeTypeSchema),
    changeTypeHandler,
);
ticketRoute.post(
    "/:number/change-priority",
    requirePerm(PERMISSIONS.ticketing.roleItAdmin),
    requireRole("it_admin"),
    limitBody,
    validate("param", ParamTicketSchema),
    validate("json", RequestTicketChangePrioritySchema),
    changePriorityHandler,
);

// The reply and attachment endpoints of a ticket (S3). Their paths have more than one segment after the number, so they
// never meet `/:number`. The replyRoute registrations name the Requester gate themselves (BSEC001).
ticketRoute.route("/", replyRoute);

export default ticketRoute;
