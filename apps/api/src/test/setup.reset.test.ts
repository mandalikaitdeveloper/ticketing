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
                uploader_id: person.id, ticket_number: ticket.number, reply_id: reply.id, position: 1, object_key: `ticket-attachments/${crypto.randomUUID()}.png`,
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

describe("resetDatabase: holidays and categories (N5, S8)", () => {
    const SEED_NAMES = ["Akun dan akses", "Aplikasi", "Jaringan", "Perangkat kerja", "Lainnya"];

    test("empties holidays", async () => {
        await prisma.holiday.createMany({
            data: [{ date: new Date("2026-12-25T00:00:00Z"), name: "Natal" }, { date: new Date("2027-01-01T00:00:00Z"), name: "Tahun Baru" }],
        });
        expect(await prisma.holiday.count()).toBe(2);

        await resetDatabase();

        expect(await prisma.holiday.count()).toBe(0);
    });

    test("puts the five seed categories back with numbers 1 to 5, all active, after a test added, renamed, and deactivated rows", async () => {
        const seed = await prisma.category.findMany({ orderBy: { sort_order: "asc" } });
        await prisma.category.create({ data: { name: "Printer", sort_order: 6 } });
        await prisma.category.update({ where: { id: seed[0]!.id }, data: { name: "Renamed seed", sort_order: 42, is_active: false } });
        await prisma.category.update({ where: { id: seed[2]!.id }, data: { is_active: false } });

        await resetDatabase();

        const after = await prisma.category.findMany({ orderBy: { sort_order: "asc" } });
        expect(after).toHaveLength(5);
        expect(after.map((row) => row.sort_order)).toEqual([1, 2, 3, 4, 5]);
        expect(after.every((row) => row.is_active)).toBe(true);
        expect(after.map((row) => row.name)).toEqual(SEED_NAMES);
    });

    test("keeps the id of a seed row that a test did not rename", async () => {
        const before = await prisma.category.findMany({ orderBy: { sort_order: "asc" } });

        await resetDatabase();

        const after = await prisma.category.findMany({ orderBy: { sort_order: "asc" } });
        expect(after.map((row) => row.id)).toEqual(before.map((row) => row.id));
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
