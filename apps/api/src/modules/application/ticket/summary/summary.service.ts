import { Prisma } from "@prisma/client";
import prisma from "../../../../config/prisma.js";
import { requirePerson } from "../ticket.service.js";
import type { SessionActor } from "../ticket.utils.js";
import type { ResponseTicketCountersDTO } from "./summary.schema.js";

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
