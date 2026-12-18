import { Prisma } from "@prisma/client";
import { ticketScope } from "@ticketing/shared/rbac/scope";
import { canOpenTicketDetail } from "@ticketing/shared/ticket/ticket-access";
import prisma from "../../../config/prisma.js";
import { addCalendarDays, fromCalendarDate, toCalendarDate } from "../../../lib/calendar-date.js";
import { businessNow } from "../../../lib/clock.js";
import { ForbiddenError, ValidationError } from "../../../lib/errors.js";
import { logger } from "../../../lib/logger.js";
import { PERMISSIONS } from "../../../lib/permissions.js";
import { holdersOf } from "../../../lib/persons-holding.js";
import { jakartaDayStart, jakartaToday } from "../../../lib/working-time.js";
import {
    CALENDAR_ENTRIES_MAX,
    type CalendarLabelDTO,
    type QueryCalendarEntriesDTO,
    type ResponseCalendarEntriesDTO,
    type ResponseCalendarEntryDTO,
    type ResponseCalendarItStaffDTO,
} from "./it-calendar.schema.js";
import { barTouchesWindow, calendarBar, type CalendarFacts } from "./it-calendar.utils.js";

/** The ticket statuses of each calendar label (BR3). `done` is `resolved` and `closed` after a resolve. */
const STATUSES_OF_LABEL: Record<CalendarLabelDTO, readonly CalendarFacts["status"][]> = {
    scheduled: ["new"],
    in_progress: ["in_progress"],
    waiting_requester: ["waiting_requester"],
    done: ["resolved", "closed"],
};
const OPEN_STATUSES: readonly string[] = ["new", "in_progress", "waiting_requester"];
const DONE_STATUSES: readonly string[] = ["resolved", "closed"];

/**
 * An options read, not a list: every person with the IT Staff key, with a safety ceiling (D10). The ceiling is far above any IT team.
 * Reaching it is logged, so a cut is never silent (BR11, A4, CODE review r1 F1). Paging would change the contract, which belongs to `ARC`.
 */
const IT_STAFF_MAX = 1000;

/** The person row of the session `sub`. No row: 403, the person logs in again (flow.md → Order of checks, 4). */
async function requirePerson(sub: string): Promise<{ id: string }> {
    const person = await prisma.person.findUnique({ where: { sub }, select: { id: true } });
    if (!person) throw new ForbiddenError("Profil pengguna belum tersedia. Masuk ulang untuk melanjutkan.");
    return person;
}

const filterForbidden = () => new ForbiddenError("Penyaring ini tidak tersedia untuk akses Anda.", "CALENDAR_FILTER_FORBIDDEN");

/** True when the keys give a read scope on assigned or all tickets: the staff view of the calendar (README BR14). */
const readsWork = (keys: readonly string[]): boolean => {
    const read = ticketScope(keys).read;
    return read.all || read.team;
};

/**
 * The filter that the keys do not allow is refused before any ticket read (BR14, AB2). The request type needs `ticket:read-assigned`
 * or `ticket:read-all`. "Tiket saya" (`mine=true`) needs `ticket:read-own`. `mine=false` is no filter.
 */
function assertFilterAllowed(keys: readonly string[], query: QueryCalendarEntriesDTO): void {
    if (query.type !== undefined && !readsWork(keys)) throw filterForbidden();
    if (query.mine === true && !ticketScope(keys).read.own) throw filterForbidden();
}

type CandidateInput = {
    /** The first instant of `from` and the first instant after `to`, in Asia/Jakarta, as UTC instants. */
    from_start: Date;
    to_end: Date;
    /** True when today (Asia/Jakarta) is on or after `from`: an overdue bar ends today, so it can touch the window. */
    today_reaches_window: boolean;
    statuses: readonly string[];
    staff_id?: string;
    type?: string;
    requester_id?: string;
};

export type CandidateRow = {
    number: number;
    title: string;
    status: CalendarFacts["status"];
    requester_id: string;
    assignee_id: string;
    assignee_name: string;
    priority: "high" | "medium" | "low" | null;
    target_at: Date | null;
    planned_start_at: Date | null;
    resolved_at: Date | null;
    department_slug: string | null;
    department_display_name: string | null;
    assigned_at: Date | null;
    started_at: Date | null;
};

/**
 * The candidate tickets of one window, in one tagged query (D04, D09, data.md → Data rules). The inner query takes the open shown tickets
 * and the resolved ones from `from` on, so the history lookups run only for them. The two history facts are correlated aggregates on
 * `ticket_changes (ticket_number, version)`: the latest `assigned` or `reassigned` time and the earliest `started` time. The outer filter is
 * a superset of the entries (the exact day range is computed in memory, because "today" depends on `now`). Ordered by bar start and number,
 * and cut at the cap plus one, so the caller can refuse a window that is too dense (BR21, API4:2023).
 */
export function candidateQuery(input: CandidateInput): Prisma.Sql {
    const open = input.statuses.filter((status) => OPEN_STATUSES.includes(status));
    const done = input.statuses.filter((status) => DONE_STATUSES.includes(status));
    const shown: Prisma.Sql[] = [];
    // D02: cast the parameter, not the column, so the status index stays usable.
    const statusList = (list: readonly string[]): Prisma.Sql => Prisma.join(list.map((status) => Prisma.sql`${status}::"TicketStatus"`));
    if (open.length > 0) shown.push(Prisma.sql`t.status IN (${statusList(open)})`);
    if (done.length > 0) shown.push(Prisma.sql`(t.status IN (${statusList(done)}) AND t.resolved_at IS NOT NULL AND t.resolved_at >= ${input.from_start})`);
    // No bound on `created_at`: no constraint orders it before the history rows, so a bound could hide a backfilled ticket (CODE review r2 F1).
    // The work follows the tickets resolved since `from` plus the open ones: about 10 to 12 ms at 10 000 tickets (N7), and a new index is a
    // migration through `ARC` when the plan passes the threshold (data.md → Data rules).
    const filters: Prisma.Sql[] = [Prisma.sql`(${Prisma.join(shown, " OR ")})`];
    // AC103: the staff filter matches the PIC or a helper (ADR 0025 decision 8). The bar owner stays the PIC.
    if (input.staff_id !== undefined) {
        filters.push(Prisma.sql`(t.assignee_id = ${input.staff_id}
            OR EXISTS (SELECT 1 FROM ticket_helpers h WHERE h.ticket_number = t.number AND h.person_id = ${input.staff_id}))`);
    }
    if (input.type !== undefined) filters.push(Prisma.sql`t.type = ${input.type}::"TicketType"`);
    if (input.requester_id !== undefined) filters.push(Prisma.sql`t.requester_id = ${input.requester_id}`);
    const todayReaches = input.today_reaches_window ? Prisma.sql`TRUE` : Prisma.sql`FALSE`;
    return Prisma.sql`
        SELECT * FROM (
            SELECT
                t.number, t.title, t.status::text AS status, t.requester_id, t.assignee_id, p.name AS assignee_name,
                t.priority::text AS priority, t.target_at, t.planned_start_at, t.resolved_at,
                d.slug AS department_slug, d.display_name AS department_display_name,
                (SELECT max(c.created_at) FROM ticket_changes c WHERE c.ticket_number = t.number AND c.type IN ('assigned'::"TicketChangeType", 'reassigned'::"TicketChangeType")) AS assigned_at,
                (SELECT min(c.created_at) FROM ticket_changes c WHERE c.ticket_number = t.number AND c.type = 'started'::"TicketChangeType") AS started_at
            FROM tickets t
            JOIN persons p ON p.id = t.assignee_id
            LEFT JOIN departments d ON d.id = t.department_id
            WHERE ${Prisma.join(filters, " AND ")}
        ) AS candidate
        CROSS JOIN LATERAL (
            SELECT CASE WHEN candidate.status = 'new' THEN COALESCE(candidate.planned_start_at, candidate.assigned_at) ELSE COALESCE(candidate.started_at, candidate.assigned_at) END AS bar_start
        ) AS bar
        WHERE bar.bar_start < ${input.to_end}
            AND (
                candidate.status IN ('resolved', 'closed')
                OR candidate.target_at IS NULL
                OR candidate.target_at >= ${input.from_start}
                OR bar.bar_start >= ${input.from_start}
                OR ${todayReaches}
            )
        ORDER BY bar.bar_start ASC, candidate.number ASC
        LIMIT ${CALENDAR_ENTRIES_MAX + 1}`;
}

type HelperPerson = { id: string; name: string };

/**
 * The helpers of the entries of one window, by ticket number, sorted by name: one statement that joins `persons` (D09, L132: the numbers
 * go in as one array parameter). The same read as the queue of the ticket module, kept here because no feature imports another feature's service.
 */
async function helpersOfTickets(numbers: readonly number[]): Promise<Map<number, HelperPerson[]>> {
    const byTicket = new Map<number, HelperPerson[]>();
    if (numbers.length === 0) return byTicket;
    const rows = await prisma.$queryRaw<{ ticket_number: number; id: string; name: string }[]>`
        SELECT h.ticket_number, p.id, p.name
        FROM ticket_helpers h JOIN persons p ON p.id = h.person_id
        WHERE h.ticket_number = ANY(${[...numbers]}::int[])
        ORDER BY p.name ASC, p.id ASC`;
    for (const row of rows) byTicket.set(row.ticket_number, [...(byTicket.get(row.ticket_number) ?? []), { id: row.id, name: row.name }]);
    return byTicket;
}

function toEntry(
    row: CandidateRow, bar: NonNullable<ReturnType<typeof calendarBar>>, keys: readonly string[], viewerId: string, helpers: readonly HelperPerson[],
): ResponseCalendarEntryDTO {
    const ticket = { requester_id: row.requester_id, assignee_id: row.assignee_id, helper_ids: helpers.map((helper) => helper.id) };
    // The Requester of the ticket and a viewer with `ticket:read-assigned` or `ticket:read-all` get the extended fields. Every other viewer gets null (BR9, ADR 0019 decision 2).
    const extended = readsWork(keys) || row.requester_id === viewerId;
    return {
        title: row.title,
        department: row.department_slug === null ? null : { slug: row.department_slug, display_name: row.department_display_name },
        assignee: { id: row.assignee_id, name: row.assignee_name },
        helpers: [...helpers],
        label: bar.label,
        start_date: bar.start_date,
        end_date: bar.end_date,
        can_open: canOpenTicketDetail(keys, viewerId, ticket),
        detail: extended && row.priority !== null ? { number: row.number, priority: row.priority, is_overdue: bar.is_overdue } : null,
    };
}

/**
 * The bars and the holidays of one window for one viewer (api.md → entries). `now` is an argument (N6). Order of checks: the person row,
 * the filters of the role, the candidate read with its cap, then the holidays and the helpers. Four reads in all, none per ticket (D09).
 */
export async function listEntries(
    sub: string,
    keys: readonly string[],
    query: QueryCalendarEntriesDTO,
    now: Date = businessNow(),
): Promise<ResponseCalendarEntriesDTO> {
    const person = await requirePerson(sub);
    assertFilterAllowed(keys, query);

    const statuses = query.label === undefined ? Object.values(STATUSES_OF_LABEL).flat() : STATUSES_OF_LABEL[query.label];
    const rows = await prisma.$queryRaw<CandidateRow[]>(
        candidateQuery({
            from_start: jakartaDayStart(query.from),
            to_end: jakartaDayStart(addCalendarDays(query.to, 1)),
            today_reaches_window: jakartaToday(now) >= query.from,
            statuses,
            ...(query.staff_id !== undefined ? { staff_id: query.staff_id } : {}),
            ...(query.type !== undefined ? { type: query.type } : {}),
            ...(query.mine === true ? { requester_id: person.id } : {}),
        }),
    );
    // The candidate set is a superset of the entries, so reaching the cap refuses the window before any bar is computed (A2).
    if (rows.length > CALENDAR_ENTRIES_MAX) {
        throw new ValidationError(
            "Terlalu banyak pekerjaan pada periode ini. Pilih tampilan minggu atau saring per staf.",
            undefined,
            422,
            "CALENDAR_TOO_MANY_ENTRIES",
        );
    }

    const visible: Array<{ row: CandidateRow; bar: NonNullable<ReturnType<typeof calendarBar>> }> = [];
    for (const row of rows) {
        const bar = calendarBar({ ...row, assigned: true }, now);
        if (bar !== null && barTouchesWindow(bar, query.from, query.to)) visible.push({ row, bar });
    }

    // Two reads that need nothing from each other: the holidays of the window and the helpers of the entries (D09, one batched read each).
    const [holidayRows, helpers] = await Promise.all([
        prisma.holiday.findMany({
            where: { date: { gte: fromCalendarDate(query.from), lte: fromCalendarDate(query.to) } },
            orderBy: { date: "asc" },
            select: { date: true, name: true },
        }),
        helpersOfTickets(visible.map(({ row }) => row.number)),
    ]);

    const entries = visible.map(({ row, bar }) => toEntry(row, bar, keys, person.id, helpers.get(row.number) ?? []));
    return { entries, holidays: holidayRows.map((row) => ({ date: toCalendarDate(row.date), name: row.name })) };
}

/** The options of the IT Staff filter: every person who holds `ticket:work` at the last login, id and name only (BR11, A4, AB7). */
export async function listItStaff(sub: string): Promise<ResponseCalendarItStaffDTO> {
    await requirePerson(sub);
    const items = await prisma.person.findMany({
        where: holdersOf(PERMISSIONS.ticketing.ticketWork),
        select: { id: true, name: true },
        orderBy: [{ name: "asc" }, { id: "asc" }],
        take: IT_STAFF_MAX + 1,
    });
    if (items.length > IT_STAFF_MAX) logger.warn("IT work calendar: the IT Staff list reached its ceiling and is cut", { ceiling: IT_STAFF_MAX });
    return { items: items.slice(0, IT_STAFF_MAX) };
}
