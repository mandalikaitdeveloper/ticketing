import { z } from "zod";
import { TicketPriorityEnumSchema, TicketStatusEnumSchema } from "../../enums.js";
import { zDate } from "../../lib/boundary.js";

// Wire contract of the ticket summary: sidebar counters and the dashboard cards.
// Endpoints, gate, and rules: docs/modules/ticket/summary/api.md.

const rejectUnknownField = (issue: { code: string }): string | undefined =>
  issue.code === "unrecognized_keys" ? "Field tidak dikenal" : undefined;

// The counters endpoint takes no parameter, so any key gives 422 (AB2).
// The four card endpoints reuse QueryTicketDashboardSchema of the S12 dashboard contract.
export const QueryTicketCountersSchema = z.strictObject({}, { error: rejectUnknownField });
export type QueryTicketCountersDTO = z.input<typeof QueryTicketCountersSchema>;

// Whole number of 0 or more: a count or a number of minutes.
const WholeNumberSchema = z.number().int().min(0);

// A counter is null when the caller has no right to see it.
export const ResponseTicketCountersSchema = z.object({
  my_tickets: WholeNumberSchema.nullable(),
  worklist: WholeNumberSchema.nullable(),
  assignment_queue: WholeNumberSchema.nullable(),
  generated_at: zDate,
}).strict();
export type ResponseTicketCountersDTO = z.infer<typeof ResponseTicketCountersSchema>;

// One row for each status: exactly 7 items.
export const ResponseTicketStatusCountsSchema = z.object({
  items: z.array(
    z.object({ status: TicketStatusEnumSchema, count: WholeNumberSchema }).strict(),
  ).length(7),
  total: WholeNumberSchema,
  generated_at: zDate,
}).strict();
export type ResponseTicketStatusCountsDTO = z.infer<typeof ResponseTicketStatusCountsSchema>;

// One row for each priority and one row for a ticket with no priority: exactly 4 items.
export const ResponseTicketPriorityCountsSchema = z.object({
  items: z.array(
    z.object({ priority: TicketPriorityEnumSchema.nullable(), count: WholeNumberSchema }).strict(),
  ).length(4),
  total: WholeNumberSchema,
  generated_at: zDate,
}).strict();
export type ResponseTicketPriorityCountsDTO = z.infer<typeof ResponseTicketPriorityCountsSchema>;

export const ResponseTicketCategoryCountsSchema = z.object({
  items: z.array(
    z.object({
      category: z.object({ id: z.string(), name: z.string(), is_active: z.boolean() }).strict(),
      count: WholeNumberSchema,
    }).strict(),
  ),
  total: WholeNumberSchema,
  generated_at: zDate,
}).strict();
export type ResponseTicketCategoryCountsDTO = z.infer<typeof ResponseTicketCategoryCountsSchema>;

// `average_minutes` is null when `ticket_count` is 0.
const ResolutionAverageSchema = {
  average_minutes: WholeNumberSchema.nullable(),
  ticket_count: WholeNumberSchema,
};

export const ResponseTicketResolutionTimeSchema = z.object({
  overall: z.object(ResolutionAverageSchema).strict(),
  by_priority: z.array(
    z.object({ priority: TicketPriorityEnumSchema, ...ResolutionAverageSchema }).strict(),
  ).length(3),
  period_start: zDate,
  generated_at: zDate,
}).strict();
export type ResponseTicketResolutionTimeDTO = z.infer<typeof ResponseTicketResolutionTimeSchema>;
