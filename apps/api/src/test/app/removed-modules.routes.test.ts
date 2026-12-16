import { describe, expect, test } from "bun:test";
import app from "../../app.js";
import { createSessionToken } from "../helpers/session.js";

async function systemHeaders(): Promise<Record<string, string>> {
    const { accessToken: token } = await createSessionToken({ is_system: true, email: "system@test.local" });
    return { Authorization: `Bearer ${token}` };
}

describe("removed operational modules", () => {
    test("GET /api/app/inventory/fg answers 404 for a system session", async () => {
        const res = await app.request("/api/app/inventory/fg", { headers: await systemHeaders() });

        expect(res.status).toBe(404);
    });

    test("GET /api/app/rbac/divisions answers 404 for a system session", async () => {
        const res = await app.request("/api/app/rbac/divisions", { headers: await systemHeaders() });

        expect(res.status).toBe(404);
    });

    test("GET /api/oidc/.well-known/openid-configuration answers 404", async () => {
        const res = await app.request("/api/oidc/.well-known/openid-configuration");

        expect(res.status).toBe(404);
    });
});
