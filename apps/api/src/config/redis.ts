// ioredis is required here — BullMQ Worker/Queue needs an ioredis-compatible connection.
// Bun.redis does not expose the ioredis interface that BullMQ expects.
import { Redis } from 'ioredis';
import { env } from './env.js';

export const redisClient = new Redis({
  host: env.REDIS_HOST,
  port: env.REDIS_PORT,
  password: env.REDIS_PASSWORD || undefined,
  db: env.REDIS_DB,
  lazyConnect: false,
  // ioredis 6 defaults to RESP3; keep RESP2 so replies keep the shape that the code and tests expect.
  protocol: 2,
});

// Alias for BullMQ worker (expects `redis` name)
export { redisClient as redis };

export async function closeRedisConnection(): Promise<void> {
  await redisClient.quit();
}
