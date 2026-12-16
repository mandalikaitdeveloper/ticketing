import type { Prisma } from "@prisma/client";
import { TICKET_EVENT_TYPES, type ResolvedRecipient, type TicketEvent, type TicketEventType } from "./notification.schema.js";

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
};

const isTicketEventType = (type: string): type is TicketEventType => (TICKET_EVENT_TYPES as readonly string[]).includes(type);

/** True when the resolver needs the IT Admin set for this event: the only case that costs a read (flow.md → IT Admin set). */
export function needsItAdminSet(event: Pick<TicketEvent, "type" | "assignee_id">): boolean {
    if (!isTicketEventType(event.type)) return false;
    const rule = RULES[event.type];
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

    const seen = new Set<string>([event.actor_id]);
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
    let itAdminIds: string[] = [];
    if (needsItAdminSet(event)) {
        const admins = await tx.person.findMany({ where: { holds_it_admin_key: true }, select: { id: true } });
        itAdminIds = admins.map((person) => person.id);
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
