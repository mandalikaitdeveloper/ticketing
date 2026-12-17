import { afterAll, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import app from "../../app.js";
import prisma from "../../config/prisma.js";
import { flushRedis } from "../setup.js";
import { createSessionToken } from "../helpers/session.js";
import { cleanupIntegrationClients } from "../integration/integration.fixture.js";

const ACTOR = "ic-audit-manage@test.local";
const BASE = "/api/app/integration-clients";
let manageToken = "";
const headers = () => ({ Authorization: `Bearer ${manageToken}`, "Content-Type": "application/json" });
const post = (path: string, body?: object) =>
    app.request(`${BASE}${path}`, { method: "POST", headers: headers(), ...(body ? { body: JSON.stringify(body) } : {}) });

beforeAll(async () => {
    manageToken = (await createSessionToken({ permissions: ["ticketing:integration:manage"], email: ACTOR })).accessToken;
});
beforeEach(async () => {
    await cleanupIntegrationClients();
    await flushRedis();
    await prisma.loggingActivity.deleteMany({ where: { email: ACTOR } });
});
afterAll(async () => {
    await cleanupIntegrationClients();
    await prisma.loggingActivity.deleteMany({ where: { email: ACTOR } });
});

// S02: every mutation writes one activity log row with the session email, and no secret.
describe("integration-client audit rows", () => {
    test("suspend, activate, key create, and revoke each write one row with the client code and no secret", async () => {
        expect((await post("", { code: "it_audit", name: "Audit client", scopes: [] })).status).toBe(201);
        const keyRes = await post("/it_audit/keys", { label: "audit" });
        const { data: key } = (await keyRes.json()) as { data: { api_key: string; key_prefix: string } };
        const stored = await prisma.integrationApiKey.findUniqueOrThrow({ where: { key_prefix: key.key_prefix } });
        expect((await post("/it_audit/suspend")).status).toBe(200);
        expect((await post("/it_audit/activate")).status).toBe(200);
        expect((await post(`/it_audit/keys/${key.key_prefix}/revoke`)).status).toBe(200);

        const rows = await prisma.loggingActivity.findMany({ where: { email: ACTOR }, orderBy: { id: "asc" } });
        expect(rows.map((row) => [row.activity, row.description])).toEqual([
            ["CREATE", "Client integrasi: it_audit"],
            ["CREATE", `API key integrasi it_audit: ${key.key_prefix}`],
            ["UPDATE", "Suspend client integrasi: it_audit"],
            ["UPDATE", "Aktifkan client integrasi: it_audit"],
            ["UPDATE", `Revoke API key integrasi it_audit: ${key.key_prefix}`],
        ]);
        const text = JSON.stringify(rows);
        expect(text).not.toContain(key.api_key);
        expect(text).not.toContain(stored.key_hash);
    });

    test("a failed revoke of an unknown key writes no row", async () => {
        expect((await post("", { code: "it_audit2", name: "Audit two", scopes: [] })).status).toBe(201);
        await prisma.loggingActivity.deleteMany({ where: { email: ACTOR } });

        expect((await post("/it_audit2/keys/nokey123/revoke")).status).toBe(404);

        expect(await prisma.loggingActivity.count({ where: { email: ACTOR } })).toBe(0);
    });
});
