import { randomUUID } from "node:crypto";
import { Worker } from "bullmq";
import { z } from "zod";
import { BULL_PREFIX, bullConnection, QUEUES } from "../../../../../config/queue.js";
import { logger } from "../../../../../lib/logger.js";
import { acquireTicketWaitingLock, releaseTicketWaitingLock, type TicketWaitingJobData } from "./ticket-waiting.queue.js";
import { runTicketWaiting, type TicketWaitingResult } from "./ticket-waiting.service.js";

// The scheduled job carries no data; reject anything else before work starts (J06).
const TicketWaitingPayloadSchema = z.strictObject({});

// `data` is unknown on purpose: the processor must not trust the payload type (J06).
type TicketWaitingJob = { id?: string | undefined; data: unknown };
export type TicketWaitingJobResult = TicketWaitingResult & { skipped: boolean };

export async function processTicketWaitingJob(job: TicketWaitingJob): Promise<TicketWaitingJobResult> {
    TicketWaitingPayloadSchema.parse(job.data);
    const token = `${job.id ?? "ticket-waiting"}:${randomUUID()}`;
    let result: TicketWaitingJobResult = { adopted: 0, dropped: 0, reminded: 0, skipped: true };
    if (await acquireTicketWaitingLock(token)) {
        try {
            result = { ...(await runTicketWaiting()), skipped: false };
        } finally {
            await releaseTicketWaitingLock(token);
        }
    }
    // The worker log is the record of a run; the system acts, so the activity log gets no entry.
    logger.info("ticket waiting run finished", result);
    return result;
}

export function createTicketWaitingWorker(): Worker<TicketWaitingJobData> {
    return new Worker<TicketWaitingJobData>(QUEUES.TICKET_WAITING, processTicketWaitingJob, {
        connection: bullConnection,
        prefix: BULL_PREFIX,
        concurrency: 1,
        lockDuration: 120_000,
    });
}
