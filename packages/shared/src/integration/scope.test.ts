import { expect, test } from "bun:test";
import { INTEGRATION_SCOPES, IntegrationScopeSchema, isIntegrationScope } from "./scope.js";

test("registry is empty", () => {
  expect(INTEGRATION_SCOPES).toEqual([]);
});

test("schema and guard reject every value", () => {
  expect(IntegrationScopeSchema.safeParse("integration:catalog:read").success).toBe(false);
  expect(IntegrationScopeSchema.safeParse("ticketing:integration:read").success).toBe(false);
  expect(isIntegrationScope("integration:catalog:read")).toBe(false);
});
