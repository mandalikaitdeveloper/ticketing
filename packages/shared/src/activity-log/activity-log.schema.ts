import { z } from "zod";
import { zDate } from "../lib/boundary.js";
import { LogActivities, LogActivitiesEnumSchema } from "../enums.js";
import { queryPage, queryTake } from "../lib/list-query.js";

export const QueryActivityLogSchema = z.object({
  search: z.string({ message: "Pencarian harus berupa teks" }).trim().optional(),
  email: z.string({ message: "Email harus berupa teks" }).trim().optional(),
  activity: LogActivitiesEnumSchema.optional(),
  date_from: zDate.optional(),
  date_to: zDate.optional(),
  page: queryPage.default(1).optional(),
  take: queryTake(500).default(20).optional(),
});
export type QueryActivityLogDTO = z.infer<typeof QueryActivityLogSchema>;

export const ResponseActivityLogSchema = z.object({
  id: z.number().int(),
  email: z.string(),
  activity: z.enum(LogActivities),
  description: z.string(),
  created_at: zDate,
});
export type ResponseActivityLogDTO = z.infer<typeof ResponseActivityLogSchema>;

export const RequestActivityLogSchema = z.discriminatedUnion("mode", [
  z.object({ mode: z.literal("olderThan"), days: z.number({ message: "days harus berupa angka" }).int("days harus bilangan bulat").min(1, "days minimal 1") }),
  z.object({ mode: z.literal("all") }),
], { error: "Mode pembersihan tidak valid: gunakan olderThan atau all" });
export type RequestActivityLogDTO = z.input<typeof RequestActivityLogSchema>;

export const ParamActivityLogSchema = z.object({ jobId: z.string({ message: "jobId wajib" }).min(1, "jobId wajib") });
export type ParamActivityLogDTO = z.infer<typeof ParamActivityLogSchema>;

export const ResponseActivityLogListSchema = z.object({
  items: z.array(ResponseActivityLogSchema),
  total: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  take: z.number().int().positive(),
  query: QueryActivityLogSchema,
});
export type ResponseActivityLogListDTO = z.infer<typeof ResponseActivityLogListSchema>;
