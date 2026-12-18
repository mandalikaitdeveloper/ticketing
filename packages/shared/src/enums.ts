import { z } from "zod";

// Canonical enums — value-matched to apps/api/prisma/schema.prisma. Source of
// truth is Prisma; keep these arrays in sync (check-parity enforces it).
export const INTEGRATION_CLIENT_STATUS = ["ACTIVE", "SUSPENDED"] as const;
export const SSO_SESSION_END_REASON = ["LOGOUT", "BACKCHANNEL", "REUSE"] as const;
export const LogActivities = ["CREATE", "UPDATE", "DELETE", "CLEAN", "LOGIN", "LOGOUT"] as const;
export const TICKET_STATUS = ["new", "in_progress", "waiting_requester", "resolved", "closed", "rejected", "cancelled"] as const;
// Not a Prisma enum: the statuses that count as open work (data.md → Enums). `open_tickets` and the staff load read it.
export const TICKET_OPEN_STATUSES = ["new", "in_progress", "waiting_requester"] as const satisfies readonly (typeof TICKET_STATUS)[number][];
// A ticket is late when its status is in this list and target_at is earlier than now (ADR 0020 decision 3). The S6 targetMark states the same rule for one ticket.
export const TICKET_LATE_STATUSES = ["new", "in_progress"] as const satisfies readonly (typeof TICKET_STATUS)[number][];
export const TICKET_TYPE = ["incident", "service", "access", "project", "procurement"] as const;
export const TICKET_PRIORITY = ["high", "medium", "low"] as const;
export const TICKET_CHANGE_TYPE = ["created", "edited", "cancelled", "replied", "reply_deleted", "attachment_deleted", "assigned", "reassigned", "rejected", "reclassified", "reprioritized", "started", "info_requested", "answered", "resolved", "reopened", "closed", "priority_dropped", "closed_no_response"] as const;
export const TICKET_ATTACHMENT_KIND = ["pdf", "jpg", "png", "txt"] as const;
export const TICKET_SENDER_ROLE = ["requester", "it_staff", "it_admin"] as const;
export const TICKET_REPLY_KIND = ["reply", "question", "solution", "explanation"] as const;
export const NOTIFICATION_TYPE = ["ticket_created", "ticket_cancelled", "ticket_rejected", "ticket_assigned", "ticket_reassigned", "work_started", "info_requested", "requester_replied", "it_replied", "target_missed", "ticket_resolved", "ticket_reopened", "ticket_closed", "priority_reminder", "priority_dropped", "ticket_closed_no_response", "ticket_helper_added", "ticket_helper_removed"] as const;
export const NOTIFICATION_AUDIENCE = ["requester", "assignee", "previous_assignee", "it_admin", "helper"] as const;

// An enum a request can carry names its field in the message: "<label> wajib dipilih" for an empty value,
// "<label> tidak valid" for a value outside the list. No Zod default (English) message reaches a user.
export const zChoice = <const T extends readonly [string, ...string[]]>(values: T, label: string) =>
  z.enum(values, {
    error: (issue) => (issue.input === undefined || issue.input === "" || issue.input === null ? `${label} wajib dipilih` : `${label} tidak valid`),
  });

export const IntegrationClientStatusEnumSchema = zChoice(INTEGRATION_CLIENT_STATUS, "Status");
export const SsoSessionEndReasonEnumSchema = z.enum(SSO_SESSION_END_REASON);
export const LogActivitiesEnumSchema = zChoice(LogActivities, "Aktivitas");
export const TicketStatusEnumSchema = zChoice(TICKET_STATUS, "Status");
export const TicketTypeEnumSchema = zChoice(TICKET_TYPE, "Jenis permintaan");
export const TicketPriorityEnumSchema = zChoice(TICKET_PRIORITY, "Prioritas");
export const TicketChangeTypeEnumSchema = z.enum(TICKET_CHANGE_TYPE);
export const TicketAttachmentKindEnumSchema = z.enum(TICKET_ATTACHMENT_KIND);
export const TicketSenderRoleEnumSchema = z.enum(TICKET_SENDER_ROLE);
export const TicketReplyKindEnumSchema = z.enum(TICKET_REPLY_KIND);
export const NotificationTypeEnumSchema = z.enum(NOTIFICATION_TYPE);
export const NotificationAudienceEnumSchema = z.enum(NOTIFICATION_AUDIENCE);

export type IntegrationClientStatusDTO = z.infer<typeof IntegrationClientStatusEnumSchema>;
export type SsoSessionEndReasonDTO = z.infer<typeof SsoSessionEndReasonEnumSchema>;
export type LogActivitiesDTO = z.infer<typeof LogActivitiesEnumSchema>;
export type TicketStatusDTO = z.infer<typeof TicketStatusEnumSchema>;
export type TicketTypeDTO = z.infer<typeof TicketTypeEnumSchema>;
export type TicketPriorityDTO = z.infer<typeof TicketPriorityEnumSchema>;
export type TicketChangeTypeDTO = z.infer<typeof TicketChangeTypeEnumSchema>;
export type TicketAttachmentKindDTO = z.infer<typeof TicketAttachmentKindEnumSchema>;
export type TicketSenderRoleDTO = z.infer<typeof TicketSenderRoleEnumSchema>;
export type TicketReplyKindDTO = z.infer<typeof TicketReplyKindEnumSchema>;
export type NotificationTypeDTO = z.infer<typeof NotificationTypeEnumSchema>;
export type NotificationAudienceDTO = z.infer<typeof NotificationAudienceEnumSchema>;
