import { z } from "zod";

// Canonical enums — value-matched to apps/api/prisma/schema.prisma. Source of
// truth is Prisma; keep these arrays in sync (check-parity enforces it).
export const INTEGRATION_CLIENT_STATUS = ["ACTIVE", "SUSPENDED"] as const;
export const SSO_SESSION_END_REASON = ["LOGOUT", "BACKCHANNEL", "REUSE"] as const;
export const LogActivities = ["CREATE", "UPDATE", "DELETE", "CLEAN", "LOGIN", "LOGOUT"] as const;
export const TICKET_STATUS = ["new", "in_progress", "waiting_requester", "resolved", "closed", "rejected", "cancelled"] as const;
export const TICKET_TYPE = ["incident", "service", "access", "project"] as const;
export const TICKET_PRIORITY = ["high", "medium", "low"] as const;
export const TICKET_CHANGE_TYPE = ["created", "edited", "cancelled"] as const;

export const IntegrationClientStatusEnumSchema = z.enum(INTEGRATION_CLIENT_STATUS);
export const SsoSessionEndReasonEnumSchema = z.enum(SSO_SESSION_END_REASON);
export const LogActivitiesEnumSchema = z.enum(LogActivities);
export const TicketStatusEnumSchema = z.enum(TICKET_STATUS);
export const TicketTypeEnumSchema = z.enum(TICKET_TYPE);
export const TicketPriorityEnumSchema = z.enum(TICKET_PRIORITY);
export const TicketChangeTypeEnumSchema = z.enum(TICKET_CHANGE_TYPE);

export type IntegrationClientStatusDTO = z.infer<typeof IntegrationClientStatusEnumSchema>;
export type SsoSessionEndReasonDTO = z.infer<typeof SsoSessionEndReasonEnumSchema>;
export type LogActivitiesDTO = z.infer<typeof LogActivitiesEnumSchema>;
export type TicketStatusDTO = z.infer<typeof TicketStatusEnumSchema>;
export type TicketTypeDTO = z.infer<typeof TicketTypeEnumSchema>;
export type TicketPriorityDTO = z.infer<typeof TicketPriorityEnumSchema>;
export type TicketChangeTypeDTO = z.infer<typeof TicketChangeTypeEnumSchema>;
