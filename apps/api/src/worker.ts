import { Worker } from 'bullmq';
import { logger } from './lib/logger.js';
import { QUEUES } from './config/queue.js';
import { redisClient } from './config/redis.js';
import { bootstrapActivityLogCleanup, createActivityLogWorker } from './queues/activity-log.processor.js';
import { ACTIVITY_LOG_QUEUE, isFinalAttempt, releaseCleanLock } from './queues/activity-log.queue.js';
import { createSessionCleanupWorker } from './modules/auth/cleanup/cleanup.worker.js';
import { bootstrapSessionCleanup } from './modules/auth/cleanup/cleanup.queue.js';
import { bootstrapTicketAttachmentCleanup } from './modules/application/ticket/attachment-cleanup/attachment-cleanup.queue.js';
import { createTicketAttachmentCleanupWorker } from './modules/application/ticket/attachment-cleanup/attachment-cleanup.worker.js';

import { bootstrapTargetMissed } from './modules/application/ticket/notification/jobs/target-missed.queue.js';
import { createTargetMissedWorker } from './modules/application/ticket/notification/jobs/target-missed.worker.js';
import { bootstrapTicketWaiting } from './modules/application/ticket/work/jobs/ticket-waiting.queue.js';
import { createTicketWaitingWorker } from './modules/application/ticket/work/jobs/ticket-waiting.worker.js';
import { bootstrapNotificationRetention } from './modules/application/ticket/notification/jobs/notification-retention.queue.js';
import { createNotificationRetentionWorker } from './modules/application/ticket/notification/jobs/notification-retention.worker.js';

const workers: Worker[] = [];

// `error` fires for worker/connection-level faults (rare). `failed` fires per job
// whose processor threw — this was previously unlistened for every queue except
// activityLog (and there only to release a lock, not to log), so job failures were
// silently swallowed by BullMQ instead of reaching the console/log file.
function attachWorkerLogging(name: string, worker: Worker) {
  worker.on('error', (err) => {
    logger.error(`Worker error on queue '${name}'`, { error: err.message, stack: err.stack });
  });
  worker.on('failed', (job, err) => {
    logger.error(`Job failed on queue '${name}'`, {
      jobId: job?.id,
      jobName: job?.name,
      attemptsMade: job?.attemptsMade,
      error: err.message,
      stack: err.stack,
    });
  });
  workers.push(worker);
  logger.info(`Registered worker for queue: ${name}`);
}

const activityLogWorker = createActivityLogWorker();
// An async listener has no caller to catch its rejection, so a Redis failure is logged here.
const releaseCleanLockSafely = async (job: { name: string; id?: string } | undefined): Promise<void> => {
  if (job?.name !== 'clean' || !job.id) return;
  try {
    await releaseCleanLock(job.id);
  } catch (error) {
    logger.error('Activity log clean lock release failed', {
      jobId: job.id,
      error: error instanceof Error ? error.message : String(error),
    });
  }
};
activityLogWorker.on('completed', releaseCleanLockSafely);
// A failed attempt that BullMQ will retry keeps the lock; only the last failure releases it.
activityLogWorker.on('failed', (job) => (job && !isFinalAttempt(job) ? Promise.resolve() : releaseCleanLockSafely(job)));
attachWorkerLogging(ACTIVITY_LOG_QUEUE, activityLogWorker);

attachWorkerLogging(QUEUES.SESSION_CLEANUP, createSessionCleanupWorker());
bootstrapSessionCleanup().catch((error: unknown) =>
  logger.error('Session cleanup bootstrap failed', {
    error: error instanceof Error ? error.message : String(error),
  }),
);

attachWorkerLogging(QUEUES.TICKET_ATTACHMENT_CLEANUP, createTicketAttachmentCleanupWorker());
bootstrapTicketAttachmentCleanup().catch((error: unknown) =>
  logger.error('Ticket attachment cleanup bootstrap failed', {
    error: error instanceof Error ? error.message : String(error),
  }),
);

attachWorkerLogging(QUEUES.NOTIFICATION_TARGET_MISSED, createTargetMissedWorker());
bootstrapTargetMissed().catch((error: unknown) =>
  logger.error('Target missed notification bootstrap failed', {
    error: error instanceof Error ? error.message : String(error),
  }),
);

attachWorkerLogging(QUEUES.TICKET_WAITING, createTicketWaitingWorker());
bootstrapTicketWaiting().catch((error: unknown) =>
  logger.error('Ticket waiting bootstrap failed', {
    error: error instanceof Error ? error.message : String(error),
  }),
);

attachWorkerLogging(QUEUES.NOTIFICATION_RETENTION, createNotificationRetentionWorker());
bootstrapNotificationRetention().catch((error: unknown) =>
  logger.error('Notification retention bootstrap failed', {
    error: error instanceof Error ? error.message : String(error),
  }),
);

bootstrapActivityLogCleanup().catch((error: unknown) =>
  logger.error('Activity log cleanup bootstrap failed', {
    error: error instanceof Error ? error.message : String(error),
  }),
);

const shutdown = async () => {
  logger.info('Shutting down worker process...');
  // close() without force=true waits for the active job to finish before closing
  await Promise.all(workers.map((w) => w.close()));
  logger.info('Workers shutdown complete.');
  process.exit(0);
};

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

logger.info('BullMQ Worker registry started and listening for jobs.');
