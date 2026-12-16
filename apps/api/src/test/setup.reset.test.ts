import { describe, expect, test } from "bun:test";
import prisma from "../config/prisma.js";
import { resetDatabase } from "./setup.js";

describe("resetDatabase", () => {
    test("removes API keys before the client they restrict, and sessions with their refresh tokens", async () => {
        const client = await prisma.integrationClient.create({
            data: { code: "reset_client", name: "Reset client", scopes: [], created_by: "reset@test.local" },
        });
        await prisma.integrationApiKey.create({
            data: { client_id: client.id, key_prefix: "resetkey", key_hash: "a".repeat(64), label: "reset", created_by: "reset@test.local" },
        });
        const session = await prisma.ssoSession.create({
            data: {
                sub: "reset-sub", sid: "reset-sid", email: "reset@test.local", name: "Reset", is_system: false,
                permissions: [], id_token: "token", expires_at: new Date(Date.now() + 60_000),
            },
        });
        await prisma.refreshToken.create({
            data: { jti: "reset-jti", session_id: session.id, expires_at: new Date(Date.now() + 60_000) },
        });

        await resetDatabase();

        expect(await prisma.integrationApiKey.count()).toBe(0);
        expect(await prisma.integrationClient.count()).toBe(0);
        expect(await prisma.refreshToken.count()).toBe(0);
        expect(await prisma.ssoSession.count()).toBe(0);
    });

    test("removes persons before the departments they restrict (N5) and keeps the five seed categories", async () => {
        const department = await prisma.department.create({ data: { slug: "reset-department" } });
        await prisma.person.create({
            data: {
                sub: "reset-person", email: "person@test.local", name: "Reset Person", is_system: false, department_id: department.id,
                holds_requester_key: true, holds_it_staff_key: false, holds_it_admin_key: false, last_login_at: new Date(),
            },
        });

        await resetDatabase();

        expect(await prisma.person.count()).toBe(0);
        expect(await prisma.department.count()).toBe(0);
        expect(await prisma.category.count()).toBe(5);
    });
});
