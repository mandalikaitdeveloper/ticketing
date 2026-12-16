import { afterAll, afterEach, beforeAll, describe, expect, test } from "bun:test";
import prisma from "../../../config/prisma.js";
import { redisClient } from "../../../config/redis.js";
import {
    acquireNotificationRetentionLock, NOTIFICATION_RETENTION_LOCK_KEY,
} from "../../../modules/application/ticket/notification/jobs/notification-retention.queue.js";
import { processNotificationRetentionJob } from "../../../modules/application/ticket/notification/jobs/notification-retention.worker.js";
import { acquireTargetMissedLock, TARGET_MISSED_LOCK_KEY } from "../../../modules/application/ticket/notification/jobs/target-missed.queue.js";
import { processTargetMissedJob } from "../../../modules/application/ticket/notification/jobs/target-missed.worker.js";
import { insertTicket, seedCategory } from "../ticket.fixture.js";
import { cleanupNotifications, clearTicketsOnly, createNotificationWorld, withFailingNotificationInsert, type NotificationWorld } from "./notification.fixture.js";

// J03, J05, J06: the processors of the two jobs, called with a fake job (no queue, no clock mock). Fixture prefix `ntj-`.
const PREFIX = "ntj-";
const DAY = 86_400_000;
let world: NotificationWorld;
let category: Awaited<ReturnType<typeof seedCategory>>;

beforeAll(async () => {
    world = await createNotificationWorld(PREFIX);
    category = await seedCategory();
});
afterEach(async () => {
    await redisClient.del(TARGET_MISSED_LOCK_KEY, NOTIFICATION_RETENTION_LOCK_KEY);
    await clearTicketsOnly(PREFIX);
});
afterAll(async () => {
    await cleanupNotifications(PREFIX);
});

const dueTicket = () => insertTicket(world.rina, category, { status: "in_progress", assignee_id: world.s1.person.id, target_at: new Date(Date.now() - 3_600_000) });
const rowCount = () => prisma.notification.count({ where: { ticket: { requester: { sub: { startsWith: PREFIX } } } } });

/** A BEFORE DELETE trigger that raises: the retention statement fails the way a database fault would. */
async function withFailingDelete<T>(run: () => Promise<T>): Promise<T> {
    await prisma.$executeRaw`
        CREATE OR REPLACE FUNCTION notification_test_fail_delete() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN RAISE EXCEPTION 'forced notifications delete failure'; END $$`;
    await prisma.$executeRaw`
        CREATE TRIGGER notification_test_fail_delete BEFORE DELETE ON notifications
        FOR EACH ROW EXECUTE FUNCTION notification_test_fail_delete()`;
    try {
        return await run();
    } finally {
        await prisma.$executeRaw`DROP TRIGGER IF EXISTS notification_test_fail_delete ON notifications`;
        await prisma.$executeRaw`DROP FUNCTION IF EXISTS notification_test_fail_delete()`;
    }
}

describe("processTargetMissedJob", () => {
    test("a run with the lock free writes the rows and releases the lock", async () => {
        const ticket = await dueTicket();
        const result = await processTargetMissedJob({ id: "j1", data: {} });
        expect(result).toEqual({ written: 4, skipped: false });
        expect(await prisma.notification.count({ where: { ticket_number: ticket.number } })).toBe(4);
        expect(await redisClient.get(TARGET_MISSED_LOCK_KEY)).toBeNull();
    });

    test("a run that does not get the lock ends at once, writes nothing, and leaves the other lock alone", async () => {
        await dueTicket();
        expect(await acquireTargetMissedLock("other-run")).toBe(true);
        const result = await processTargetMissedJob({ id: "j2", data: {} });
        expect(result).toEqual({ written: 0, skipped: true });
        expect(await rowCount()).toBe(0);
        expect(await redisClient.get(TARGET_MISSED_LOCK_KEY)).toBe("other-run");
    });

    test("an error is passed on so BullMQ retries, and the lock is released", async () => {
        await dueTicket();
        await expect(withFailingNotificationInsert(() => processTargetMissedJob({ id: "j3", data: {} }))).rejects.toThrow("forced notifications failure");
        expect(await redisClient.get(TARGET_MISSED_LOCK_KEY)).toBeNull();
        expect(await rowCount()).toBe(0);
        // The retry finds the lock free and writes the rows.
        expect((await processTargetMissedJob({ id: "j3", data: {} })).written).toBe(4);
    });

    test.each([[{ unknown: 1 }], ["text"], [null]])("a payload %j is refused before any work, and the lock is not taken", async (data) => {
        await dueTicket();
        await expect(processTargetMissedJob({ id: "j4", data })).rejects.toThrow();
        expect(await rowCount()).toBe(0);
        expect(await redisClient.get(TARGET_MISSED_LOCK_KEY)).toBeNull();
    });
});

describe("processNotificationRetentionJob", () => {
    async function oldRow() {
        const ticket = await insertTicket(world.rina, category);
        return prisma.notification.create({
            data: {
                recipient_id: world.rina.person.id, ticket_number: ticket.number, type: "work_started", audience: "requester",
                dedupe_key: `work_started:${ticket.number}:v2`, created_at: new Date(Date.now() - 100 * DAY),
            },
        });
    }

    test("a run with the lock free deletes the old rows and releases the lock", async () => {
        const row = await oldRow();
        const result = await processNotificationRetentionJob({ id: "r1", data: {} });
        expect(result).toMatchObject({ deleted: 1, skipped: false });
        expect(await prisma.notification.findUnique({ where: { id: row.id } })).toBeNull();
        expect(await redisClient.get(NOTIFICATION_RETENTION_LOCK_KEY)).toBeNull();
    });

    test("a run that does not get the lock ends at once and deletes nothing", async () => {
        const row = await oldRow();
        expect(await acquireNotificationRetentionLock("other-run")).toBe(true);
        expect(await processNotificationRetentionJob({ id: "r2", data: {} })).toEqual({ deleted: 0, batches: 0, skipped: true });
        expect(await prisma.notification.findUnique({ where: { id: row.id } })).not.toBeNull();
        expect(await redisClient.get(NOTIFICATION_RETENTION_LOCK_KEY)).toBe("other-run");
    });

    test("an error is passed on so BullMQ retries, and the lock is released", async () => {
        const row = await oldRow();
        await expect(withFailingDelete(() => processNotificationRetentionJob({ id: "r3", data: {} }))).rejects.toThrow("forced notifications delete failure");
        expect(await redisClient.get(NOTIFICATION_RETENTION_LOCK_KEY)).toBeNull();
        expect(await prisma.notification.findUnique({ where: { id: row.id } })).not.toBeNull();
    });

    test.each([[{ unknown: 1 }], ["text"], [null]])("a payload %j is refused before any work", async (data) => {
        const row = await oldRow();
        await expect(processNotificationRetentionJob({ id: "r4", data })).rejects.toThrow();
        expect(await prisma.notification.findUnique({ where: { id: row.id } })).not.toBeNull();
        expect(await redisClient.get(NOTIFICATION_RETENTION_LOCK_KEY)).toBeNull();
    });
});
