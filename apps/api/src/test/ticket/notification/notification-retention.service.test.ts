import { afterAll, afterEach, beforeAll, describe, expect, test } from "bun:test";
import prisma from "../../../config/prisma.js";
import { deleteExpiredNotifications } from "../../../modules/application/ticket/notification/jobs/notification-retention.service.js";
import { insertTicket, seedCategory } from "../ticket.fixture.js";
import { cleanupNotifications, clearTicketsOnly, createNotificationWorld, type NotificationWorld } from "./notification.fixture.js";

// T15: the retention job service. `now` and the batch size are arguments. Fixture prefix `ntg-`.
const PREFIX = "ntg-";
const DAY = 86_400_000;
const NOW = new Date("2027-04-01T00:00:00.000Z");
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

async function row(ageDays: number, state: "unseen" | "seen" | "read" = "unseen") {
    if ((await prisma.ticket.findUnique({ where: { number: ticketNumber ?? -1 } })) === null) {
        ticketNumber = (await insertTicket(world.rina, category)).number;
    }
    sequence += 1;
    const created = new Date(NOW.getTime() - ageDays * DAY);
    return prisma.notification.create({
        data: {
            recipient_id: world.rina.person.id, ticket_number: ticketNumber, type: "work_started", audience: "requester",
            dedupe_key: `work_started:${ticketNumber}:v${sequence}`, created_at: created,
            seen_at: state === "unseen" ? null : created, read_at: state === "read" ? created : null,
        },
    });
}
const left = () => prisma.notification.findMany({ where: { recipient_id: world.rina.person.id }, select: { id: true } });

describe("deleteExpiredNotifications", () => {
    test("AC39: a row 91 days old is deleted and a row 89 days old stays", async () => {
        const old = await row(91);
        const fresh = await row(89);
        const result = await deleteExpiredNotifications(NOW);
        expect(result.deleted).toBe(1);
        expect((await left()).map((item) => item.id)).toEqual([fresh.id]);
        expect(old.id).not.toBe(fresh.id);
    });

    test("seen, read, and unseen rows older than 90 days all go", async () => {
        await row(120, "unseen");
        await row(120, "seen");
        await row(120, "read");
        expect((await deleteExpiredNotifications(NOW)).deleted).toBe(3);
        expect(await left()).toHaveLength(0);
    });

    test("a second run deletes nothing", async () => {
        await row(100);
        await deleteExpiredNotifications(NOW);
        expect(await deleteExpiredNotifications(NOW)).toEqual({ deleted: 0, batches: 1 });
    });

    test("a row of exactly 90 days is not deleted (`created_at < now - 90 days`)", async () => {
        await row(90);
        expect((await deleteExpiredNotifications(NOW)).deleted).toBe(0);
    });

    test("the batch loop runs until a batch deletes less than its size, and deletes every expired row", async () => {
        for (let index = 0; index < 5; index += 1) await row(100 + index);
        const fresh = await row(1);
        const result = await deleteExpiredNotifications(NOW, 2);
        expect(result).toEqual({ deleted: 5, batches: 3 });
        expect((await left()).map((item) => item.id)).toEqual([fresh.id]);
    });

    test("a table with a multiple of the batch size ends on a batch that deletes none", async () => {
        for (let index = 0; index < 4; index += 1) await row(100 + index);
        expect(await deleteExpiredNotifications(NOW, 2)).toEqual({ deleted: 4, batches: 3 });
    });
});
