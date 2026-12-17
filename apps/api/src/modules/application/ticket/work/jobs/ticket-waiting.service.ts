import type { TicketPriorityDTO } from "@ticketing/shared/enums";
import { PERMISSIONS } from "@ticketing/shared/rbac/permissions";
import prisma from "../../../../../config/prisma.js";
import { businessNow } from "../../../../../lib/clock.js";
import { logger } from "../../../../../lib/logger.js";
import { personIdsHolding } from "../../../../../lib/persons-holding.js";
import { workingDayPredicate, type WorkingDayPredicate } from "../../../../../lib/working-time.js";
import { loadHolidayDates } from "../../internal/holiday-window.shared.js";
import { resolveRecipients } from "../../notification/notification.service.js";
import { TX_OPTIONS } from "../../ticket.service.js";
import { dropPairFrom, waitScheduleFrom } from "../../ticket.utils.js";

/** At most this many tickets per step and run (S22, flow.md → Waiting job). The rest waits for the next run. */
const BATCH = 500;

export type TicketWaitingResult = { adopted: number; dropped: number; reminded: number };

const iso = (value: Date | null): string | null => (value === null ? null : value.toISOString());
const NEXT_LOWER: Record<"high" | "medium", TicketPriorityDTO> = { high: "medium", medium: "low" };

type DropRow = { number: number; priority: "high" | "medium"; next_priority_drop_at: Date };
type DroppedRow = { number: number; version: number; requester_id: string; assignee_id: string | null; old_priority: string; new_priority: TicketPriorityDTO; drop_at: string | null };

/**
 * Step 1, release adoption (BR21): a `waiting_requester` ticket without a close moment gets its moments from the time of the run.
 * No version change, no history row, no notice. The guard also names the priority, so a priority change between the read and the
 * write leaves the row for the next run (the CHECK `tickets_drop_priority` would refuse a pair for `low`).
 */
async function adopt(rows: readonly { number: number; priority: TicketPriorityDTO | null }[], now: Date, isWorkingDay: WorkingDayPredicate): Promise<number> {
    if (rows.length === 0) return 0;
    const schedules = rows.map((row) => waitScheduleFrom(row.priority, now, isWorkingDay));
    return prisma.$executeRaw`
        UPDATE tickets t
        SET priority_reminder_at = v.reminder::timestamp, next_priority_drop_at = v.drop_at::timestamp, no_response_close_at = v.close_at::timestamp
        FROM unnest(${rows.map((row) => row.number)}::int[], ${rows.map((row) => row.priority)}::text[], ${schedules.map((item) => iso(item.priority_reminder_at))}::text[],
                    ${schedules.map((item) => iso(item.next_priority_drop_at))}::text[], ${schedules.map((item) => iso(item.no_response_close_at))}::text[])
             AS v(number, priority, reminder, drop_at, close_at)
        WHERE t.number = v.number AND t.status = 'waiting_requester'::"TicketStatus" AND t.no_response_close_at IS NULL
          AND t.priority = v.priority::"TicketPriority"`;
}

/**
 * Step 2, drops (BR5 to BR8, BR19). One guarded `UPDATE ... FROM unnest(...) RETURNING` in a transaction, then the history rows with a
 * null actor and the notices. The guard matches the selected drop moment and priority, so an answer that commits first leaves the row
 * unmatched (BR9). PostgreSQL rechecks the `WHERE` of an `UPDATE` after a wait for a row lock. The next moments count from the
 * old drop moment, not from `now` (A1). No statement runs per row (D09).
 */
async function drop(rows: readonly DropRow[], now: Date, isWorkingDay: WorkingDayPredicate): Promise<number> {
    if (rows.length === 0) return 0;
    const plan = rows.map((row) => {
        const next = NEXT_LOWER[row.priority];
        const pair = dropPairFrom(next, row.next_priority_drop_at, isWorkingDay);
        return { ...row, next, reminder: iso(pair.priority_reminder_at), nextDrop: iso(pair.next_priority_drop_at) };
    });
    return prisma.$transaction(async (tx) => {
        const updated = await tx.$queryRaw<DroppedRow[]>`
            UPDATE tickets t
            SET priority = v.new_priority::"TicketPriority", priority_reminder_at = v.reminder::timestamp, next_priority_drop_at = v.drop_at::timestamp,
                wait_priority_dropped = true, version = t.version + 1, updated_at = (NOW() AT TIME ZONE 'UTC')
            FROM unnest(${plan.map((row) => row.number)}::int[], ${plan.map((row) => row.next_priority_drop_at.toISOString())}::text[],
                        ${plan.map((row) => row.priority)}::text[], ${plan.map((row) => row.next)}::text[],
                        ${plan.map((row) => row.reminder)}::text[], ${plan.map((row) => row.nextDrop)}::text[])
                 AS v(number, old_drop, old_priority, new_priority, reminder, drop_at)
            WHERE t.number = v.number AND t.status = 'waiting_requester'::"TicketStatus"
              AND t.next_priority_drop_at = v.old_drop::timestamp AND t.priority = v.old_priority::"TicketPriority"
            RETURNING t.number, t.version, t.requester_id, t.assignee_id, v.old_priority, v.new_priority, v.drop_at`;
        if (updated.length === 0) return 0;

        await tx.ticketChange.createMany({
            data: updated.map((row) => ({
                created_at: now, ticket_number: row.number, type: "priority_dropped" as const, version: row.version, actor_id: null,
                before: { priority: row.old_priority }, after: { priority: row.new_priority, next_priority_drop_at: row.drop_at },
            })),
        });
        const adminIds = await personIdsHolding(tx, PERMISSIONS.ticketing.ticketAssign);
        await tx.notification.createMany({
            data: updated.flatMap((row) =>
                resolveRecipients(
                    { type: "priority_dropped", ticket_number: row.number, version: row.version, actor_id: null, actor_role: null, requester_id: row.requester_id, assignee_id: row.assignee_id },
                    adminIds,
                ).map((recipient) => ({
                    recipient_id: recipient.recipient_id, ticket_number: row.number, type: "priority_dropped" as const, audience: recipient.audience,
                    // The new level (notification BR23): the item text says "turun menjadi ...".
                    priority: row.new_priority,
                    dedupe_key: `priority_dropped:${row.number}:v${row.version}`,
                }))),
            skipDuplicates: true,
        });
        return updated.length;
    }, TX_OPTIONS);
}

/**
 * Step 3, reminders (BR4): one `INSERT ... SELECT`, no ticket write. A ticket whose drop is due gets none (A1). The key holds the
 * reminder moment, so a second run writes nothing. A row that already has its notice is left out before the limit, so sent
 * reminders never fill the batch. `FOR UPDATE OF t` locks the candidate rows: an answer that holds a row lock commits first, and
 * PostgreSQL then rechecks the `WHERE`, so no reminder follows the end of the wait (BR9, CODE r1 F1).
 */
async function remind(now: Date): Promise<number> {
    return prisma.$executeRaw`
        INSERT INTO notifications (recipient_id, ticket_number, type, audience, dedupe_key)
        SELECT t.requester_id, t.number, 'priority_reminder'::"NotificationType", 'requester'::"NotificationAudience",
               'priority_reminder:' || t.number || ':r' || round(extract(epoch FROM t.priority_reminder_at) * 1000)::bigint
        FROM tickets t
        WHERE t.status = 'waiting_requester'::"TicketStatus"
          AND t.priority_reminder_at <= ${now} AND t.next_priority_drop_at > ${now}
          AND NOT EXISTS (
              SELECT 1 FROM notifications n
              WHERE n.recipient_id = t.requester_id
                AND n.dedupe_key = 'priority_reminder:' || t.number || ':r' || round(extract(epoch FROM t.priority_reminder_at) * 1000)::bigint)
        ORDER BY t.priority_reminder_at
        LIMIT ${BATCH}
        FOR UPDATE OF t
        ON CONFLICT (recipient_id, dedupe_key) DO NOTHING`;
}

/**
 * One run of the waiting job (flow.md → Waiting job): adopt, drop, remind, in this order, with one `now` and one holiday set.
 * A failed step rolls back its own transaction and logs; the other steps still run, then the first error is thrown so BullMQ retries.
 */
export async function runTicketWaiting(now: Date = businessNow()): Promise<TicketWaitingResult> {
    const result: TicketWaitingResult = { adopted: 0, dropped: 0, reminded: 0 };
    const errors: unknown[] = [];
    const step = async (name: string, run: () => Promise<number>): Promise<number> => {
        try {
            return await run();
        } catch (error) {
            errors.push(error);
            logger.error("ticket waiting step failed", { step: name, error: error instanceof Error ? error.message : String(error) });
            return 0;
        }
    };

    const adoptRows = await prisma.ticket.findMany({
        where: { status: "waiting_requester", no_response_close_at: null }, orderBy: { number: "asc" }, take: BATCH, select: { number: true, priority: true },
    });
    const dropRows = (await prisma.ticket.findMany({
        where: { status: "waiting_requester", priority: { in: ["high", "medium"] }, next_priority_drop_at: { lte: now } },
        orderBy: { next_priority_drop_at: "asc" }, take: BATCH, select: { number: true, priority: true, next_priority_drop_at: true },
    })).flatMap((row) => (row.next_priority_drop_at !== null && (row.priority === "high" || row.priority === "medium")
        ? [{ number: row.number, priority: row.priority, next_priority_drop_at: row.next_priority_drop_at }] : []));

    // One bounded read for the run: from the oldest base date (the oldest due drop moment or the run time) for 400 days.
    let isWorkingDay: WorkingDayPredicate | null = null;
    if (adoptRows.length > 0 || dropRows.length > 0) {
        const oldest = dropRows[0]?.next_priority_drop_at;
        isWorkingDay = workingDayPredicate(await loadHolidayDates(oldest !== undefined && oldest < now ? oldest : now));
    }
    const predicate = isWorkingDay;

    result.adopted = await step("adopt", async () => (predicate === null ? 0 : adopt(adoptRows, now, predicate)));
    result.dropped = await step("drop", async () => (predicate === null ? 0 : drop(dropRows, now, predicate)));
    result.reminded = await step("remind", () => remind(now));
    if (errors.length > 0) throw errors[0];
    return result;
}
