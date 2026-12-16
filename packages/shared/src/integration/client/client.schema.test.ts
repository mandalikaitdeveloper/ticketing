import { expect, test } from "bun:test";
import {
  ParamIntegrationApiKeySchema,
  QueryIntegrationClientSchema,
  RequestIntegrationApiKeySchema,
  RequestIntegrationClientSchema,
  ResponseIntegrationApiKeyCreatedSchema,
  ResponseIntegrationClientSchema,
} from "./client.schema.js";

const validClient = { code: "pos_main", name: "POS Utama", scopes: [] as string[] };

test("client code is lowercase snake and immutable-safe", () => {
  expect(RequestIntegrationClientSchema.safeParse(validClient).success).toBe(true);
  for (const code of ["POS", "pos-main", "p", "pos main", ""]) {
    expect(RequestIntegrationClientSchema.safeParse({ ...validClient, code }).success).toBe(false);
  }
});

test("the scope registry is empty, so a client holds no scope", () => {
  expect(RequestIntegrationClientSchema.safeParse({ ...validClient, scopes: [] }).success).toBe(true);
  expect(RequestIntegrationClientSchema.safeParse({ ...validClient, scopes: ["integration:catalog:read"] }).success).toBe(false);
  expect(RequestIntegrationClientSchema.safeParse({ ...validClient, scopes: ["ticketing:integration:read"] }).success).toBe(false);
});

test("the scope limit message names Ticketing", () => {
  const result = RequestIntegrationClientSchema.safeParse({ ...validClient, scopes: ["integration:catalog:read"] });
  expect(result.success).toBe(false);
  expect(result.error?.issues.map((issue) => issue.message)).toContain("Ticketing belum punya scope integrasi");
});

test("update body is the partial request without code", () => {
  const update = RequestIntegrationClientSchema.omit({ code: true }).partial();
  expect(update.safeParse({ name: "POS Baru" }).success).toBe(true);
  expect(update.parse({ code: "hijack", name: "X1" })).not.toHaveProperty("code");
});

test("query numbers come from URL strings without coercion", () => {
  expect(QueryIntegrationClientSchema.parse({ page: "2", take: "10", status: "ACTIVE" })).toMatchObject({ page: 2, take: 10, status: "ACTIVE" });
  expect(QueryIntegrationClientSchema.safeParse({ take: "1000" }).success).toBe(false);
});

test("api key expiry must be a future ISO date-time or null", () => {
  expect(RequestIntegrationApiKeySchema.safeParse({ label: "prod", expires_at: null }).success).toBe(true);
  expect(RequestIntegrationApiKeySchema.safeParse({ label: "prod", expires_at: new Date(Date.now() + 86_400_000).toISOString() }).success).toBe(true);
  expect(RequestIntegrationApiKeySchema.safeParse({ label: "prod", expires_at: "2000-01-01T00:00:00Z" }).success).toBe(false);
  expect(RequestIntegrationApiKeySchema.safeParse({ label: "prod", expires_at: "besok" }).success).toBe(false);
  expect(RequestIntegrationApiKeySchema.safeParse({ label: "" }).success).toBe(false);
});

test("key param prefix is exactly 8 lowercase alphanumerics", () => {
  expect(ParamIntegrationApiKeySchema.safeParse({ code: "pos", prefix: "k7f3a9c2" }).success).toBe(true);
  expect(ParamIntegrationApiKeySchema.safeParse({ code: "pos", prefix: "K7F3A9C2" }).success).toBe(false);
});

const apiKey = {
  key_prefix: "k7f3a9c2", label: "prod", status: "ACTIVE", expires_at: null, revoked_at: null, revoked_by: null,
  last_used_at: null, last_used_ip: null, created_by: "a@test.local", created_at: new Date().toISOString(),
};

test("only the created key response carries the plain api_key; responses are strict", () => {
  expect(ResponseIntegrationApiKeyCreatedSchema.safeParse({ ...apiKey, api_key: "secret" }).success).toBe(true);
  expect(ResponseIntegrationApiKeyCreatedSchema.safeParse(apiKey).success).toBe(false);
  const client = {
    code: "pos", name: "POS", domain: null, description: null, scopes: [], status: "ACTIVE", active_key_count: 1,
    last_used_at: null, created_by: "a@test.local", updated_by: null, created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(), api_keys: [apiKey],
  };
  expect(ResponseIntegrationClientSchema.safeParse(client).success).toBe(true);
  expect(ResponseIntegrationClientSchema.safeParse({ ...client, sso_enabled: false }).success).toBe(false);
});
