import type { RedisOptions } from "ioredis";
import { env } from "./env.js";

// `satisfies`, not a type annotation: BullMQ 6 types the connection with its own RedisOptions, which the ioredis
// RedisOptions type does not fit (`retryStrategy`). The check keeps the ioredis option names that BullMQ passes on.
export const bullConnection = {
  host:     env.REDIS_HOST,
  port:     env.REDIS_PORT,
  password: env.REDIS_PASSWORD || undefined,
  db:       env.REDIS_DB,
  // BullMQ builds its ioredis client from these options; ioredis 6 defaults to RESP3, keep RESP2 (ADR 0009).
  protocol: 2,
} satisfies RedisOptions;

// Key prefix of every Ticketing queue and worker: keys are `ticketing:<queue>:*`, apart from ERP queues under `bull:` (ADR 0009, ADR 0011).
export const BULL_PREFIX = "ticketing";

const prefix = env.NODE_ENV === "test" ? "test-" : "";

export const QUEUES = {
  ACTIVITY_LOG:              `${prefix}activity-log-cleanup`,
  SESSION_CLEANUP:           `${prefix}session-cleanup`,
  TICKET_ATTACHMENT_CLEANUP: `${prefix}ticket-attachment-cleanup`,
  NOTIFICATION_TARGET_MISSED: `${prefix}notification-target-missed`,
  NOTIFICATION_RETENTION:    `${prefix}notification-retention`,
  TICKET_WAITING:            `${prefix}ticket-waiting`,
} as const;
