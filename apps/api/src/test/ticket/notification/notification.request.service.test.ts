import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import prisma from "../../../config/prisma.js";
import { postReply } from "../../../modules/application/ticket/reply/reply.service.js";
import { cancelTicket, createTicket, editTicket } from "../../../modules/application/ticket/ticket.service.js";
import { installFakeStorage, type FakeStorage } from "../../helpers/fake-storage.js";
import { PERMISSIONS } from "../../../lib/permissions.js";
import { createBody, createPerson, insertTicket, REQUESTER_SESSION, seedCategory } from "../ticket.fixture.js";
import {
    cleanupNotifications, clearTicketsOnly, createNotificationWorld, recipientsOf, withFailingNotificationInsert, type NotificationWorld,
} from "./notification.fixture.js";

// T9: the notification of the S2 and S3 call sites (create, cancel, Requester reply). Fixture prefix `ntr-`.
const PREFIX = "ntr-";
let world: NotificationWorld;
let category: Awaited<ReturnType<typeof seedCategory>>;
let fake: FakeStorage;

beforeAll(async () => {
    world = await createNotificationWorld(PREFIX);
});
beforeEach(async () => {
    fake = installFakeStorage();
    category = await seedCategory();
});
afterEach(async () => {
    fake.restore();
    await clearTicketsOnly(PREFIX);
});
afterAll(async () => {
    await cleanupNotifications(PREFIX);
});

const count = () => prisma.notification.count({ where: { ticket: { requester: { sub: { startsWith: PREFIX } } } } });
const reply = (version: number) => ({ body: "Masih mati", version, idempotency_key: crypto.randomUUID() });

describe("ticket_created and ticket_cancelled (AC1, AC2, AC25)", () => {
    test("AC1: create gives A1 and A2 one `ticket_created` each, and Rina, S1, Z, and Nia none", async () => {
        const result = await createTicket(world.rina.sub, createBody(category.id), REQUESTER_SESSION);
        expect(await recipientsOf(result.number, "ticket_created", world)).toEqual({ a1: "it_admin", a2: "it_admin", a3: "it_admin" });
        const rows = await prisma.notification.findMany({ where: { ticket_number: result.number } });
        expect(rows.map((row) => row.dedupe_key)).toEqual([`ticket_created:${result.number}:v1`, `ticket_created:${result.number}:v1`, `ticket_created:${result.number}:v1`]);
    });

    test("rbac AC14: a holder of `ticket:read-all` without `ticket:assign` gets no `ticket_created`; the holders of `ticket:assign` do", async () => {
        const reader = await createPerson(PREFIX, "reader", { name: "Reader", keys: {}, extraKeys: [PERMISSIONS.ticketing.ticketReadAll] });

        const result = await createTicket(world.rina.sub, createBody(category.id), REQUESTER_SESSION);

        expect(await prisma.notification.count({ where: { ticket_number: result.number, recipient_id: reader.person.id } })).toBe(0);
        expect(await recipientsOf(result.number, "ticket_created", world)).toEqual({ a1: "it_admin", a2: "it_admin", a3: "it_admin" });
    });

    test("AC25: a replay of the create with the same key, by the read before the insert, writes no second row", async () => {
        const body = createBody(category.id);
        await createTicket(world.rina.sub, body, REQUESTER_SESSION);
        const before = await count();
        const replay = await createTicket(world.rina.sub, body, REQUESTER_SESSION);
        expect(replay.replayed).toBe(true);
        expect(await count()).toBe(before);
    });

    test("AC25: a parallel create with the same key (the P2002 path) writes one set of rows", async () => {
        const body = createBody(category.id);
        const results = await Promise.all([
            createTicket(world.rina.sub, body, REQUESTER_SESSION), createTicket(world.rina.sub, body, REQUESTER_SESSION),
        ]);
        expect(results.filter((result) => !result.replayed)).toHaveLength(1);
        expect(await count()).toBe(3);
    });

    test("AC2: cancel gives the IT Admins one `ticket_cancelled` each", async () => {
        const ticket = await insertTicket(world.rina, category);
        await cancelTicket(world.rina.sub, ticket.number, { version: ticket.version }, REQUESTER_SESSION);
        expect(await recipientsOf(ticket.number, "ticket_cancelled", world)).toEqual({ a1: "it_admin", a2: "it_admin", a3: "it_admin" });
    });

    test("a 409 STALE_VERSION on cancel writes no notification", async () => {
        const ticket = await insertTicket(world.rina, category);
        await expect(cancelTicket(world.rina.sub, ticket.number, { version: ticket.version + 5 }, REQUESTER_SESSION)).rejects.toMatchObject({ statusCode: 409 });
        expect(await count()).toBe(0);
    });

    test("AC24: a forced failure of the notification insert on create rolls back the ticket and its history row (N6)", async () => {
        const before = { tickets: await prisma.ticket.count(), changes: await prisma.ticketChange.count() };
        await expect(withFailingNotificationInsert(() => createTicket(world.rina.sub, createBody(category.id), REQUESTER_SESSION))).rejects.toThrow("forced notifications failure");
        expect(await prisma.ticket.count()).toBe(before.tickets);
        expect(await prisma.ticketChange.count()).toBe(before.changes);
        expect(await count()).toBe(0);
    });

    test("AC34: an edit writes no notification, and the panel read shows the current title", async () => {
        const created = await createTicket(world.rina.sub, createBody(category.id), REQUESTER_SESSION);
        const rowsBefore = await prisma.notification.count({ where: { ticket_number: created.number } });
        await editTicket(world.rina.sub, created.number, {
            version: created.version, title: "Judul baru", type: created.type, category_id: category.id, description: created.description,
        }, REQUESTER_SESSION);
        expect(await prisma.notification.count({ where: { ticket_number: created.number } })).toBe(rowsBefore);
        const row = await prisma.notification.findFirstOrThrow({ where: { ticket_number: created.number }, select: { ticket: { select: { title: true } } } });
        expect(row.ticket.title).toBe("Judul baru");
    });
});

describe("requester_replied (AC9, AC10)", () => {
    test("AC9: a Requester reply on an assigned `new` ticket gives the assignee one `requester_replied`", async () => {
        const ticket = await insertTicket(world.rina, category, { assignee_id: world.s1.person.id });
        await postReply(world.rina.sub, ticket.number, reply(ticket.version), [], REQUESTER_SESSION);
        expect(await recipientsOf(ticket.number, "requester_replied", world)).toEqual({ s1: "assignee" });
    });

    test("AC10: a Requester reply on a `new` ticket with no assignee gives every IT Admin one row", async () => {
        const ticket = await insertTicket(world.rina, category);
        await postReply(world.rina.sub, ticket.number, reply(ticket.version), [], REQUESTER_SESSION);
        expect(await recipientsOf(ticket.number, "requester_replied", world)).toEqual({ a1: "it_admin", a2: "it_admin", a3: "it_admin" });
    });

    test("a 409 STALE_VERSION on a reply writes no notification", async () => {
        const ticket = await insertTicket(world.rina, category);
        await expect(postReply(world.rina.sub, ticket.number, reply(ticket.version + 3), [], REQUESTER_SESSION)).rejects.toMatchObject({ statusCode: 409 });
        expect(await count()).toBe(0);
    });
});
