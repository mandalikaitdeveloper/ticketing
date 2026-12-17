import { Worker, type Job } from "bullmq";
import { BULL_PREFIX, bullConnection } from "../config/queue.js";
import { logActivityFor } from "../lib/activity-logger.js";
import { logger } from "../lib/logger.js";
import {
  pruneActivityLogs,
  wipeAllActivityLogs,
} from "../modules/application/activity-log/activity-log.service.js";
import {
  ACTIVITY_LOG_QUEUE,
  getCleanupQueue,
  refreshCleanLock,
  releaseCleanLock,
  type CleanJobData,
} from "./activity-log.queue.js";
import { z } from "zod";

const CleanJobPayloadSchema = z.discriminatedUnion("mode", [
  z.object({ mode: z.literal("olderThan"), days: z.number().int().min(1), actorEmail: z.string().email() }),
  z.object({ mode: z.literal("all"), actorEmail: z.string().email() }),
]);

type ActivityLogJob = Pick<Job<CleanJobData | Record<string, never>>, "id" | "name" | "data">;

export const activityLogProcessor = async (
  job: ActivityLogJob,
): Promise<{ deleted: number } | void> => {
  if (job.name === "wipe") {
    await wipeAllActivityLogs();
    await logActivityFor(
      "system@system.local",
      "CLEAN",
      "Auto-wipe 6-bulanan: semua log aktivitas dihapus",
    );
    return;
  }

  if (job.name !== "clean") throw new Error(`Unknown activity log job: ${job.name}`);
  const data = CleanJobPayloadSchema.parse(job.data);
  if (!job.id) throw new Error("Activity log clean job tidak memiliki ID");

  const lockToken = job.id;
  const renewInterval = setInterval(() => {
    // Fire and forget: the interval cannot await. A failed renewal is logged; the lock then expires by its TTL.
    void refreshCleanLock(lockToken).catch((error: unknown) => {
      logger.error("Activity log clean lock renewal failed", {
        jobId: lockToken,
        error: error instanceof Error ? error.message : String(error),
      });
    });
  }, (600 * 1000) / 2);

  let succeeded = false;
  try {
    const { deleted } = await pruneActivityLogs(
      data.mode === "olderThan" ? { mode: "olderThan", days: data.days } : { mode: "all" },
    );
    const scope = data.mode === "olderThan" ? `lebih tua dari ${data.days} hari` : "semua";
    await logActivityFor(data.actorEmail, "CLEAN", `Bersihkan ${deleted} log aktivitas (${scope})`);
    succeeded = true;
    return { deleted };
  } finally {
    clearInterval(renewInterval);
    // A failed attempt keeps the lock: BullMQ retries the job, and a new request must not run beside the retry.
    // The worker releases the lock when the last attempt fails (worker.ts).
    if (succeeded) await releaseCleanLock(lockToken);
  }
};

export async function bootstrapActivityLogCleanup(): Promise<void> {
  await getCleanupQueue().upsertJobScheduler(
    "activity-log-cleanup-cron",
    { pattern: "0 3 1 1,7 *", tz: "Asia/Jakarta" }, // 03:00 WIB, 1 Jan & 1 Jul
    {
      name: "wipe",
      data: {},
      // The wipe runs twice a year: a failed run must retry, not wait six months.
      opts: { attempts: 3, backoff: { type: "exponential", delay: 60_000 } },
    },
  );
}

export function createActivityLogWorker(): Worker<CleanJobData> {
  return new Worker<CleanJobData>(ACTIVITY_LOG_QUEUE, activityLogProcessor, {
    connection: bullConnection,
    prefix: BULL_PREFIX,
    concurrency: 1,
    lockDuration: 600_000,
  });
}
