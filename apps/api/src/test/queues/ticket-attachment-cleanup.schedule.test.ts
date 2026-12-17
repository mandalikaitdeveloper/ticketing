import { afterAll, describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { BULL_PREFIX, QUEUES } from "../../config/queue.js";
import { redisClient } from "../../config/redis.js";
import { SWEEP_CURSOR_KEY, writeSweepCursor } from "../../lib/sweep-cursor.js";
import {
    bootstrapTicketAttachmentCleanup, getTicketAttachmentCleanupQueue,
} from "../../modules/application/ticket/attachment-cleanup/attachment-cleanup.queue.js";
import { createTicketAttachmentCleanupWorker } from "../../modules/application/ticket/attachment-cleanup/attachment-cleanup.worker.js";

// T12, J09: two Job Schedulers with fixed ids on one queue, however often the bootstrap runs. Remove the keys only:
// the queue is a module singleton that other files use too.
afterAll(async () => {
    await getTicketAttachmentCleanupQueue().obliterate({ force: true });
    await redisClient.del(SWEEP_CURSOR_KEY);
});

describe("ticket attachment cleanup schedule (J09)", () => {
    test("the queue name is ticket-attachment-cleanup (with the test prefix in a test run)", () => {
        expect(QUEUES.TICKET_ATTACHMENT_CLEANUP).toBe("test-ticket-attachment-cleanup");
    });

    test("two Job Schedulers, every 15 minutes and daily at 02:00 Asia/Jakarta, one of each however often the bootstrap runs", async () => {
        await bootstrapTicketAttachmentCleanup();
        await bootstrapTicketAttachmentCleanup();

        const schedulers = await getTicketAttachmentCleanupQueue().getJobSchedulers();

        expect(schedulers).toHaveLength(2);
        const byKey = Object.fromEntries(schedulers.map((scheduler) => [scheduler.key, scheduler]));
        expect(byKey["ticket-attachment-cleanup-retry"]).toMatchObject({ name: "retry", pattern: "*/15 * * * *", tz: "Asia/Jakarta" });
        expect(byKey["ticket-attachment-cleanup-sweep"]).toMatchObject({ name: "sweep", pattern: "0 2 * * *", tz: "Asia/Jakarta" });
    });

    test("J05: both schedulers retry 3 times with exponential backoff (A06)", async () => {
        await bootstrapTicketAttachmentCleanup();

        const schedulers = await getTicketAttachmentCleanupQueue().getJobSchedulers();

        expect(schedulers).toHaveLength(2);
        for (const scheduler of schedulers) {
            expect(scheduler.template?.opts).toMatchObject({ attempts: 3, backoff: { type: "exponential", delay: 60_000 } });
        }
    });

    test("the keys live under the ticketing prefix, and none under bull:", async () => {
        await bootstrapTicketAttachmentCleanup();
        const keysOf = async (pattern: string): Promise<string[]> => {
            const keys: string[] = [];
            let cursor = "0";
            do {
                const [next, batch] = await redisClient.scan(cursor, "MATCH", pattern, "COUNT", 500);
                cursor = next;
                keys.push(...batch);
            } while (cursor !== "0");
            return keys;
        };

        expect(BULL_PREFIX).toBe("ticketing");
        expect(getTicketAttachmentCleanupQueue().opts.prefix).toBe(BULL_PREFIX);
        expect(await keysOf(`ticketing:${QUEUES.TICKET_ATTACHMENT_CLEANUP}:*`)).not.toHaveLength(0);
        expect(await keysOf(`bull:${QUEUES.TICKET_ATTACHMENT_CLEANUP}:*`)).toHaveLength(0);
    });

    test("the worker uses the ticketing prefix", async () => {
        const worker = createTicketAttachmentCleanupWorker();
        try {
            expect(worker.opts.prefix).toBe(BULL_PREFIX);
            expect(worker.name).toBe(QUEUES.TICKET_ATTACHMENT_CLEANUP);
        } finally {
            await worker.close();
        }
    });

    test("the cursor key is ticketing:ticket-attachment-sweep:cursor with no TTL", async () => {
        await writeSweepCursor("token");

        expect(SWEEP_CURSOR_KEY).toBe("ticketing:ticket-attachment-sweep:cursor");
        expect(await redisClient.ttl(SWEEP_CURSOR_KEY)).toBe(-1);
    });

    test("worker.ts registers the worker and the bootstrap", () => {
        const source = readFileSync(join(import.meta.dir, "../../worker.ts"), "utf8");

        expect(source).toContain("createTicketAttachmentCleanupWorker()");
        expect(source).toContain("QUEUES.TICKET_ATTACHMENT_CLEANUP");
        expect(source).toContain("bootstrapTicketAttachmentCleanup()");
    });
});
