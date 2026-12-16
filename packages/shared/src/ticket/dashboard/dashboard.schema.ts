import { z } from "zod";
import { zDate } from "../../lib/boundary.js";

// Wire contract of the ticket dashboard cards. Endpoints, gate, and rules: docs/modules/ticket/dashboard/api.md.

const rejectUnknownField = (issue: { code: string }): string | undefined =>
  issue.code === "unrecognized_keys" ? "Field tidak dikenal" : undefined;

// The dashboard endpoints take no parameter, so any key gives 422 (AB2).
export const QueryTicketDashboardSchema = z.strictObject({}, { error: rejectUnknownField });
export type QueryTicketDashboardDTO = z.input<typeof QueryTicketDashboardSchema>;

// Whole number of 0 or more: a count or a number of minutes.
const WholeNumberSchema = z.number().int().min(0);

const PersonSchema = z.object({ id: z.string(), name: z.string() }).strict();

// The five tickets that are late the longest (BR4). `count` is the total of late tickets.
export const ResponseTicketDashboardLateSchema = z.object({
  count: WholeNumberSchema,
  items: z.array(
    z.object({
      number: z.number().int().positive(),
      title: z.string(),
      target_at: zDate,
      late_minutes: WholeNumberSchema,
      assignee: PersonSchema,
    }).strict(),
  ).max(5),
  generated_at: zDate,
}).strict();
export type ResponseTicketDashboardLateDTO = z.infer<typeof ResponseTicketDashboardLateSchema>;

export const ResponseTicketDashboardWorkloadSchema = z.object({
  items: z.array(
    z.object({
      person: PersonSchema,
      is_it_staff: z.boolean(),
      open_count: WholeNumberSchema,
      late_count: WholeNumberSchema,
    }).strict(),
  ),
  generated_at: zDate,
}).strict();
export type ResponseTicketDashboardWorkloadDTO = z.infer<typeof ResponseTicketDashboardWorkloadSchema>;

// `average_minutes` is null when `ticket_count` is 0.
export const ResponseTicketDashboardFirstResponseSchema = z.object({
  average_minutes: WholeNumberSchema.nullable(),
  ticket_count: WholeNumberSchema,
  period_start: zDate,
  generated_at: zDate,
}).strict();
export type ResponseTicketDashboardFirstResponseDTO = z.infer<typeof ResponseTicketDashboardFirstResponseSchema>;
