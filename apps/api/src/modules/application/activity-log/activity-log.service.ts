import { randomUUID } from "node:crypto";
import prisma from "../../../config/prisma.js";
import { ConflictError, NotFoundError } from "../../../lib/errors.js";
import { GetPagination } from "../../../lib/utils/pagination.js";
import { acquireCleanLock, getCleanupQueue, releaseCleanLock } from "../../../queues/activity-log.queue.js";
import type { Prisma } from "@prisma/client";
import type { PaginatedResponse } from "../../../types/index.js";
import type {
  QueryActivityLogDTO,
  RequestActivityLogDTO,
  ResponseActivityLogDTO,
} from "./activity-log.schema.js";

/**
 * Queues one clean job under the cleanup lock.
 * @throws ConflictError (409) when another clean run holds the lock.
 * The lock is released only when the queue refuses the job; a queued job releases it in the worker.
 */
export async function enqueueClean(body: RequestActivityLogDTO, actorEmail: string): Promise<{ jobId: string }> {
  const jobId = randomUUID();
  const locked = await acquireCleanLock(jobId);
  if (!locked) throw new ConflictError("Pembersihan log sedang berjalan");

  try {
    await getCleanupQueue().add(
      "clean",
      { ...body, actorEmail },
      { jobId, attempts: 3, backoff: { type: "exponential", delay: 60_000 } },
    );
  } catch (error) {
    await releaseCleanLock(jobId);
    throw error;
  }
  return { jobId };
}

function isCleanResult(value: unknown): value is { deleted: number } {
  return typeof value === "object" && value !== null && typeof (value as { deleted?: unknown }).deleted === "number";
}

/**
 * Reads the state of a clean job.
 * @throws NotFoundError (404) when the queue has no job with this id.
 */
export async function getCleanStatus(jobId: string): Promise<{ jobId: string; status: string; deleted: number | undefined }> {
  const job = await getCleanupQueue().getJob(jobId);
  if (!job) throw new NotFoundError("Job tidak ditemukan");

  const status = await job.getState();
  const deleted = isCleanResult(job.returnvalue) ? job.returnvalue.deleted : undefined;
  return { jobId, status, deleted };
}

const LOG_SELECT = {
  id: true,
  email: true,
  activity: true,
  description: true,
  created_at: true,
} satisfies Prisma.LoggingActivitySelect;

const mapResponse = (row: Prisma.LoggingActivityGetPayload<{ select: typeof LOG_SELECT }>): ResponseActivityLogDTO => ({
  id: row.id,
  email: row.email,
  activity: row.activity,
  description: row.description,
  created_at: row.created_at,
});

export async function listActivityLogs(
  query: QueryActivityLogDTO,
): Promise<PaginatedResponse<ResponseActivityLogDTO, QueryActivityLogDTO>> {
  const { search, email, activity, date_from, date_to } = query;
  const page = Number(query.page ?? 1);
  const { skip, take } = GetPagination(page, Number(query.take ?? 20));

  const where: Prisma.LoggingActivityWhereInput = {
    ...(activity ? { activity } : {}),
    ...(email ? { email: { contains: email, mode: "insensitive" } } : {}),
    ...(search ? { description: { contains: search, mode: "insensitive" } } : {}),
    ...(date_from || date_to
      ? {
          created_at: {
            ...(date_from ? { gte: date_from } : {}),
            ...(date_to ? { lt: date_to } : {}),
          },
        }
      : {}),
  };

  const [rows, total] = await Promise.all([
    prisma.loggingActivity.findMany({
      where,
      select: LOG_SELECT,
      // `id` breaks ties of created_at, so a page never repeats or skips a row.
      orderBy: [{ created_at: "desc" }, { id: "desc" }],
      skip,
      take,
    }),
    prisma.loggingActivity.count({ where }),
  ]);

  return { items: rows.map(mapResponse), total, page, take, query };
}

// Single bulk delete; deleteMany never raises P2025/P2002 → no try/catch (R007 N/A).
export async function pruneActivityLogs(
  input: { mode: "olderThan"; days: number } | { mode: "all" },
): Promise<{ deleted: number }> {
  const where = input.mode === "olderThan"
    ? { created_at: { lt: new Date(Date.now() - input.days * 24 * 60 * 60 * 1000) } }
    : {};
  const { count } = await prisma.loggingActivity.deleteMany({ where });
  return { deleted: count };
}

// Full wipe + id reset. Fixed identifier, zero interpolation → raw-SQL-safe.
export async function wipeAllActivityLogs(): Promise<void> {
  await prisma.$executeRaw`TRUNCATE TABLE "logging_activities" RESTART IDENTITY`;
}
