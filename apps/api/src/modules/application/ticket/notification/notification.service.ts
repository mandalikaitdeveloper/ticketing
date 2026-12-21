import type { Prisma } from "@prisma/client";
import { PERMISSIONS } from "@ticketing/shared/rbac/permissions";
import prisma from "../../../../config/prisma.js";
import { ForbiddenError, NotFoundError } from "../../../../lib/errors.js";
import { MAX_PG_INT, assertFitsPgInt } from "../../../../lib/pg-int.js";
import { personIdsHolding } from "../../../../lib/persons-holding.js";
import {
    NOTIFICATION_LIST_MAX, TICKET_EVENT_TYPES,
    type HelperChange, type RequestNotificationSeenDTO, type ResolvedRecipient, type ResponseNotificationDTO, type ResponseNotificationListDTO,
    type ResponseNotificationSeenDTO, type TicketEvent, type TicketEventType,
} from "./notification.schema.js";

// Resolver and writer of the bell (ADR 0018, flow.md → Event write). The ticket services call `notifyTicketEvent` inside the
// transaction of their action. This file imports no person or ticket service (A02): it reads `persons` with a table query.

/** The groups of one row of flow.md → Recipient table. */
type Rule = { requester: boolean; assignee: "never" | "always" | "when_it_admin_acts"; previous_assignee: boolean; it_admin: "never" | "always" | "when_no_assignee" };

const RULES: Record<TicketEventType, Rule> = {
    ticket_created:    { requester: false, assignee: "never",  previous_assignee: false, it_admin: "always" },
    ticket_cancelled:  { requester: false, assignee: "never",  previous_assignee: false, it_admin: "always" },
    ticket_rejected:   { requester: true,  assignee: "always", previous_assignee: false, it_admin: "never" },
    ticket_assigned:   { requester: true,  assignee: "always", previous_assignee: false, it_admin: "never" },
    ticket_reassigned: { requester: true,  assignee: "always", previous_assignee: true,  it_admin: "never" },
    work_started:      { requester: true,  assignee: "never",  previous_assignee: false, it_admin: "never" },
    info_requested:    { requester: true,  assignee: "never",  previous_assignee: false, it_admin: "never" },
    requester_replied: { requester: false, assignee: "always", previous_assignee: false, it_admin: "when_no_assignee" },
    it_replied:        { requester: true,  assignee: "when_it_admin_acts", previous_assignee: false, it_admin: "never" },
    ticket_resolved:   { requester: true,  assignee: "never",  previous_assignee: false, it_admin: "never" },
    ticket_reopened:   { requester: false, assignee: "always", previous_assignee: false, it_admin: "always" },
    ticket_closed:     { requester: true,  assignee: "when_it_admin_acts", previous_assignee: false, it_admin: "never" },
    // S10 (flow.md → Branches in the writers of other slices).
    priority_reminder: { requester: true,  assignee: "never",  previous_assignee: false, it_admin: "never" },
    priority_dropped:  { requester: true,  assignee: "always", previous_assignee: false, it_admin: "always" },
    ticket_closed_no_response: { requester: true, assignee: "when_it_admin_acts", previous_assignee: false, it_admin: "never" },
};

const isTicketEventType = (type: string): type is TicketEventType => (TICKET_EVENT_TYPES as readonly string[]).includes(type);

/** True when the resolver needs the IT Admin set for this event: the only case that costs a read (flow.md → IT Admin set). */
export function needsItAdminSet(event: Pick<TicketEvent, "type" | "assignee_id"> & { priority_dropped_in_wait?: boolean }): boolean {
    if (!isTicketEventType(event.type)) return false;
    const rule = RULES[event.type];
    // S10 BR12: an answer that ends a wait with a drop also goes to every IT Admin.
    if (event.type === "requester_replied" && event.priority_dropped_in_wait === true) return true;
    return rule.it_admin === "always" || (rule.it_admin === "when_no_assignee" && event.assignee_id === null);
}

/**
 * Pure recipient resolver (WB-12). Applies the table, removes the actor (BR2), and keeps one row for each person with the first
 * audience of the order requester, assignee, previous_assignee, it_admin (BR3, A2). An unknown type throws.
 */
export function resolveRecipients(event: TicketEvent, itAdminIds: readonly string[]): ResolvedRecipient[] {
    if (!isTicketEventType(event.type)) throw new Error(`Unknown notification event type: ${event.type}`);
    const rule = RULES[event.type];
    const candidates: ResolvedRecipient[] = [];
    if (rule.requester) candidates.push({ recipient_id: event.requester_id, audience: "requester" });
    const assigneeWanted = rule.assignee === "always" || (rule.assignee === "when_it_admin_acts" && event.actor_role === "it_admin");
    if (assigneeWanted && event.assignee_id !== null) candidates.push({ recipient_id: event.assignee_id, audience: "assignee" });
    const previous = event.previous_assignee_id ?? null;
    if (rule.previous_assignee && previous !== null) candidates.push({ recipient_id: previous, audience: "previous_assignee" });
    if (needsItAdminSet(event)) for (const id of itAdminIds) candidates.push({ recipient_id: id, audience: "it_admin" });

    const seen = new Set<string>(event.actor_id === null ? [] : [event.actor_id]);
    const result: ResolvedRecipient[] = [];
    for (const candidate of candidates) {
        if (seen.has(candidate.recipient_id)) continue;
        seen.add(candidate.recipient_id);
        result.push(candidate);
    }
    return result;
}

/** `staff_id` is set exactly when the type is assigned or reassigned (the CHECK `notifications_staff_by_type`). */
const NAMES_STAFF: ReadonlySet<string> = new Set<TicketEventType>(["ticket_assigned", "ticket_reassigned"]);

/**
 * Write the notifications of one ticket event in the caller's transaction (A05). At most two queries: the IT Admin set (only
 * when the event needs it) and one `createMany` with `skipDuplicates` (BR7). A failure throws and rolls the action back (BR6).
 */
export async function notifyTicketEvent(tx: Prisma.TransactionClient, event: TicketEvent): Promise<void> {
    if (!isTicketEventType(event.type)) throw new Error(`Unknown notification event type: ${event.type}`);
    // A `priority_dropped` notice carries the new level (BR23), and this writer sets no priority. Only the waiting job writes it.
    if (event.type === "priority_dropped") throw new Error("Event priority_dropped needs a priority: the waiting job writes it, not notifyTicketEvent");
    let itAdminIds: string[] = [];
    if (needsItAdminSet(event)) {
        // The "IT Admin" recipients are the holders of `ticket:assign` at the last login (rbac BR10).
        itAdminIds = await personIdsHolding(tx, PERMISSIONS.ticketing.ticketAssign);
    }
    const recipients = resolveRecipients(event, itAdminIds);
    if (recipients.length === 0) return;
    const staffId = NAMES_STAFF.has(event.type) ? event.assignee_id : null;
    if (NAMES_STAFF.has(event.type) && staffId === null) throw new Error(`Event ${event.type} needs an assignee_id`);
    const dedupeKey = `${event.type}:${event.ticket_number}:v${event.version}`;
    await tx.notification.createMany({
        data: recipients.map((recipient) => ({
            recipient_id: recipient.recipient_id,
            ticket_number: event.ticket_number,
            type: event.type,
            audience: recipient.audience,
            staff_id: staffId,
            dedupe_key: dedupeKey,
        })),
        skipDuplicates: true,
    });
}

/**
 * Write the helper notices of one save in the caller's transaction (ADR 0025 decision 7, BR43): one `ticket_helper_added` row per added
 * helper and one `ticket_helper_removed` row per removed helper, audience `helper`, `staff_id` null. The actor gets no row. A helper who
 * becomes the PIC in the same save is not "removed": that person gets the assigned notice. One `createMany`; a save with no
 * recipient writes nothing. The dedupe key holds the type, so the two notices of one version never collide (BR7).
 */
export async function notifyHelperChanges(tx: Prisma.TransactionClient, input: HelperChange): Promise<void> {
    const notice = (type: "ticket_helper_added" | "ticket_helper_removed", recipientId: string) => ({
        recipient_id: recipientId,
        ticket_number: input.ticket_number,
        type,
        audience: "helper" as const,
        staff_id: null,
        dedupe_key: `${type}:${input.ticket_number}:v${input.version}`,
    });
    const rows = [
        ...input.added_ids.filter((id) => id !== input.actor_id).map((id) => notice("ticket_helper_added", id)),
        ...input.removed_ids.filter((id) => id !== input.actor_id && id !== input.pic_id).map((id) => notice("ticket_helper_removed", id)),
    ];
    if (rows.length === 0) return;
    await tx.notification.createMany({ data: rows, skipDuplicates: true });
}

// ---- The bell reads and marks (flow.md → Bell reads). Every read and write is scoped by `recipient_id` (BR18). ----

/** The person row of the session `sub`. A table read: this feature must not import the ticket service (A02, and a cycle). */
async function requireRecipient(sub: string): Promise<string> {
    const person = await prisma.person.findUnique({ where: { sub }, select: { id: true } });
    if (!person) throw new ForbiddenError("Profil pengguna belum tersedia. Masuk ulang untuk melanjutkan.");
    return person.id;
}

const notificationNotFound = () => new NotFoundError("Notifikasi tidak ditemukan", "NOTIFICATION_NOT_FOUND");

/** The ticket title and the staff name are the current values, read in the same query (BR15, H04: no `recipient_id`, no `dedupe_key`). */
const ITEM_SELECT = {
    id: true, type: true, audience: true, priority: true, created_at: true, seen_at: true, read_at: true,
    ticket: { select: { number: true, title: true } },
    staff: { select: { id: true, name: true } },
} satisfies Prisma.NotificationSelect;

const toItem = (row: Prisma.NotificationGetPayload<{ select: typeof ITEM_SELECT }>): ResponseNotificationDTO => ({
    id: row.id, type: row.type, audience: row.audience, ticket: row.ticket, staff: row.staff, priority: row.priority,
    created_at: row.created_at, seen_at: row.seen_at, read_at: row.read_at,
});

const countUnseen = (recipientId: string) => prisma.notification.count({ where: { recipient_id: recipientId, seen_at: null } });

/** The 20 newest own rows and the count of unseen rows: two queries, no query for each row (D09). */
export async function listNotifications(sub: string): Promise<ResponseNotificationListDTO> {
    const recipientId = await requireRecipient(sub);
    const [rows, unseenCount] = await Promise.all([
        prisma.notification.findMany({ where: { recipient_id: recipientId }, select: ITEM_SELECT, orderBy: { id: "desc" }, take: NOTIFICATION_LIST_MAX }),
        countUnseen(recipientId),
    ]);
    return { items: rows.map(toItem), unseen_count: unseenCount };
}

/** Mark own unseen rows up to `up_to_id` as seen (AC29, AC30). One guarded write, so two parallel calls end in the same state. */
export async function markNotificationsSeen(sub: string, body: RequestNotificationSeenDTO): Promise<ResponseNotificationSeenDTO> {
    const recipientId = await requireRecipient(sub);
    await prisma.notification.updateMany({
        // An id above the column maximum marks every own row (api.md → Seen): the bound stops a Postgres integer overflow.
        where: { recipient_id: recipientId, seen_at: null, id: { lte: Math.min(body.up_to_id, MAX_PG_INT) } },
        // Real clock on purpose (ADR 0021, Amendment 2026-12-17, exceptions): the marks stay on the clock of `created_at`.
        data: { seen_at: new Date() },
    });
    return { unseen_count: await countUnseen(recipientId) };
}

/**
 * Mark one own row as read, and as seen when it was not (BR13). The marks only move forward: each write is guarded by a null check,
 * so a second read changes nothing. The two writes run in one transaction (the CHECK `notifications_read_after_seen` holds at commit).
 * A missing row and a row of another person give the same 404 (BR18).
 */
export async function markNotificationRead(sub: string, id: number): Promise<ResponseNotificationDTO> {
    const recipientId = await requireRecipient(sub);
    assertFitsPgInt(id, notificationNotFound);
    // Real clock on purpose (ADR 0021, Amendment 2026-12-17, exceptions): the marks stay on the clock of `created_at`.
    const now = new Date();
    await prisma.$transaction([
        prisma.notification.updateMany({ where: { id, recipient_id: recipientId, seen_at: null }, data: { seen_at: now } }),
        prisma.notification.updateMany({ where: { id, recipient_id: recipientId, read_at: null }, data: { read_at: now } }),
    ]);
    const row = await prisma.notification.findFirst({ where: { id, recipient_id: recipientId }, select: ITEM_SELECT });
    if (!row) throw notificationNotFound();
    return toItem(row);
}
