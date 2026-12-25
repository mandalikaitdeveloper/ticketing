import prisma from '../config/prisma.js';
import { redisClient } from '../config/redis.js';
import { assertCurrentTestEnvironment } from './test-environment.js';

// Fixed subjects for route tests. Ticketing keeps no account table: a token carries the identity.
export const TEST_SUPERADMIN_ID = "aaaaaaaa-0000-0000-0000-000000000001";
export const TEST_STAFF_ID      = "aaaaaaaa-0000-0000-0000-000000000002";

export async function resetDatabase(): Promise<void> {
  await assertCurrentTestEnvironment();
  // Refresh tokens cascade with their session.
  await prisma.loggingActivity.deleteMany();
  await prisma.refreshToken.deleteMany();
  await prisma.ssoSession.deleteMany();
  // A ticket restricts its person, and its history, replies, files, helpers, and notifications restrict the ticket. One TRUNCATE clears all of them and restarts the number (AC14).
  // Child tables come first (L144). notifications restrict both tickets and persons, so they are first. ticket_helpers restricts tickets and persons. ticket_board_cards restricts columns and persons, columns restrict boards, boards restrict tickets and persons (children first). storage_cleanup and holidays have no FK.
  await prisma.$executeRaw`TRUNCATE notifications, ticket_board_cards, ticket_board_columns, ticket_boards, ticket_helpers, ticket_attachment_links, ticket_attachments, ticket_replies, storage_cleanup, ticket_changes, tickets, holidays RESTART IDENTITY`;
  // A test changes the default hours (AC28, AC29), and the migration seeds them once. Put the three rows back to 8, 24, and 48 (N3).
  await prisma.$executeRaw`
    INSERT INTO ticket_target_defaults (priority, resolution_hours, updated_at)
    VALUES ('high'::"TicketPriority", 8, now()), ('medium'::"TicketPriority", 24, now()), ('low'::"TicketPriority", 48, now())
    ON CONFLICT (priority) DO UPDATE SET resolution_hours = EXCLUDED.resolution_hours, updated_at = EXCLUDED.updated_at`;
  // A test adds, renames, or deactivates categories (S8). Delete every category that is not a seed name, then put the five seed rows back (BR17).
  // A renamed seed row is deleted and its seed name returns as a new row. No table references categories after the ticket truncate.
  await prisma.$executeRaw`
    DELETE FROM categories
    WHERE lower(name) NOT IN ('akun dan akses', 'aplikasi', 'jaringan', 'perangkat kerja', 'lainnya')`;
  await prisma.$executeRaw`
    INSERT INTO categories (id, name, sort_order, is_active, created_at, updated_at)
    VALUES
      (gen_random_uuid()::text, 'Akun dan akses', 1, true, now(), now()),
      (gen_random_uuid()::text, 'Aplikasi', 2, true, now(), now()),
      (gen_random_uuid()::text, 'Jaringan', 3, true, now(), now()),
      (gen_random_uuid()::text, 'Perangkat kerja', 4, true, now(), now()),
      (gen_random_uuid()::text, 'Lainnya', 5, true, now(), now())
    ON CONFLICT ((lower(name))) DO UPDATE SET
      name = EXCLUDED.name, sort_order = EXCLUDED.sort_order, is_active = true, updated_at = now()`;
  // persons restrict their department, so persons go first.
  await prisma.person.deleteMany();
  await prisma.department.deleteMany();
}

export async function flushRedis(): Promise<void> {
  await assertCurrentTestEnvironment();
  await redisClient.flushdb();
}
