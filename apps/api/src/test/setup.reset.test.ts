import { describe, expect, test } from "bun:test";
import prisma from "../config/prisma.js";
import { redisClient } from "../config/redis.js";
import { flushRedis, resetDatabase } from "./setup.js";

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

    test("removes tickets and their history before the persons they restrict, and restarts the number at 1 (N8, AC14)", async () => {
        const person = await prisma.person.create({
            data: {
                sub: "reset-requester", email: "requester@test.local", name: "Reset Requester", is_system: false,
                holds_requester_key: true, holds_it_staff_key: false, holds_it_admin_key: false, last_login_at: new Date(),
            },
        });
        const category = await prisma.category.findFirstOrThrow({ orderBy: { sort_order: "asc" } });
        const ticket = await prisma.ticket.create({
            data: {
                requester_id: person.id, category_id: category.id, type: "incident", title: "Reset ticket", description: "Reset text",
                idempotency_key: crypto.randomUUID(), request_hash: "b".repeat(64),
            },
        });
        await prisma.ticketChange.create({
            data: { ticket_number: ticket.number, type: "created", version: 1, actor_id: person.id, after: { status: "new" } },
        });

        await resetDatabase();

        expect(await prisma.ticketChange.count()).toBe(0);
        expect(await prisma.ticket.count()).toBe(0);
        expect(await prisma.person.count()).toBe(0);

        const next = await seedTicketAfterReset();
        expect(next.number).toBe(1);
    });

    test("removes replies, files, links, and cleanup rows before the ticket and persons they restrict (N4, L009)", async () => {
        const person = await prisma.person.create({
            data: {
                sub: "reset-replier", email: "replier@test.local", name: "Reset Replier", is_system: false,
                holds_requester_key: true, holds_it_staff_key: false, holds_it_admin_key: false, last_login_at: new Date(),
            },
        });
        const category = await prisma.category.findFirstOrThrow({ orderBy: { sort_order: "asc" } });
        const ticket = await prisma.ticket.create({
            data: {
                requester_id: person.id, category_id: category.id, type: "incident", title: "Reply ticket", description: "Reply text",
                idempotency_key: crypto.randomUUID(), request_hash: "d".repeat(64),
            },
        });
        const reply = await prisma.ticketReply.create({
            data: {
                ticket_number: ticket.number, sender_id: person.id, sender_role: "requester", body: "Hello", version: 2,
                idempotency_key: crypto.randomUUID(), request_hash: "e".repeat(64),
            },
        });
        const attachment = await prisma.ticketAttachment.create({
            data: {
                ticket_number: ticket.number, reply_id: reply.id, position: 1, object_key: `ticket-attachments/${crypto.randomUUID()}.png`,
                kind: "png", original_name: "foto.png", size_bytes: 10,
            },
        });
        await prisma.ticketAttachmentLink.create({
            data: { attachment_id: attachment.id, person_id: person.id, expires_at: new Date(Date.now() + 60_000) },
        });
        await prisma.storageCleanup.create({ data: { object_key: `ticket-attachments/${crypto.randomUUID()}.pdf`, reason: "orphan_upload" } });

        await resetDatabase();

        expect(await prisma.ticketAttachmentLink.count()).toBe(0);
        expect(await prisma.ticketAttachment.count()).toBe(0);
        expect(await prisma.ticketReply.count()).toBe(0);
        expect(await prisma.storageCleanup.count()).toBe(0);
        expect(await prisma.ticket.count()).toBe(0);
        expect(await prisma.person.count()).toBe(0);
    });
});

describe("flushRedis", () => {
    test("removes the sweep cursor key of the attachment cleanup (N7)", async () => {
        const key = "ticketing:ticket-attachment-sweep:cursor";
        await redisClient.set(key, "cursor-token");
        expect(await redisClient.get(key)).toBe("cursor-token");

        await flushRedis();

        expect(await redisClient.get(key)).toBeNull();
    });
});

describe("resetDatabase: default hours (N3, AC28)", () => {
    const hoursByPriority = async () =>
        Object.fromEntries((await prisma.ticketTargetDefault.findMany()).map((row) => [row.priority, row.resolution_hours]));

    test("puts the three default rows back to 8, 24, and 48 after a test changed them", async () => {
        await prisma.ticketTargetDefault.update({ where: { priority: "high" }, data: { resolution_hours: 6 } });
        await prisma.ticketTargetDefault.update({ where: { priority: "low" }, data: { resolution_hours: 720 } });

        await resetDatabase();

        expect(await hoursByPriority()).toEqual({ high: 8, medium: 24, low: 48 });
    });

    test("keeps exactly three rows when nothing changed", async () => {
        await resetDatabase();

        expect(await prisma.ticketTargetDefault.count()).toBe(3);
        expect(await hoursByPriority()).toEqual({ high: 8, medium: 24, low: 48 });
    });
});

/** Create one person and one ticket after a reset, and return the ticket. The next reset cleans them. */
async function seedTicketAfterReset() {
    const person = await prisma.person.create({
        data: {
            sub: "reset-requester-2", email: "requester2@test.local", name: "Reset Requester 2", is_system: false,
            holds_requester_key: true, holds_it_staff_key: false, holds_it_admin_key: false, last_login_at: new Date(),
        },
    });
    const category = await prisma.category.findFirstOrThrow({ orderBy: { sort_order: "asc" } });
    return prisma.ticket.create({
        data: {
            requester_id: person.id, category_id: category.id, type: "service", title: "Second", description: "Second text",
            idempotency_key: crypto.randomUUID(), request_hash: "c".repeat(64),
        },
    });
}
