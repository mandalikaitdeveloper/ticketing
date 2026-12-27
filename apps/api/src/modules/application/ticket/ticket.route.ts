import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { PayloadTooLargeError } from "../../../lib/errors.js";
import { PERMISSIONS } from "../../../lib/permissions.js";
import { validate } from "../../../lib/validator.js";
import { requireAnyPerm, requirePerm } from "../../../middleware/permission.js";
import type { RequestUser } from "../../../types/index.js";
import boardRoute from "./board/board.route.js";
import { limitUpload } from "./internal/body-limit.shared.js";
import replyRoute from "./reply/reply.route.js";
import summaryRoute from "./summary/summary.route.js";
import workRoute from "./work/work.route.js";
import {
    assigneesHandler, assignHandler, cancelHandler, categoriesHandler, changePriorityHandler, changesHandler, changeTypeHandler, createHandler, detailHandler,
    editHandler, listHandler, queueHandler, reassignHandler, rejectHandler, suggestionHandler,
} from "./ticket.controller.js";
import {
    ParamTicketSchema, QueryTicketAssignmentSchema, QueryTicketChangeSchema, QueryTicketSchema, QueryTicketTargetSuggestionSchema,
    RequestTicketAssignSchema, RequestTicketCancelSchema, RequestTicketChangePrioritySchema, RequestTicketChangeTypeSchema,
    RequestTicketEditSchema, RequestTicketReassignSchema, RequestTicketRejectSchema,
} from "./ticket.schema.js";

const ticketRoute = new Hono<{ Variables: { user: RequestUser } }>();

// One key for each action (docs/modules/rbac/api.md → Guard per route, N1, S01). The order on a route is the key guard, then
// `validate`, then the handler. No role check follows the key. Each registration names its guard itself: the BSEC001 scan reads
// every registration (no shared array). The service builds the data scope from the keys that the person holds (BR3, BR4):
//  - Reads of one ticket (`/:number`, `/:number/changes`): any of the three read keys; a ticket outside the union answers 404 (BR5).
//  - Own-row actions (edit, cancel): the `-own` key; the row lock filters `requester_id` (404 otherwise).
//  - All-row actions (assign, reassign, change-priority, reject, change-type, target suggestion): the action key; no row filter.

// S06: a ticket body holds a few short fields, so 32 KiB is far above any valid request.
const MAX_BODY_BYTES = 32 * 1024;
const limitBody = bodyLimit({
    maxSize: MAX_BODY_BYTES,
    onError: () => {
        throw new PayloadTooLargeError("Request body exceeds 32 KiB");
    },
});

ticketRoute.get("/", requirePerm(PERMISSIONS.ticketing.ticketReadOwn), validate("query", QueryTicketSchema), listHandler);
// The create is multipart since S3 (N2, H06): 16 MiB, and the controller parses the text parts with RequestTicketCreateSchema.
ticketRoute.post("/", requirePerm(PERMISSIONS.ticketing.ticketCreate), limitUpload, createHandler);

// Static paths before `/:number`, so a word never reaches the ticket lookup (api.md).
ticketRoute.get("/assignments", requirePerm(PERMISSIONS.ticketing.ticketReadAll), validate("query", QueryTicketAssignmentSchema), queueHandler);
ticketRoute.get("/assignees", requirePerm(PERMISSIONS.ticketing.ticketAssign), assigneesHandler);
ticketRoute.get("/categories", requirePerm(PERMISSIONS.ticketing.categoryRead), categoriesHandler);

// The work endpoints (S6): `/worklist` and the five actions. Mounted before `/:number`, so the word `worklist` never reaches the lookup.
ticketRoute.route("/", workRoute);

// The board endpoints (`/:number/board...`). Their paths have more than one segment after the number, so they never meet `/:number`.
ticketRoute.route("/", boardRoute);

// The summary reads (S7): `/counters` and `/dashboard/*`. Mounted before `/:number`, so `counters` never reaches the lookup.
ticketRoute.route("/", summaryRoute);

ticketRoute.get(
    "/:number",
    requireAnyPerm(PERMISSIONS.ticketing.ticketReadOwn, PERMISSIONS.ticketing.ticketReadAssigned, PERMISSIONS.ticketing.ticketReadAll),
    validate("param", ParamTicketSchema),
    detailHandler,
);
ticketRoute.get(
    "/:number/changes",
    requireAnyPerm(PERMISSIONS.ticketing.ticketReadOwn, PERMISSIONS.ticketing.ticketReadAssigned, PERMISSIONS.ticketing.ticketReadAll),
    validate("param", ParamTicketSchema),
    validate("query", QueryTicketChangeSchema),
    changesHandler,
);
ticketRoute.get(
    "/:number/target-suggestion",
    requirePerm(PERMISSIONS.ticketing.ticketAssign),
    validate("param", ParamTicketSchema),
    validate("query", QueryTicketTargetSuggestionSchema),
    suggestionHandler,
);
ticketRoute.patch(
    "/:number",
    requirePerm(PERMISSIONS.ticketing.ticketUpdateOwn),
    limitBody,
    validate("param", ParamTicketSchema),
    validate("json", RequestTicketEditSchema),
    editHandler,
);
ticketRoute.post(
    "/:number/cancel",
    requirePerm(PERMISSIONS.ticketing.ticketCancelOwn),
    limitBody,
    validate("param", ParamTicketSchema),
    validate("json", RequestTicketCancelSchema),
    cancelHandler,
);
ticketRoute.post(
    "/:number/assign",
    requirePerm(PERMISSIONS.ticketing.ticketAssign),
    limitBody,
    validate("param", ParamTicketSchema),
    validate("json", RequestTicketAssignSchema),
    assignHandler,
);
ticketRoute.post(
    "/:number/reassign",
    requirePerm(PERMISSIONS.ticketing.ticketAssign),
    limitBody,
    validate("param", ParamTicketSchema),
    validate("json", RequestTicketReassignSchema),
    reassignHandler,
);
ticketRoute.post(
    "/:number/reject",
    requirePerm(PERMISSIONS.ticketing.ticketReject),
    limitBody,
    validate("param", ParamTicketSchema),
    validate("json", RequestTicketRejectSchema),
    rejectHandler,
);
ticketRoute.post(
    "/:number/change-type",
    requirePerm(PERMISSIONS.ticketing.ticketReclassify),
    limitBody,
    validate("param", ParamTicketSchema),
    validate("json", RequestTicketChangeTypeSchema),
    changeTypeHandler,
);
ticketRoute.post(
    "/:number/change-priority",
    requirePerm(PERMISSIONS.ticketing.ticketAssign),
    limitBody,
    validate("param", ParamTicketSchema),
    validate("json", RequestTicketChangePrioritySchema),
    changePriorityHandler,
);

// The reply and attachment endpoints of a ticket (S3). Their paths have more than one segment after the number, so they
// never meet `/:number`. The replyRoute registrations name their reply or read keys themselves (BSEC001).
ticketRoute.route("/", replyRoute);

export default ticketRoute;
