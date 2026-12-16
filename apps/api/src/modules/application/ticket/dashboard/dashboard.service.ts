import { Prisma } from "@prisma/client";
import { TICKET_LATE_STATUSES, TICKET_OPEN_STATUSES } from "@ticketing/shared/enums";
import prisma from "../../../../config/prisma.js";
import type { ResponseTicketDashboardLateDTO, ResponseTicketDashboardWorkloadDTO } from "./dashboard.schema.js";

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

type WorkloadRow = { id: string; name: string; is_it_staff: boolean; open_count: number; late_count: number };

/**
 * One row for each person who holds the IT Staff key, and for each other person who is the assignee of an open ticket (BR6).
 * The join keeps only open tickets, so `count(t.number) > 0` means "holds an open ticket". The counts come from one grouped
 * statement (D09). `late_count` uses the same predicate as `readLate` (BR3, BR7). The order is fixed and stable (A2): the id
 * breaks a tie of the name.
 */
export async function readWorkload(now: Date = new Date()): Promise<ResponseTicketDashboardWorkloadDTO> {
    const rows = await prisma.$queryRaw<WorkloadRow[]>(Prisma.sql`
        SELECT p.id, p.name, p.holds_it_staff_key AS is_it_staff,
               (count(t.number))::int AS open_count,
               (count(t.number) FILTER (WHERE t.status IN (${statusList(TICKET_LATE_STATUSES)}) AND t.target_at < ${utc(now)}))::int AS late_count
        FROM persons p
        LEFT JOIN tickets t ON t.assignee_id = p.id AND t.status IN (${statusList(TICKET_OPEN_STATUSES)})
        GROUP BY p.id, p.name, p.holds_it_staff_key
        HAVING p.holds_it_staff_key OR count(t.number) > 0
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
export async function readLate(now: Date = new Date()): Promise<ResponseTicketDashboardLateDTO> {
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
