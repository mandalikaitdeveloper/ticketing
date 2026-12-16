import type { NotificationAudienceDTO, NotificationTypeDTO, TicketSenderRoleDTO } from "@ticketing/shared";

export * from "@ticketing/shared/ticket/notification/notification.schema";

// Internal types (not wire schemas): the input of the writer and the output of the resolver (flow.md → Event write).

/** The ticket events that the resolver knows. `target_missed` comes from the target job, never from the writer. */
export const TICKET_EVENT_TYPES = [
    "ticket_created", "ticket_cancelled", "ticket_rejected", "ticket_assigned", "ticket_reassigned", "work_started", "info_requested",
    "requester_replied", "it_replied", "ticket_resolved", "ticket_reopened", "ticket_closed",
] as const satisfies readonly NotificationTypeDTO[];
export type TicketEventType = (typeof TICKET_EVENT_TYPES)[number];

export type TicketEvent = {
    /** Typed wide so a caller or a test can pass any `NotificationType`; the resolver refuses the ones it does not know. */
    type: NotificationTypeDTO;
    ticket_number: number;
    /** The ticket version after the change (the dedupe key holds it). */
    version: number;
    actor_id: string;
    /** The derived role of the session of the actor. */
    actor_role: TicketSenderRoleDTO;
    requester_id: string;
    /** The assignee after the change. */
    assignee_id: string | null;
    /** The assignee before the change: reassign only. Omitted for every other event. */
    previous_assignee_id?: string | null;
};

export type ResolvedRecipient = { recipient_id: string; audience: NotificationAudienceDTO };
