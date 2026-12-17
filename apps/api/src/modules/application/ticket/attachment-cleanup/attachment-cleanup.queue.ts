import { createHash } from "node:crypto";
import { Queue } from "bullmq";
import { BULL_PREFIX, bullConnection, QUEUES } from "../../../../config/queue.js";
import { logger } from "../../../../lib/logger.js";

/** Fixed scheduler ids keep one schedule of each kind across worker restarts (J09). */
export const RETRY_SCHEDULER_ID = "ticket-attachment-cleanup-retry";
export const SWEEP_SCHEDULER_ID = "ticket-attachment-cleanup-sweep";

/** The jobs carry no data. The sweep job reads its cursor from Redis (J04, J06). */
export type TicketAttachmentCleanupJobData = Record<string, never>;
export type TicketAttachmentCleanupJobName = "retry" | "sweep";

const ENQUEUE_ATTEMPTS = 5;
const ENQUEUE_BACKOFF_MS = 500;

let queue: Queue<TicketAttachmentCleanupJobData> | undefined;

// Lazy: importing app.ts must not open a BullMQ socket.
export function getTicketAttachmentCleanupQueue(): Queue<TicketAttachmentCleanupJobData> {
    if (!queue) {
        queue = new Queue<TicketAttachmentCleanupJobData>(QUEUES.TICKET_ATTACHMENT_CLEANUP, { connection: bullConnection, prefix: BULL_PREFIX });
    }
    return queue;
}

/**
 * Two Job Schedulers on one queue (flow.md → Cleanup job): the retry run every 15 minutes, and the start of a sweep cycle
 * daily at 02:00. Both use `Asia/Jakarta`. The fixed ids make the call safe to repeat.
 */
export async function bootstrapTicketAttachmentCleanup(): Promise<void> {
    const q = getTicketAttachmentCleanupQueue();
    await q.upsertJobScheduler(
        RETRY_SCHEDULER_ID,
        { pattern: "*/15 * * * *", tz: "Asia/Jakarta" },
        {
            name: "retry",
            data: {},
            opts: {
                attempts: 3,
                backoff: { type: "exponential", delay: 60_000 },
                removeOnComplete: { age: 24 * 3600, count: 100 },
                removeOnFail: { age: 7 * 24 * 3600, count: 100 },
            },
        },
    );
    await q.upsertJobScheduler(
        SWEEP_SCHEDULER_ID,
        { pattern: "0 2 * * *", tz: "Asia/Jakarta" },
        {
            name: "sweep",
            data: {},
            opts: {
                attempts: 3,
                backoff: { type: "exponential", delay: 60_000 },
                removeOnComplete: true,
                removeOnFail: { age: 3600 },
            },
        },
    );
}

/** The job id of the sweep job that resumes from `cursor`: a hash of the cursor, so a double enqueue makes one job (J03). */
export const sweepJobId = (cursor: string): string => `sweep-${createHash("sha256").update(cursor).digest("hex").slice(0, 32)}`;

type Sleep = (ms: number) => Promise<unknown>;

/**
 * Enqueue the next sweep job from a saved cursor, with up to 5 tries and a growing wait (J05). Returns `false` and logs an
 * error with the cursor when every try fails: the cursor stays in Redis, and the 15-minute retry run resumes the chain.
 * The job is removed when it completes, so the same cursor can be used again in a later cycle.
 */
export async function enqueueSweep(cursor: string, sleep: Sleep = Bun.sleep): Promise<boolean> {
    for (let attempt = 1; attempt <= ENQUEUE_ATTEMPTS; attempt += 1) {
        try {
            await getTicketAttachmentCleanupQueue().add("sweep", {}, {
                jobId: sweepJobId(cursor),
                attempts: 3,
                backoff: { type: "exponential", delay: 60_000 },
                removeOnComplete: true,
                removeOnFail: { age: 3600 },
            });
            return true;
        } catch (error) {
            if (attempt === ENQUEUE_ATTEMPTS) {
                logger.error("Sweep enqueue failed, the retry run will resume it", {
                    cursor_token: cursor, error: error instanceof Error ? error.message : String(error),
                });
                return false;
            }
            // Sequential on purpose: the next try waits for its backoff.
            await sleep(ENQUEUE_BACKOFF_MS * 2 ** (attempt - 1));
        }
    }
    return false;
}
