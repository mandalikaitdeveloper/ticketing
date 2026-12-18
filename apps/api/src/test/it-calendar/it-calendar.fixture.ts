import type { Category, Ticket, TicketChangeType, TicketStatus, TicketType } from "@prisma/client";
import prisma from "../../config/prisma.js";
import { createRequestHash } from "../../modules/application/ticket/ticket.utils.js";
import { cleanupTickets, createPerson, insertTicket, seedCategory, type TestPerson } from "../ticket/ticket.fixture.js";

export { cleanupTickets, createPerson, seedCategory, type TestPerson };

/** A time in Asia/Jakarta (UTC+7, no daylight saving time): a fixed instant, no clock mock (ADR 0015). */
export const wib = (iso: string): Date => new Date(`${iso}+07:00`);

/** README → Acceptance criteria: "now" is Wed 13 Jan 2027 10:00. */
export const NOW = wib("2027-01-13T10:00:00");

type TicketSpec = {
    title: string;
    type?: TicketType;
    status: TicketStatus;
    assignee?: TestPerson;
    priority?: "high" | "medium" | "low";
    target_at?: Date;
    /** `tickets.planned_start_at` (ADR 0024). Absent means null, as for an assignment saved before the change (BR34). Needs an assignee. */
    planned_start_at?: Date;
    /** The time of the latest `assigned` or `reassigned` history row. A `reassigned_at` adds a second row. */
    assigned_at?: Date;
    reassigned_at?: Date;
    started_at?: Date;
    resolved_at?: Date;
};

/**
 * One ticket with the history rows that the calendar reads (data.md → Facts): `assigned`, `reassigned`, `started`, and the resolve
 * column. Rows are written straight through Prisma with a fixed `created_at`, so a test needs no S5 or S6 call. The fixture meets
 * the CHECKs of S5 and S6 (assignment complete, waiting time, resolve and close time).
 */
export async function insertCalendarTicket(owner: TestPerson, category: Category, spec: TicketSpec): Promise<Ticket> {
    const resolved = spec.resolved_at !== undefined;
    const ticket = await insertTicket(owner, category, {
        title: spec.title,
        type: spec.type ?? "incident",
        status: spec.status,
        version: 1,
        ...(spec.assignee ? { assignee_id: spec.assignee.person.id, priority: spec.priority ?? "medium", target_at: spec.target_at ?? wib("2027-01-15T17:00:00") } : {}),
        ...(spec.planned_start_at ? { planned_start_at: spec.planned_start_at } : {}),
        ...(spec.status === "waiting_requester" ? { waiting_since: spec.started_at ?? NOW } : {}),
        // CHECKs `tickets_resolved_pair` and `tickets_close_after_resolve`: the close time is set and later than the resolve time.
        ...(resolved ? { resolved_at: spec.resolved_at, close_allowed_at: new Date(spec.resolved_at!.getTime() + 5 * 86_400_000) } : {}),
    });
    const rows: Array<{ type: TicketChangeType; at: Date }> = [];
    if (spec.assigned_at) rows.push({ type: "assigned", at: spec.assigned_at });
    if (spec.reassigned_at) rows.push({ type: "reassigned", at: spec.reassigned_at });
    if (spec.started_at) rows.push({ type: "started", at: spec.started_at });
    // A ticket cannot have a history row before it exists: the candidate query uses `created_at` as a lower bound of the bar start.
    if (rows.length > 0) {
        const first = Math.min(...rows.map((row) => row.at.getTime()));
        await prisma.ticket.update({ where: { number: ticket.number }, data: { created_at: new Date(first - 3_600_000) } });
    }
    let version = 1;
    for (const row of rows) {
        version += 1;
        await prisma.ticketChange.create({
            data: { ticket_number: ticket.number, type: row.type, version, actor_id: owner.person.id, after: { status: spec.status }, created_at: row.at },
        });
    }
    return ticket;
}

/**
 * `count` tickets in the state `new`, assigned to `staff`, each with an `assigned` row on `assignedAt` and a target on `targetAt`.
 * Two `createMany` calls, so a test with thousands of rows stays fast. Every row touches a window that holds both days.
 */
export async function insertAssignedTickets(
    owner: TestPerson, category: Category, staff: TestPerson, count: number, assignedAt: Date, targetAt: Date, titlePrefix: string,
): Promise<void> {
    const description = "Fixture description";
    const type = "incident";
    await prisma.ticket.createMany({
        data: Array.from({ length: count }, (_, index) => {
            const title = `${titlePrefix}${index}`;
            return {
                requester_id: owner.person.id, department_id: owner.person.department_id, category_id: category.id, type, title, description,
                status: "new" as const, version: 2, assignee_id: staff.person.id, priority: "medium" as const, target_at: targetAt,
                created_at: new Date(assignedAt.getTime() - 3_600_000),
                idempotency_key: crypto.randomUUID(), request_hash: createRequestHash({ title, type, category_id: category.id, description }),
            };
        }),
    });
    const rows = await prisma.ticket.findMany({ where: { requester_id: owner.person.id, title: { startsWith: titlePrefix } }, select: { number: true } });
    await prisma.ticketChange.createMany({
        data: rows.flatMap(({ number }) => [
            { ticket_number: number, type: "created" as const, version: 1, actor_id: owner.person.id, after: { status: "new" } },
            { ticket_number: number, type: "assigned" as const, version: 2, actor_id: owner.person.id, after: { status: "new" }, created_at: assignedAt },
        ]),
    });
}

/**
 * A year whose June and 1 July hold no holiday row. The key of `holidays` is the calendar date and the table has no owner, so another
 * test file may leave a row at any date. A test that inserts holidays takes its dates in a year that this check found free (CODE review r5 F1).
 */
export async function freeHolidayYear(): Promise<number> {
    for (let year = 2098; year < 2198; year += 1) {
        const taken = await prisma.holiday.count({ where: { date: { gte: new Date(`${year}-06-01T00:00:00Z`), lte: new Date(`${year}-07-01T00:00:00Z`) } } });
        if (taken === 0) return year;
    }
    throw new Error("no year without holiday rows for the fixtures");
}

/** Remove the holidays of a test (by the name prefix) and the rows of the prefix. */
export async function cleanupCalendar(prefix: string): Promise<void> {
    await cleanupTickets(prefix);
    await prisma.holiday.deleteMany({ where: { name: { startsWith: prefix } } });
}
