/**
 * The route-key table of README BR18 and AC23 (docs/modules/rbac/api.md → Guard per route). One row per route registration of the
 * `application` modules that carry a permission guard. The arch test `rbac-keys.arch.test.ts` compares it with the route files, and
 * the route test `route-keys.route.test.ts` calls each row with no token (401), with no key (403), and with its keys (not 401, not 403).
 * Every route under `modules/application/` is a row, except the self-service routes of `me/` (S01 exception). `modules/auth/` has no
 * `requirePerm` by design.
 */
export type RouteKeyRow = {
    /** The route file, relative to `apps/api/src`. */
    file: string;
    /** The mount prefix of the file under `/api/app`. */
    prefix: string;
    method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
    /** The path as the file registers it. */
    path: string;
    /** The leaf names of `PERMISSIONS.ticketing` that the guard lists. One key: `requirePerm`. Several keys: `requireAnyPerm`. */
    keys: readonly string[];
    /** The data scope of the service, in words (README BR3 to BR5, BR18). */
    scope: "none" | "own rows" | "assigned rows" | "all rows" | "union of the held keys" | "per card" | "own person";
};

const APP = "modules/application";
const READ_ANY = ["ticketReadOwn", "ticketReadAssigned", "ticketReadAll"] as const;
const REPLY_ANY = ["ticketReplyOwn", "ticketReplyAssigned", "ticketReplyAll"] as const;
const CLOSE_ANY = ["ticketCloseAssigned", "ticketCloseAll"] as const;
// The board (docs/modules/ticket/board/api.md → Gate): the read keys without `read-own`, and the two write keys.
const BOARD_READ = ["ticketReadAll", "ticketReadAssigned"] as const;
const BOARD_WRITE = ["ticketWork", "ticketAssign"] as const;

const route = (
    file: string,
    prefix: string,
    method: RouteKeyRow["method"],
    path: string,
    keys: readonly string[],
    scope: RouteKeyRow["scope"],
): RouteKeyRow => ({ file: `${APP}/${file}`, prefix, method, path, keys, scope });

const ticket = "ticket/ticket.route.ts";
const work = "ticket/work/work.route.ts";
const reply = "ticket/reply/reply.route.ts";
const board = "ticket/board/board.route.ts";
const summary = "ticket/summary/summary.route.ts";
const T = "/tickets";

export const ROUTE_KEY_TABLE: readonly RouteKeyRow[] = [
    // Ticket
    route(ticket, T, "GET", "/", ["ticketReadOwn"], "own rows"),
    route(ticket, T, "POST", "/", ["ticketCreate"], "own person"),
    route(ticket, T, "GET", "/assignments", ["ticketReadAll"], "all rows"),
    route(ticket, T, "GET", "/assignees", ["ticketAssign"], "none"),
    route(ticket, T, "GET", "/categories", ["categoryRead"], "none"),
    route(ticket, T, "GET", "/:number", READ_ANY, "union of the held keys"),
    route(ticket, T, "GET", "/:number/changes", READ_ANY, "union of the held keys"),
    route(ticket, T, "GET", "/:number/target-suggestion", ["ticketAssign"], "all rows"),
    route(ticket, T, "PATCH", "/:number", ["ticketUpdateOwn"], "own rows"),
    route(ticket, T, "POST", "/:number/cancel", ["ticketCancelOwn"], "own rows"),
    route(ticket, T, "POST", "/:number/assign", ["ticketAssign"], "all rows"),
    route(ticket, T, "POST", "/:number/reassign", ["ticketAssign"], "all rows"),
    route(ticket, T, "POST", "/:number/reject", ["ticketReject"], "all rows"),
    route(ticket, T, "POST", "/:number/change-type", ["ticketReclassify"], "all rows"),
    route(ticket, T, "POST", "/:number/change-priority", ["ticketAssign"], "all rows"),
    // Work
    route(work, T, "GET", "/worklist", ["ticketReadAssigned"], "assigned rows"),
    route(work, T, "POST", "/:number/start", ["ticketWork"], "assigned rows"),
    route(work, T, "POST", "/:number/request-info", ["ticketWork"], "assigned rows"),
    route(work, T, "POST", "/:number/resolve", ["ticketWork"], "assigned rows"),
    route(work, T, "POST", "/:number/reopen", ["ticketReopenOwn"], "own rows"),
    route(work, T, "POST", "/:number/close", CLOSE_ANY, "union of the held keys"),
    route(work, T, "POST", "/:number/close-without-response", CLOSE_ANY, "union of the held keys"),
    // Reply
    route(reply, T, "GET", "/:number/replies", READ_ANY, "union of the held keys"),
    route(reply, T, "POST", "/:number/replies", REPLY_ANY, "union of the held keys"),
    route(reply, T, "DELETE", "/:number/replies/:reply_id", ["ticketReplyOwn"], "own rows"),
    route(reply, T, "DELETE", "/:number/attachments/:attachment_id", ["ticketReplyOwn"], "own rows"),
    route(reply, T, "POST", "/:number/attachments/:attachment_id/links", READ_ANY, "union of the held keys"),
    // Board
    route(board, T, "GET", "/:number/board", BOARD_READ, "union of the held keys"),
    route(board, T, "POST", "/:number/board", BOARD_WRITE, "union of the held keys"),
    route(board, T, "POST", "/:number/board/columns", BOARD_WRITE, "union of the held keys"),
    route(board, T, "PATCH", "/:number/board/columns/:column_id", BOARD_WRITE, "union of the held keys"),
    route(board, T, "POST", "/:number/board/columns/:column_id/move", BOARD_WRITE, "union of the held keys"),
    route(board, T, "POST", "/:number/board/columns/:column_id/done", BOARD_WRITE, "union of the held keys"),
    route(board, T, "DELETE", "/:number/board/columns/:column_id", BOARD_WRITE, "union of the held keys"),
    route(board, T, "POST", "/:number/board/cards", BOARD_WRITE, "union of the held keys"),
    route(board, T, "PATCH", "/:number/board/cards/:card_id", BOARD_WRITE, "union of the held keys"),
    route(board, T, "POST", "/:number/board/cards/:card_id/move", BOARD_WRITE, "union of the held keys"),
    route(board, T, "DELETE", "/:number/board/cards/:card_id", BOARD_WRITE, "union of the held keys"),
    // Summary and dashboard
    route(summary, T, "GET", "/counters", READ_ANY, "per card"),
    route(summary, T, "GET", "/dashboard/status-counts", ["dashboardRead"], "all rows"),
    route(summary, T, "GET", "/dashboard/priority-counts", ["dashboardRead"], "all rows"),
    route(summary, T, "GET", "/dashboard/category-counts", ["dashboardRead"], "all rows"),
    route(summary, T, "GET", "/dashboard/resolution-time", ["dashboardRead"], "all rows"),
    route("ticket/dashboard/dashboard.route.ts", "/tickets/dashboard", "GET", "/", ["dashboardRead"], "all rows"),
    route("ticket/dashboard/dashboard.route.ts", "/tickets/dashboard", "GET", "/late", ["dashboardRead"], "all rows"),
    route("ticket/dashboard/dashboard.route.ts", "/tickets/dashboard", "GET", "/workload", ["dashboardRead"], "all rows"),
    route("ticket/dashboard/dashboard.route.ts", "/tickets/dashboard", "GET", "/first-response", ["dashboardRead"], "all rows"),
    // Notification
    route("ticket/notification/notification.route.ts", "/notifications", "GET", "/", ["notificationRead"], "own person"),
    route("ticket/notification/notification.route.ts", "/notifications", "POST", "/seen", ["notificationRead"], "own person"),
    route("ticket/notification/notification.route.ts", "/notifications", "POST", "/:id/read", ["notificationRead"], "own person"),
    // Settings and directory
    route("ticket/target-default/target-default.route.ts", "/target-defaults", "GET", "/", ["targetDefaultRead"], "none"),
    route("ticket/target-default/target-default.route.ts", "/target-defaults", "PUT", "/", ["targetDefaultManage"], "none"),
    route("holiday/holiday.route.ts", "/holidays", "GET", "/", ["holidayRead"], "none"),
    route("holiday/holiday.route.ts", "/holidays", "POST", "/", ["holidayManage"], "none"),
    route("holiday/holiday.route.ts", "/holidays", "PATCH", "/:date", ["holidayManage"], "none"),
    route("holiday/holiday.route.ts", "/holidays", "DELETE", "/:date", ["holidayManage"], "none"),
    route("category/category.route.ts", "/categories", "GET", "/", ["categoryManage"], "none"),
    route("category/category.route.ts", "/categories", "POST", "/", ["categoryManage"], "none"),
    route("category/category.route.ts", "/categories", "PATCH", "/:id", ["categoryManage"], "none"),
    route("category/category.route.ts", "/categories", "POST", "/:id/deactivate", ["categoryManage"], "none"),
    route("category/category.route.ts", "/categories", "POST", "/:id/activate", ["categoryManage"], "none"),
    route("department/department.route.ts", "/departments", "GET", "/", ["departmentRead"], "none"),
    route("department/department.route.ts", "/departments", "PATCH", "/:slug", ["departmentManage"], "none"),
    route("department/person/person.route.ts", "/persons", "GET", "/", ["personRead"], "none"),
    route("it-calendar/it-calendar.route.ts", "/it-calendar", "GET", "/entries", ["calendarRead"], "union of the held keys"),
    route("it-calendar/it-calendar.route.ts", "/it-calendar", "GET", "/it-staff", ["calendarRead"], "none"),
    // Foundation modules: their keys are unchanged by the per-action key cut
    route("activity-log/activity-log.route.ts", "/activity-logs", "GET", "/", ["activityLogRead"], "none"),
    route("activity-log/activity-log.route.ts", "/activity-logs", "POST", "/clean", ["activityLogClean"], "none"),
    route("activity-log/activity-log.route.ts", "/activity-logs", "GET", "/clean/:jobId", ["activityLogClean"], "none"),
];
