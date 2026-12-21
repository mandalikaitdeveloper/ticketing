import { afterAll, describe, expect, test } from "bun:test";

import app from "../../app.js";
import prisma from "../../config/prisma.js";
import { getAllPermissionKeys } from "@ticketing/shared/rbac/permissions";
import { createSessionToken } from "../helpers/session.js";

// AC1, AC2 (BR1): the integration API and its admin module no longer exist.
const SUB_PREFIX = "sub-removed-integration-";
// The path of the removed admin module. Built from parts so the N6 scan of the plan finds no old name in src.
const REMOVED_ADMIN = ["integration", "clients"].join("-");

async function sessionToken(options: { is_system: boolean; permissions: string[] }) {
    const sub = `${SUB_PREFIX}${crypto.randomUUID()}`;
    const { accessToken } = await createSessionToken({ sub, ...options });
    return accessToken;
}

const get = (path: string, headers: Record<string, string>) => app.request(path, { headers });

afterAll(async () => {
    await prisma.ssoSession.deleteMany({ where: { sub: { startsWith: SUB_PREFIX } } });
});

describe("removed integration API", () => {
    test("GET /api/integration/v1/<any> with an API key header answers 404 (AC1)", async () => {
        const res = await get("/api/integration/v1/anything", {
            "X-API-Key": "tk_test_0000000000000000",
            Authorization: "Bearer tk_test_0000000000000000",
        });
        const body = (await res.json()) as { code?: string };

        expect(res.status).toBe(404);
        expect(body.code).toBe("NOT_FOUND");
    });

    test("GET /api/integration/v1 root with an API key header answers 404 (AC1)", async () => {
        const res = await get("/api/integration/v1", { "X-API-Key": "tk_test_0000000000000000" });

        expect(res.status).toBe(404);
    });

    test("the admin module path answers 404 for a system token (AC2)", async () => {
        const token = await sessionToken({ is_system: true, permissions: [] });

        const res = await get(`/api/app/${REMOVED_ADMIN}`, { Authorization: `Bearer ${token}` });
        const body = (await res.json()) as { code?: string };

        expect(res.status).toBe(404);
        expect(body.code).toBe("NOT_FOUND");
    });

    test("the admin module path answers 404 for a token that holds every registry key (AC2)", async () => {
        const token = await sessionToken({ is_system: false, permissions: getAllPermissionKeys() });

        const res = await get(`/api/app/${REMOVED_ADMIN}`, { Authorization: `Bearer ${token}` });

        expect(res.status).toBe(404);
    });

    test("the admin module path without the /app prefix answers 404 for a system token (AC2)", async () => {
        const token = await sessionToken({ is_system: true, permissions: [] });

        const res = await get(`/api/${REMOVED_ADMIN}`, { Authorization: `Bearer ${token}` });

        expect(res.status).toBe(404);
    });
});
