import { afterAll, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import app from "../../app.js";
import prisma from "../../config/prisma.js";
import { getAllPermissions } from "../../lib/permissions.js";
import { flushRedis } from "../setup.js";
import { createSessionToken } from "../helpers/session.js";
import { cleanupIntegrationClients } from "../integration/integration.fixture.js";
import { INTEGRATION_TEST_ROUTE, INTEGRATION_TEST_SCOPED_ROUTE, integrationTestApp } from "../integration/integration.test-route.js";
import { ResponseIntegrationClientSchema } from "@ticketing/shared/integration/client/client.schema";

const ALL_PERMS = getAllPermissions().map((p) => p.key);
const SUPER_EMAIL = "ic-route-super@test.local";
let superToken = "";
let readToken = "";
let noneToken = "";
let manageToken = "";
let activityReadToken = "";
const auth = (token: string) => ({ Authorization: `Bearer ${token}`, "Content-Type": "application/json" });
const BASE = "/api/app/integration-clients";
const integrationApp = integrationTestApp();

beforeAll(async () => {
    // The actor is an SSO session: the token carries the session email and the Ticketing keys of the ID token.
    superToken = (await createSessionToken({ is_system: true, permissions: ALL_PERMS, email: SUPER_EMAIL })).accessToken;
    readToken = (await createSessionToken({ permissions: ["ticketing:integration:read"], email: "ic-read@test.local" })).accessToken;
    noneToken = (await createSessionToken({ email: "ic-none@test.local" })).accessToken;
    manageToken = (await createSessionToken({ permissions: ["ticketing:integration:manage"], email: "ic-manage@test.local" })).accessToken;
    activityReadToken = (await createSessionToken({ permissions: ["ticketing:activity-log:read"], email: "ic-activity@test.local" })).accessToken;
});
beforeEach(async () => { await cleanupIntegrationClients(); await flushRedis(); });
afterAll(cleanupIntegrationClients);

const post = (path: string, token: string, body?: object) =>
    app.request(`${BASE}${path}`, { method: "POST", headers: auth(token), ...(body ? { body: JSON.stringify(body) } : {}) });

describe("integration-client routes", () => {
    test("create with ticketing:integration:manage writes one CREATE row with the session email (plan AC5)", async () => {
        const res = await post("", manageToken, { code: "it_ac5", name: "AC5 client", scopes: [] });

        expect(res.status).toBe(201);
        const rows = await prisma.loggingActivity.findMany({ where: { email: "ic-manage@test.local", activity: "CREATE" } });
        expect(rows).toHaveLength(1);
        expect(rows[0]?.description).toContain("it_ac5");
    });

    test("a token with only ticketing:activity-log:read gets 403 on create and writes no row (plan AC17)", async () => {
        const res = await post("", activityReadToken, { code: "it_ac17", name: "AC17 client", scopes: [] });

        expect(res.status).toBe(403);
        expect(await prisma.integrationClient.count({ where: { code: "it_ac17" } })).toBe(0);
        expect(await prisma.loggingActivity.count({ where: { email: "ic-activity@test.local" } })).toBe(0);
    });

    test("401 on create without a token", async () => {
        expect((await app.request(BASE, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code: "it_401", name: "No token", scopes: [] }) })).status).toBe(401);
    });

    test("read needs ticketing:integration:read; writes need manage", async () => {
        expect((await app.request(BASE, { headers: auth(noneToken) })).status).toBe(403);
        expect((await app.request(BASE, { headers: auth(readToken) })).status).toBe(200);
        expect((await post("", readToken, { code: "it_x", name: "X1", scopes: [] })).status).toBe(403);
        expect((await app.request(BASE)).status).toBe(401);
    });

    test("full admin round trip; plaintext key only in the create response", async () => {
        const created = await post("", superToken, { code: "it_pos", name: "POS", domain: "pos.example.test", scopes: [] });
        expect(created.status).toBe(201);

        const keyRes = await post("/it_pos/keys", superToken, { label: "prod" });
        expect(keyRes.status).toBe(201);
        expect(keyRes.headers.get("Cache-Control")).toBe("no-store"); // review M7: satu-satunya respons berisi plaintext key
        const { data: key } = (await keyRes.json()) as { data: { api_key: string; key_prefix: string } };
        const stored = await prisma.integrationApiKey.findUniqueOrThrow({ where: { key_prefix: key.key_prefix } });

        const catalog = await integrationApp.request(INTEGRATION_TEST_ROUTE, { headers: { Authorization: `Bearer ${key.api_key}` } });
        expect(catalog.status).toBe(200);

        const detailRes = await app.request(`${BASE}/it_pos`, { headers: auth(readToken) });
        const detailText = await detailRes.text();
        expect(ResponseIntegrationClientSchema.safeParse((JSON.parse(detailText) as { data: unknown }).data).success).toBe(true);
        expect(detailText).not.toContain(key.api_key);
        expect(detailText).not.toContain(stored.key_hash);

        const put = await app.request(`${BASE}/it_pos`, { method: "PUT", headers: auth(superToken), body: JSON.stringify({ name: "POS Baru", code: "hijack" }) });
        expect(put.status).toBe(200);
        expect(((await put.json()) as { data: { code: string; name: string } }).data).toMatchObject({ code: "it_pos", name: "POS Baru" });

        const logs = await prisma.loggingActivity.findMany({ where: { email: SUPER_EMAIL } });
        expect(logs.length).toBeGreaterThanOrEqual(3);
        expect(JSON.stringify(logs)).not.toContain(key.api_key);
        expect(JSON.stringify(logs)).not.toContain(stored.key_hash);
    });

    test("revoke, suspend and scope removal cut off a cached key on the next request", async () => {
        await post("", superToken, { code: "it_cut", name: "Cut", scopes: [] });
        const { data: key } = (await (await post("/it_cut/keys", superToken, { label: "a" })).json()) as { data: { api_key: string; key_prefix: string } };
        // The empty scope registry gives no scope through the API; write one to the row, as an older client would hold it.
        await prisma.integrationClient.update({ where: { code: "it_cut" }, data: { scopes: ["integration:catalog:read"] } });
        const call = () => integrationApp.request(INTEGRATION_TEST_SCOPED_ROUTE, { headers: { Authorization: `Bearer ${key.api_key}` } });
        expect((await call()).status).toBe(200);

        // Remove the scope in the row, then a PUT bumps the registry generation.
        await prisma.integrationClient.update({ where: { code: "it_cut" }, data: { scopes: [] } });
        expect((await call()).status).toBe(200); // masih ter-cache
        expect((await app.request(`${BASE}/it_cut`, { method: "PUT", headers: auth(superToken), body: JSON.stringify({ name: "Cut 2" }) })).status).toBe(200);
        expect((await call()).status).toBe(403);
        await prisma.integrationClient.update({ where: { code: "it_cut" }, data: { scopes: ["integration:catalog:read"] } });
        expect((await post("/it_cut/activate", superToken)).status).toBe(200);
        expect((await call()).status).toBe(200);

        expect((await post("/it_cut/suspend", superToken)).status).toBe(200);
        expect((await call()).status).toBe(403);
        expect((await post("/it_cut/activate", superToken)).status).toBe(200);
        expect((await call()).status).toBe(200);

        expect((await post(`/it_cut/keys/${key.key_prefix}/revoke`, superToken)).status).toBe(200);
        expect((await call()).status).toBe(401);
    });

    test("a scope is refused: the registry is empty", async () => {
        expect((await post("", superToken, { code: "it_scoped", name: "Scoped", scopes: ["integration:catalog:read"] })).status).toBe(422);
    });

    test("validation errors are 422 and unknown client is 404", async () => {
        expect((await post("", superToken, { code: "BAD CODE", name: "X1", scopes: [] })).status).toBe(422);
        expect((await post("/it_none/keys", superToken, { label: "a" })).status).toBe(404);
        expect((await post("/it_none/keys", superToken, { label: "a", expires_at: "2000-01-01T00:00:00Z" })).status).toBe(422);
        expect((await app.request(`${BASE}/it_none`, { headers: auth(readToken) })).status).toBe(404);
    });
});
