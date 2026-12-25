import { Hono } from "hono";
import { PERMISSIONS } from "../../../../lib/permissions.js";
import { validate } from "../../../../lib/validator.js";
import { requireAnyPerm } from "../../../../middleware/permission.js";
import type { RequestUser } from "../../../../types/index.js";
import { limitDeleteBody } from "../internal/body-limit.shared.js";
import {
    addCardHandler, addColumnHandler, createBoardHandler, deleteCardHandler, deleteColumnHandler, getBoardHandler, markColumnDoneHandler,
    moveCardHandler, moveColumnHandler, renameColumnHandler, updateCardHandler,
} from "./board.controller.js";
import {
    ParamTicketBoardCardSchema, ParamTicketBoardColumnSchema, ParamTicketBoardSchema,
    RequestTicketBoardCardCreateSchema, RequestTicketBoardCardMoveSchema, RequestTicketBoardCardUpdateSchema,
    RequestTicketBoardColumnCreateSchema, RequestTicketBoardColumnDoneSchema, RequestTicketBoardColumnMoveSchema,
    RequestTicketBoardColumnRenameSchema, RequestTicketBoardCreateSchema,
} from "./board.schema.js";

/**
 * The board endpoints of a ticket (docs/modules/ticket/board/api.md → Gate), mounted by the ticket route like `work` and `reply`.
 * Each registration names its keys itself (S01, BSEC001). The key guard runs before any row read (403). The service then builds the
 * row scope from the keys: the `board` family decides the read (404 outside it), the `boardEdit` family decides a write (403).
 *  - Read: `ticket:read-all` or `ticket:read-assigned`. A Requester with only `ticket:read-own` gets 403 here (BR4).
 *  - Every write: `ticket:work` or `ticket:assign`.
 * The JSON bodies hold a few short fields, so every write takes the 32 KiB limit (S06).
 */
const boardRoute = new Hono<{ Variables: { user: RequestUser } }>();

boardRoute.get(
    "/:number/board",
    requireAnyPerm(PERMISSIONS.ticketing.ticketReadAll, PERMISSIONS.ticketing.ticketReadAssigned),
    validate("param", ParamTicketBoardSchema),
    getBoardHandler,
);
boardRoute.post(
    "/:number/board",
    requireAnyPerm(PERMISSIONS.ticketing.ticketWork, PERMISSIONS.ticketing.ticketAssign),
    limitDeleteBody,
    validate("param", ParamTicketBoardSchema),
    validate("json", RequestTicketBoardCreateSchema),
    createBoardHandler,
);
boardRoute.post(
    "/:number/board/columns",
    requireAnyPerm(PERMISSIONS.ticketing.ticketWork, PERMISSIONS.ticketing.ticketAssign),
    limitDeleteBody,
    validate("param", ParamTicketBoardSchema),
    validate("json", RequestTicketBoardColumnCreateSchema),
    addColumnHandler,
);
boardRoute.patch(
    "/:number/board/columns/:column_id",
    requireAnyPerm(PERMISSIONS.ticketing.ticketWork, PERMISSIONS.ticketing.ticketAssign),
    limitDeleteBody,
    validate("param", ParamTicketBoardColumnSchema),
    validate("json", RequestTicketBoardColumnRenameSchema),
    renameColumnHandler,
);
boardRoute.post(
    "/:number/board/columns/:column_id/move",
    requireAnyPerm(PERMISSIONS.ticketing.ticketWork, PERMISSIONS.ticketing.ticketAssign),
    limitDeleteBody,
    validate("param", ParamTicketBoardColumnSchema),
    validate("json", RequestTicketBoardColumnMoveSchema),
    moveColumnHandler,
);
boardRoute.post(
    "/:number/board/columns/:column_id/done",
    requireAnyPerm(PERMISSIONS.ticketing.ticketWork, PERMISSIONS.ticketing.ticketAssign),
    limitDeleteBody,
    validate("param", ParamTicketBoardColumnSchema),
    validate("json", RequestTicketBoardColumnDoneSchema),
    markColumnDoneHandler,
);
boardRoute.delete(
    "/:number/board/columns/:column_id",
    requireAnyPerm(PERMISSIONS.ticketing.ticketWork, PERMISSIONS.ticketing.ticketAssign),
    limitDeleteBody,
    validate("param", ParamTicketBoardColumnSchema),
    deleteColumnHandler,
);
boardRoute.post(
    "/:number/board/cards",
    requireAnyPerm(PERMISSIONS.ticketing.ticketWork, PERMISSIONS.ticketing.ticketAssign),
    limitDeleteBody,
    validate("param", ParamTicketBoardSchema),
    validate("json", RequestTicketBoardCardCreateSchema),
    addCardHandler,
);
boardRoute.patch(
    "/:number/board/cards/:card_id",
    requireAnyPerm(PERMISSIONS.ticketing.ticketWork, PERMISSIONS.ticketing.ticketAssign),
    limitDeleteBody,
    validate("param", ParamTicketBoardCardSchema),
    validate("json", RequestTicketBoardCardUpdateSchema),
    updateCardHandler,
);
boardRoute.post(
    "/:number/board/cards/:card_id/move",
    requireAnyPerm(PERMISSIONS.ticketing.ticketWork, PERMISSIONS.ticketing.ticketAssign),
    limitDeleteBody,
    validate("param", ParamTicketBoardCardSchema),
    validate("json", RequestTicketBoardCardMoveSchema),
    moveCardHandler,
);
boardRoute.delete(
    "/:number/board/cards/:card_id",
    requireAnyPerm(PERMISSIONS.ticketing.ticketWork, PERMISSIONS.ticketing.ticketAssign),
    limitDeleteBody,
    validate("param", ParamTicketBoardCardSchema),
    deleteCardHandler,
);

export default boardRoute;
