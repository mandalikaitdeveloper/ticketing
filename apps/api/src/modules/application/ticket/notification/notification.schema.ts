import type { NotificationAudienceDTO, NotificationTypeDTO, TicketSenderRoleDTO } from "@ticketing/shared";

export * from "@ticketing/shared/ticket/notification/notification.schema";

// Internal types (not wire schemas): the input of the writer and the output of the resolver (flow.md → Event write).

/** The ticket events that the resolver knows. `target_missed` comes from the target job, never from the writer. */
export const TICKET_EVENT_TYPES = [
    "ticket_created", "ticket_cancelled", "ticket_rejected", "ticket_assigned", "ticket_reassigned", "work_started", "info_requested",
    "requester_replied", "it_replied", "ticket_resolved", "ticket_reopened", "ticket_closed",
    // S10 (BR4, BR7, BR16). The reminder and the drop come from the waiting job, which has no actor.
    "priority_reminder", "priority_dropped", "ticket_closed_no_response",
] as const satisfies readonly NotificationTypeDTO[];
export type TicketEventType = (typeof TICKET_EVENT_TYPES)[number];

export type TicketEvent = {
    /** Typed wide so a caller or a test can pass any `NotificationType`; the resolver refuses the ones it does not know. */
    type: NotificationTypeDTO;
    ticket_number: number;
    /** The ticket version after the change (the dedupe key holds it). */
    version: number;
    /** Null for an event of the waiting job (S10): nobody is removed from the recipients. */
    actor_id: string | null;
    /** The derived role of the session of the actor. Null together with `actor_id`. */
    actor_role: TicketSenderRoleDTO | null;
    requester_id: string;
    /** The assignee after the change. */
    assignee_id: string | null;
    /** The assignee before the change: reassign only. Omitted for every other event. */
    previous_assignee_id?: string | null;
    /** `requester_replied` only (S10 BR12): true when a priority drop happened in the wait that this answer ends. */
    priority_dropped_in_wait?: boolean;
};

/** The input of the helper notices (ADR 0025 decision 7). The helper types are not in `TICKET_EVENT_TYPES`: they have no fixed recipient rule. */
export type HelperChange = {
    ticket_number: number;
    /** The ticket version after the save (the dedupe key holds it). */
    version: number;
    actor_id: string;
    /** The PIC after the save: never a "removed" recipient, because that person gets the assigned notice. */
    pic_id: string;
    added_ids: readonly string[];
    removed_ids: readonly string[];
};

export type ResolvedRecipient = { recipient_id: string; audience: NotificationAudienceDTO };
