import prisma from '../config/prisma.js';
import { redisClient } from '../config/redis.js';
import { assertCurrentTestEnvironment } from './test-environment.js';

// Fixed subjects for route tests. Ticketing keeps no account table: a token carries the identity.
export const TEST_SUPERADMIN_ID = "aaaaaaaa-0000-0000-0000-000000000001";
export const TEST_STAFF_ID      = "aaaaaaaa-0000-0000-0000-000000000002";

export async function resetDatabase(): Promise<void> {
  await assertCurrentTestEnvironment();
  // API keys restrict their client; refresh tokens cascade with their session.
  await prisma.integrationApiKey.deleteMany();
  await prisma.integrationClient.deleteMany();
  await prisma.loggingActivity.deleteMany();
  await prisma.refreshToken.deleteMany();
  await prisma.ssoSession.deleteMany();
  // A ticket restricts its person, and its history, replies, and files restrict the ticket. One TRUNCATE clears all of them and restarts the number (AC14).
  // Child tables come first (L144). storage_cleanup has no FK.
  await prisma.$executeRaw`TRUNCATE ticket_attachment_links, ticket_attachments, ticket_replies, storage_cleanup, ticket_changes, tickets RESTART IDENTITY`;
  // persons restrict their department, so persons go first. categories stay: the migration seeds them (BR17).
  await prisma.person.deleteMany();
  await prisma.department.deleteMany();
}

export async function flushRedis(): Promise<void> {
  await assertCurrentTestEnvironment();
  await redisClient.flushdb();
}
