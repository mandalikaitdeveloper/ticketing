import { Prisma } from "@prisma/client";
import { TICKET_LATE_STATUSES, TICKET_OPEN_STATUSES } from "@ticketing/shared/enums";
import { PERMISSIONS } from "@ticketing/shared/rbac/permissions";
import prisma from "../../../../config/prisma.js";
import { businessNow } from "../../../../lib/clock.js";
import { holdsKeySql } from "../../../../lib/persons-holding.js";
import type {
    ResponseTicketDashboardFirstResponseDTO, ResponseTicketDashboardLateDTO, ResponseTicketDashboardWorkloadDTO,
} from "./dashboard.schema.js";

/**
 * The three reads of the dashboard (flow.md → Reads). Each read is one tagged SQL statement outside a transaction, so its count and
 * its rows come from one snapshot. The caller passes one `now` per request: the database never uses its own clock (flow.md → Time).
 */

const LATE_ROW_LIMIT = 5;

/** The status list of a SQL `IN`, one cast parameter per value (D04). */
const statusList = (statuses: readonly string[]) => Prisma.join(statuses.map((status) => Prisma.sql`${status}::"TicketStatus"`));

/** `now` as a timestamp in UTC, the way the `timestamp(3)` columns hold it (S2 BR18). */
const utc = (now: Date) => Prisma.sql`(${now.toISOString()}::timestamptz AT TIME ZONE 'UTC')`;

type LateRow = {
    number: number;
    title: string;
    target_at: Date;
    late_minutes: number;
    assignee_id: string;
    assignee_name: string;
    total: number;
};

const FIRST_RESPONSE_WINDOW_HOURS = 720;

type FirstResponseRow = { ticket_count: number; average_minutes: number | null };

/**
 * The average from the first assignment to the first response over the last 30 days of 24 hours (BR8, BR9, Q9).
 * Tickets: `first_responded_at` from `now - 720 h` (included) to `now`. The first assignment is the earliest `assigned` history row,
 * read through a lateral subquery; a ticket with no such row is not in the result. Each ticket counts `max(0, response - assignment)`
 * in seconds, so a response before the assignment is 0 (AC26). The mean is `numeric` and `round` goes half away from zero, which is
 * half up for these non-negative values (AC13: 195). With no ticket the aggregate gives a count of 0 and a null average (AC16).
 */
export async function readFirstResponse(now: Date = businessNow()): Promise<ResponseTicketDashboardFirstResponseDTO> {
    const periodStart = new Date(now.getTime() - FIRST_RESPONSE_WINDOW_HOURS * 3_600_000);
    const [row] = await prisma.$queryRaw<FirstResponseRow[]>(Prisma.sql`
        SELECT (count(*))::int AS ticket_count,
               round(avg(s.seconds) / 60)::int AS average_minutes
        FROM (
            SELECT GREATEST(0, extract(epoch FROM (t.first_responded_at - a.assigned_at))::numeric) AS seconds
            FROM tickets t
            CROSS JOIN LATERAL (
                SELECT min(c.created_at) AS assigned_at
                FROM ticket_changes c
                WHERE c.ticket_number = t.number AND c.type = 'assigned'::"TicketChangeType"
            ) a
            WHERE t.first_responded_at >= ${utc(periodStart)} AND t.first_responded_at <= ${utc(now)}
              AND a.assigned_at IS NOT NULL
        ) s`);
    return { average_minutes: row?.average_minutes ?? null, ticket_count: row?.ticket_count ?? 0, period_start: periodStart, generated_at: now };
}

type WorkloadRow = { id: string; name: string; is_it_staff: boolean; open_count: number; late_count: number };

/**
 * One row for each person who holds the IT Staff key, and for each other person who is the assignee of an open ticket (BR6).
 * The join keeps only open tickets, so `count(t.number) > 0` means "holds an open ticket". The counts come from one grouped
 * statement (D09). `late_count` uses the same predicate as `readLate` (BR3, BR7). The order is fixed and stable (A2): the id
 * breaks a tie of the name.
 */
export async function readWorkload(now: Date = businessNow()): Promise<ResponseTicketDashboardWorkloadDTO> {
    // ADR 0025 decision 8: `open_count` counts the open tickets where the person is the PIC or a helper, each (ticket, person) pair once:
    // the two sources are disjoint (the trigger `tickets_pic_not_helper`) and the helper key is the pair. `late_count` reads the PIC pairs only (BR45).
    const rows = await prisma.$queryRaw<WorkloadRow[]>(Prisma.sql`
        WITH pairs AS (
            SELECT t.assignee_id AS person_id, t.number, TRUE AS is_pic, t.status, t.target_at
            FROM tickets t
            WHERE t.assignee_id IS NOT NULL AND t.status IN (${statusList(TICKET_OPEN_STATUSES)})
            UNION ALL
            SELECT h.person_id, t.number, FALSE AS is_pic, t.status, t.target_at
            FROM ticket_helpers h JOIN tickets t ON t.number = h.ticket_number
            WHERE t.status IN (${statusList(TICKET_OPEN_STATUSES)})
        )
        SELECT p.id, p.name, ${holdsKeySql(PERMISSIONS.ticketing.ticketWork, Prisma.sql`p.id`)} AS is_it_staff,
               (count(x.number))::int AS open_count,
               (count(x.number) FILTER (WHERE x.is_pic AND x.status IN (${statusList(TICKET_LATE_STATUSES)}) AND x.target_at < ${utc(now)}))::int AS late_count
        FROM persons p
        LEFT JOIN pairs x ON x.person_id = p.id
        GROUP BY p.id, p.name
        HAVING ${holdsKeySql(PERMISSIONS.ticketing.ticketWork, Prisma.sql`p.id`)} OR count(x.number) > 0
        ORDER BY open_count DESC, late_count DESC, p.name ASC, p.id ASC`);
    return {
        items: rows.map((row) => ({
            person: { id: row.id, name: row.name },
            is_it_staff: row.is_it_staff,
            open_count: row.open_count,
            late_count: row.late_count,
        })),
        generated_at: now,
    };
}

/**
 * The count of late tickets and the five that are late the longest (BR3, BR4, BR14, BR15).
 * A ticket is late when its status is in `TICKET_LATE_STATUSES` and `target_at < now`; a target equal to `now` is not late.
 * The window count runs before the `LIMIT`, so one statement gives the total and the rows. No row means the count is 0.
 * The inner join to the assignee is safe: the CHECK `tickets_assignment_complete` gives every ticket with a target an assignee.
 * The assignee key is not read, so a former IT Staff's ticket counts like any other (BR14).
 */
export async function readLate(now: Date = businessNow()): Promise<ResponseTicketDashboardLateDTO> {
    const rows = await prisma.$queryRaw<LateRow[]>(Prisma.sql`
        SELECT t.number, t.title, t.target_at,
               floor(extract(epoch FROM (${utc(now)} - t.target_at)) / 60)::int AS late_minutes,
               p.id AS assignee_id, p.name AS assignee_name,
               (count(*) OVER ())::int AS total
        FROM tickets t
        JOIN persons p ON p.id = t.assignee_id
        WHERE t.status IN (${statusList(TICKET_LATE_STATUSES)}) AND t.target_at < ${utc(now)}
        ORDER BY t.target_at ASC, t.number ASC
        LIMIT ${LATE_ROW_LIMIT}`);
    return {
        count: rows[0]?.total ?? 0,
        items: rows.map((row) => ({
            number: row.number,
            title: row.title,
            target_at: new Date(row.target_at),
            late_minutes: row.late_minutes,
            assignee: { id: row.assignee_id, name: row.assignee_name },
        })),
        generated_at: now,
    };
}
