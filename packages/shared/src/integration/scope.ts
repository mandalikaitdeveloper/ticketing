import { z } from "zod";

// Scope client integrasi — registry terpisah dari PermissionKey user (spec D7).
// Ticketing has no integration resource yet: the registry stays empty until one is added.
export const INTEGRATION_SCOPES = [] as const;

export const IntegrationScopeSchema = z.never();
export type IntegrationScopeDTO = z.infer<typeof IntegrationScopeSchema>;

export const isIntegrationScope = (_value: string): _value is IntegrationScopeDTO => false;
