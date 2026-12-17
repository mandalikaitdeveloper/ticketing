import { afterAll, afterEach, beforeAll, describe, expect, spyOn, test } from "bun:test";
import { Client as PgClient } from "pg";
import prisma from "../../../config/prisma.js";
import {
    listNotifications, markNotificationRead, markNotificationsSeen,
} from "../../../modules/application/ticket/notification/notification.service.js";
import { ResponseNotificationListSchema, ResponseNotificationSchema } from "../../../modules/application/ticket/notification/notification.schema.js";
import { createTicket } from "../../../modules/application/ticket/ticket.service.js";
import { createBody, insertTicket, REQUESTER_SESSION, seedCategory } from "../ticket.fixture.js";
import { cleanupNotifications, clearTicketsOnly, createNotificationWorld, type NotificationWorld } from "./notification.fixture.js";

// T12: the bell reads and marks (AC28 to AC33, AC37, AC38, AB1). Fixture prefix `ntb-`.
const PREFIX = "ntb-";
let world: NotificationWorld;
let category: Awaited<ReturnType<typeof seedCategory>>;
let ticketNumber: number;
let sequence = 0;

beforeAll(async () => {
    world = await createNotificationWorld(PREFIX);
    category = await seedCategory();
});
afterEach(async () => {
    await clearTicketsOnly(PREFIX);
});
afterAll(async () => {
    await cleanupNotifications(PREFIX);
});

async function give(recipient: { person: { id: string } }, overrides: { seen?: boolean; read?: boolean; staffId?: string; type?: "work_started" | "ticket_assigned" } = {}) {
    if (ticketNumber === undefined || (await prisma.ticket.findUnique({ where: { number: ticketNumber } })) === null) {
        ticketNumber = (await insertTicket(world.rina, category, { title: "Printer mati" })).number;
    }
    sequence += 1;
    const type = overrides.type ?? "work_started";
    return prisma.notification.create({
        data: {
            recipient_id: recipient.person.id, ticket_number: ticketNumber, type, audience: "requester", dedupe_key: `${type}:${ticketNumber}:v${sequence}`,
            ...(type === "ticket_assigned" ? { staff_id: overrides.staffId ?? world.s1.person.id } : {}),
            seen_at: overrides.seen || overrides.read ? new Date() : null, read_at: overrides.read ? new Date() : null,
        },
    });
}

describe("listNotifications", () => {
    test("AC28: the unseen count is 3, then 0 after seen", async () => {
        const rows = [await give(world.rina), await give(world.rina), await give(world.rina)];
        expect((await listNotifications(world.rina.sub)).unseen_count).toBe(3);
        await markNotificationsSeen(world.rina.sub, { up_to_id: rows[2]!.id });
        expect((await listNotifications(world.rina.sub)).unseen_count).toBe(0);
    });

    test("AC32: 25 rows give the 20 newest by id descending, and the answer fits the shared schema", async () => {
        const rows = [];
        for (let index = 0; index < 25; index += 1) rows.push(await give(world.rina));
        const answer = await listNotifications(world.rina.sub);
        expect(ResponseNotificationListSchema.safeParse(JSON.parse(JSON.stringify(answer))).success).toBe(true);
        expect(answer.items).toHaveLength(20);
        expect(answer.items.map((item) => item.id)).toEqual(rows.slice(5).map((row) => row.id).reverse());
        expect(answer.unseen_count).toBe(25);
    });

    test("AC33: the item names the current title and the current staff name after a rename", async () => {
        await give(world.rina, { type: "ticket_assigned", staffId: world.s1.person.id });
        await prisma.person.update({ where: { id: world.s1.person.id }, data: { name: "Staf Satu Baru" } });
        await prisma.ticket.update({ where: { number: ticketNumber }, data: { title: "Judul baru" } });
        const [item] = (await listNotifications(world.rina.sub)).items;
        expect(item).toMatchObject({ ticket: { number: ticketNumber, title: "Judul baru" }, staff: { id: world.s1.person.id, name: "Staf Satu Baru" } });
        await prisma.person.update({ where: { id: world.s1.person.id }, data: { name: "Staf Satu" } });
    });

    test("AC41: a priority_dropped item names the new level; any other item has null", async () => {
        await give(world.rina);
        await give(world.rina);
        sequence += 1;
        await prisma.notification.create({
            data: { recipient_id: world.rina.person.id, ticket_number: ticketNumber, type: "priority_dropped", audience: "requester", dedupe_key: `priority_dropped:${ticketNumber}:v${sequence}`, priority: "medium" },
        });

        const answer = await listNotifications(world.rina.sub);

        expect(answer.items.map((item) => [item.type, item.priority])).toEqual([["priority_dropped", "medium"], ["work_started", null], ["work_started", null]]);
        expect(ResponseNotificationListSchema.safeParse(JSON.parse(JSON.stringify(answer))).success).toBe(true);
    });

    test("AC38: a `<script>` title returns as typed", async () => {
        await give(world.rina);
        await prisma.ticket.update({ where: { number: ticketNumber }, data: { title: "<script>alert(1)</script>" } });
        expect((await listNotifications(world.rina.sub)).items[0]!.ticket.title).toBe("<script>alert(1)</script>");
    });

    test("a person sees only own rows, and Z with no row gets an empty list", async () => {
        await give(world.rina);
        expect(await listNotifications(world.z.sub)).toEqual({ items: [], unseen_count: 0 });
        expect((await listNotifications(world.dani.sub)).items).toHaveLength(0);
    });

    test("a session with no person row gives 403", async () => {
        await expect(listNotifications(`${PREFIX}nobody`)).rejects.toMatchObject({ statusCode: 403 });
    });

    test("the list runs two queries for the rows and the count (D09)", async () => {
        await give(world.rina);
        // Count the statements that reach Postgres (every pooled query goes through `Client.prototype.query`).
        const statements: string[] = [];
        const original = PgClient.prototype.query;
        const spy = spyOn(PgClient.prototype, "query").mockImplementation(function (this: unknown, ...args: unknown[]) {
            const first = args[0];
            statements.push(typeof first === "string" ? first : String((first as { text?: string }).text));
            return (original as (...inner: unknown[]) => unknown).apply(this, args);
        } as typeof original);
        try {
            const answer = await listNotifications(world.rina.sub);
            expect(answer.items).toHaveLength(1);
        } finally {
            spy.mockRestore();
        }
        // One read with the ticket and the staff joined, and one count: no query for each row.
        const onNotifications = statements.filter((text) => text.includes('"notifications"'));
        expect(onNotifications).toHaveLength(2);
        expect(onNotifications.filter((text) => /count\(/i.test(text))).toHaveLength(1);
    });
});

describe("markNotificationsSeen", () => {
    test("A11: a session with no person row gives 403", async () => {
        await expect(markNotificationsSeen(`${PREFIX}nobody`, { up_to_id: 1 })).rejects.toMatchObject({ statusCode: 403 });
    });

    test("AC29: seen up to the largest id sets the count to 0 and leaves `read_at` null", async () => {
        const row = await give(world.rina);
        const answer = await markNotificationsSeen(world.rina.sub, { up_to_id: row.id });
        expect(answer).toEqual({ unseen_count: 0 });
        const stored = await prisma.notification.findUniqueOrThrow({ where: { id: row.id } });
        expect(stored.seen_at).not.toBeNull();
        expect(stored.read_at).toBeNull();
    });

    test("AC30: a row inserted after the list read, with a larger id, stays unseen after seen with the older `up_to_id`", async () => {
        const first = await give(world.rina);
        const later = await give(world.rina);
        const answer = await markNotificationsSeen(world.rina.sub, { up_to_id: first.id });
        expect(answer).toEqual({ unseen_count: 1 });
        expect((await prisma.notification.findUniqueOrThrow({ where: { id: later.id } })).seen_at).toBeNull();
    });

    test("AC30: A1 opens the panel (everything seen, count 0); a new event for A1 follows; the next check shows 1", async () => {
        await createTicket(world.rina.sub, createBody(category.id), REQUESTER_SESSION);
        const opened = await listNotifications(world.a1.sub);
        expect(opened.unseen_count).toBe(1);
        await markNotificationsSeen(world.a1.sub, { up_to_id: Math.max(...opened.items.map((item) => item.id)) });
        expect((await listNotifications(world.a1.sub)).unseen_count).toBe(0);

        await createTicket(world.rina.sub, createBody(category.id), REQUESTER_SESSION);

        expect((await listNotifications(world.a1.sub)).unseen_count).toBe(1);
    });

    test("an `up_to_id` above the largest id marks every own row", async () => {
        await give(world.rina);
        await give(world.rina);
        expect(await markNotificationsSeen(world.rina.sub, { up_to_id: 2_000_000_000 })).toEqual({ unseen_count: 0 });
    });

    test("AC37: Rina's seen changes only her rows", async () => {
        const mine = await give(world.rina);
        const theirs = await give(world.a1);
        await markNotificationsSeen(world.rina.sub, { up_to_id: theirs.id });
        expect((await prisma.notification.findUniqueOrThrow({ where: { id: mine.id } })).seen_at).not.toBeNull();
        expect((await prisma.notification.findUniqueOrThrow({ where: { id: theirs.id } })).seen_at).toBeNull();
    });

    test("T07: two parallel seen calls end in the same state and keep the first `seen_at`", async () => {
        const row = await give(world.rina);
        const answers = await Promise.all([
            markNotificationsSeen(world.rina.sub, { up_to_id: row.id }),
            markNotificationsSeen(world.rina.sub, { up_to_id: row.id }),
        ]);
        expect(answers).toEqual([{ unseen_count: 0 }, { unseen_count: 0 }]);
        expect((await prisma.notification.findUniqueOrThrow({ where: { id: row.id } })).seen_at).not.toBeNull();
    });
});

describe("markNotificationRead", () => {
    test("AC31: read sets `read_at` and `seen_at`, and a second read changes nothing and answers the item", async () => {
        const row = await give(world.rina);
        const first = await markNotificationRead(world.rina.sub, row.id);
        expect(ResponseNotificationSchema.safeParse(JSON.parse(JSON.stringify(first))).success).toBe(true);
        expect(first.read_at).not.toBeNull();
        expect(first.seen_at).not.toBeNull();
        const second = await markNotificationRead(world.rina.sub, row.id);
        expect(second.read_at).toEqual(first.read_at);
        expect(second.seen_at).toEqual(first.seen_at);
    });

    test("read keeps the `seen_at` of a row that was seen before", async () => {
        const row = await give(world.rina, { seen: true });
        const before = (await prisma.notification.findUniqueOrThrow({ where: { id: row.id } })).seen_at;
        const answer = await markNotificationRead(world.rina.sub, row.id);
        expect(answer.seen_at).toEqual(before);
        expect(answer.read_at).not.toBeNull();
    });

    test("AC37: Rina reads the id of A1: 404 NOTIFICATION_NOT_FOUND, and the row of A1 stays unread; a missing id gives the same 404", async () => {
        const theirs = await give(world.a1);
        const notYours = await markNotificationRead(world.rina.sub, theirs.id).then(() => null, (error: unknown) => error);
        const missing = await markNotificationRead(world.rina.sub, 2_000_000_000).then(() => null, (error: unknown) => error);
        expect(notYours).toMatchObject({ statusCode: 404, code: "NOTIFICATION_NOT_FOUND" });
        expect(missing).toMatchObject({ statusCode: 404, code: "NOTIFICATION_NOT_FOUND" });
        expect((notYours as Error).message).toBe((missing as Error).message);
        const stored = await prisma.notification.findUniqueOrThrow({ where: { id: theirs.id } });
        expect(stored.read_at).toBeNull();
        expect(stored.seen_at).toBeNull();
    });

    test("a session with no person row gives 403", async () => {
        await expect(markNotificationRead(`${PREFIX}nobody`, 1)).rejects.toMatchObject({ statusCode: 403 });
    });
});
