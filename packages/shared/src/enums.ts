import { z } from "zod";

// Canonical enums — value-matched to apps/api/prisma/schema.prisma. Source of
// truth is Prisma; keep these arrays in sync (check-parity enforces it).
export const INTEGRATION_CLIENT_STATUS = ["ACTIVE", "SUSPENDED"] as const;
export const SSO_SESSION_END_REASON = ["LOGOUT", "BACKCHANNEL", "REUSE"] as const;
export const LogActivities = ["CREATE", "UPDATE", "DELETE", "CLEAN", "LOGIN", "LOGOUT"] as const;

export const IntegrationClientStatusEnumSchema = z.enum(INTEGRATION_CLIENT_STATUS);
export const SsoSessionEndReasonEnumSchema = z.enum(SSO_SESSION_END_REASON);
export const LogActivitiesEnumSchema = z.enum(LogActivities);

export type IntegrationClientStatusDTO = z.infer<typeof IntegrationClientStatusEnumSchema>;
export type SsoSessionEndReasonDTO = z.infer<typeof SsoSessionEndReasonEnumSchema>;
export type LogActivitiesDTO = z.infer<typeof LogActivitiesEnumSchema>;
