import { Prisma } from "@prisma/client";
import { TICKET_PRIORITY, TICKET_STATUS, type TicketPriorityDTO, type TicketStatusDTO } from "@ticketing/shared/enums";
import prisma from "../../../../config/prisma.js";
import { requirePerson } from "../ticket.service.js";
import type { SessionActor } from "../ticket.utils.js";
import type {
    ResponseTicketCategoryCountsDTO, ResponseTicketCountersDTO, ResponseTicketPriorityCountsDTO, ResponseTicketStatusCountsDTO,
} from "./summary.schema.js";

/**
 * The reads of the ticket summary (S7, flow.md → Reads): the menu counters and the four dashboard cards.
 * Every read is one SQL statement computed at the request, so its numbers come from one snapshot (ADR 0020 decision 1).
 * The controller takes `now` once per request and passes it in; the service never asks the database for the time (flow.md → Time).
 * Raw SQL uses tagged templates and `Prisma.join` only (D04).
 */

// The status lists of the counters (flow.md → Status groups). Named constants here: no client reads them (data.md → Enums and constants).
const REQUESTER_ATTENTION_STATUSES = ["waiting_requester", "resolved"] as const;
const WORKER_ACTIVE_STATUSES = ["new", "in_progress"] as const;

/** A list of status values as SQL parameters with the enum cast. */
const statusList = (statuses: readonly string[]): Prisma.Sql => Prisma.join(statuses.map((status) => Prisma.sql`${status}::"TicketStatus"`));

type CounterKey = "my_tickets" | "worklist" | "assignment_queue";
/** `column` is the `count(*) FILTER` expression with its literal alias, so no identifier is ever built from a value. */
type CounterRule = { key: CounterKey; filter: Prisma.Sql; column: Prisma.Sql };

/**
 * The counters of the menu entries of the viewer (BR2 to BR4, BR7, BR8). The scope comes from the session snapshot only.
 * A counter that does not apply is null and is not read (flow.md → Counter scope). The rules equal the entry rules of the menu (ADR 0022 decision 2):
 * "Tiket Saya" for the derived role Requester, "Antrean Saya" for a real IT Staff key, "Penugasan Tiket" for the derived role IT Admin.
 */
export async function getTicketCounters(sub: string, session: SessionActor, now: Date = new Date()): Promise<ResponseTicketCountersDTO> {
    const person = await requirePerson(sub);
    const rules: CounterRule[] = [];
    if (session.role === "requester") {
        const filter = Prisma.sql`requester_id = ${person.id} AND status IN (${statusList(REQUESTER_ATTENTION_STATUSES)})`;
        rules.push({ key: "my_tickets", filter, column: Prisma.sql`count(*) FILTER (WHERE ${filter}) AS my_tickets` });
    }
    if (session.holdsItStaffKey) {
        const filter = Prisma.sql`assignee_id = ${person.id} AND (status IN (${statusList(WORKER_ACTIVE_STATUSES)})
            OR (status = 'resolved'::"TicketStatus" AND close_allowed_at <= ${now}))`;
        rules.push({ key: "worklist", filter, column: Prisma.sql`count(*) FILTER (WHERE ${filter}) AS worklist` });
    }
    if (session.role === "it_admin") {
        const filter = Prisma.sql`status = 'new'::"TicketStatus" AND assignee_id IS NULL`;
        rules.push({ key: "assignment_queue", filter, column: Prisma.sql`count(*) FILTER (WHERE ${filter}) AS assignment_queue` });
    }

    const counters: Record<CounterKey, number | null> = { my_tickets: null, worklist: null, assignment_queue: null };
    if (rules.length > 0) {
        // One statement: a `count(*) FILTER` per applying counter. The WHERE is the OR of the applying filters, so a read touches only its rows.
        const columns = Prisma.join(rules.map((rule) => rule.column));
        const where = Prisma.join(rules.map((rule) => Prisma.sql`(${rule.filter})`), " OR ");
        const [row] = await prisma.$queryRaw<Array<Record<CounterKey, bigint | undefined>>>(
            Prisma.sql`SELECT ${columns} FROM tickets WHERE ${where}`,
        );
        for (const rule of rules) counters[rule.key] = Number(row?.[rule.key] ?? 0);
    }
    return { ...counters, generated_at: now };
}

/** The raw count of a `GROUP BY` row: `count(*)` is a bigint. */
type CountRow = { count: bigint };

/**
 * Jumlah per Status (BR11): every ticket, no period. One row for each of the 7 statuses in the order of `TICKET_STATUS`, 0 for a missing one.
 * The total is the sum of the rows, so the card always adds up (AC14, AC15).
 */
export async function getStatusCounts(now: Date = new Date()): Promise<ResponseTicketStatusCountsDTO> {
    const rows = await prisma.$queryRaw<Array<CountRow & { status: TicketStatusDTO }>>`
        SELECT status::text AS status, count(*) AS count FROM tickets GROUP BY status`;
    const counts = new Map(rows.map((row) => [row.status, Number(row.count)]));
    const items = TICKET_STATUS.map((status) => ({ status, count: counts.get(status) ?? 0 }));
    return { items, total: items.reduce((sum, item) => sum + item.count, 0), generated_at: now };
}

/**
 * Jumlah per Prioritas (BR12): the rows `high`, `medium`, `low`, and "no priority" (null), 0 for a missing one.
 * A ticket has no priority until an IT Admin assigns it (S5), so the null row is real data.
 */
export async function getPriorityCounts(now: Date = new Date()): Promise<ResponseTicketPriorityCountsDTO> {
    const rows = await prisma.$queryRaw<Array<CountRow & { priority: TicketPriorityDTO | null }>>`
        SELECT priority::text AS priority, count(*) AS count FROM tickets GROUP BY priority`;
    const counts = new Map(rows.map((row) => [row.priority, Number(row.count)]));
    const items = [...TICKET_PRIORITY, null].map((priority) => ({ priority, count: counts.get(priority) ?? 0 }));
    return { items, total: items.reduce((sum, item) => sum + item.count, 0), generated_at: now };
}

/**
 * Jumlah per Kategori (BR13): each category with at least one ticket, and each active category with none.
 * An inactive category with tickets stays, with `is_active` false. The order is the S8 order: `sort_order`, `name`, `id` (api.md → Order of rows).
 * Every ticket has a category (required FK), so the sum of the rows is the total of all tickets.
 */
export async function getCategoryCounts(now: Date = new Date()): Promise<ResponseTicketCategoryCountsDTO> {
    const rows = await prisma.$queryRaw<Array<CountRow & { id: string; name: string; is_active: boolean }>>`
        SELECT c.id, c.name, c.is_active, count(t.number) AS count
        FROM categories c
        LEFT JOIN tickets t ON t.category_id = c.id
        GROUP BY c.id, c.name, c.is_active, c.sort_order
        HAVING c.is_active OR count(t.number) > 0
        ORDER BY c.sort_order, c.name, c.id`;
    const items = rows.map((row) => ({ category: { id: row.id, name: row.name, is_active: row.is_active }, count: Number(row.count) }));
    return { items, total: items.reduce((sum, item) => sum + item.count, 0), generated_at: now };
}
