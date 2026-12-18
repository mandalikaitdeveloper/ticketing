import { z } from "zod";
import { TicketPriorityEnumSchema, TicketStatusEnumSchema, zChoice } from "../../enums.js";
import { zDate } from "../../lib/boundary.js";
import { queryPage, querySearch, queryTake, rejectUnknownField, rejectUnknownKey } from "../../lib/list-query.js";
import { ticketTextRequest } from "../reply/reply.schema.js";
import { ResponseTicketSchema, TICKET_WORKLIST_TABS, TicketActionEnumSchema, ticketReason, TicketTargetMarkEnumSchema } from "../ticket.schema.js";

const VersionSchema = z.number({ message: "Versi wajib diisi" }).int("Versi harus bilangan bulat").min(1, "Versi minimal 1");

// Start and close take the version only. The server sets the status and the times (S10, AB8).
export const RequestTicketStartSchema = z.strictObject({ version: VersionSchema }, { error: rejectUnknownField });
export type RequestTicketStartDTO = z.input<typeof RequestTicketStartSchema>;

export const RequestTicketCloseSchema = z.strictObject({ version: VersionSchema }, { error: rejectUnknownField });
export type RequestTicketCloseDTO = z.input<typeof RequestTicketCloseSchema>;

// Close without response (S10) takes a reason and the version. The reason rule is the S5 reject reason.
export const RequestTicketCloseNoResponseSchema = z.strictObject({ reason: ticketReason("Alasan"), version: VersionSchema }, { error: rejectUnknownField });
export type RequestTicketCloseNoResponseDTO = z.input<typeof RequestTicketCloseNoResponseSchema>;

// The three text actions reuse the S3 reply shape, so the limits live in one place (api.md → Request and answer shapes).
// Each one names the field of its dialog in the messages: Pertanyaan, Solusi, Penjelasan (ui.md).
export const RequestTicketRequestInfoSchema = ticketTextRequest("Pertanyaan");
export type RequestTicketRequestInfoDTO = z.input<typeof RequestTicketRequestInfoSchema>;

export const RequestTicketResolveSchema = ticketTextRequest("Solusi");
export type RequestTicketResolveDTO = z.input<typeof RequestTicketResolveSchema>;

export const RequestTicketReopenSchema = ticketTextRequest("Penjelasan");
export type RequestTicketReopenDTO = z.input<typeof RequestTicketReopenSchema>;

// The statuses each tab may filter by (BR1, BR2). The tab `to_close` takes no status: its rows are `resolved` by definition.
const TAB_STATUSES: Record<(typeof TICKET_WORKLIST_TABS)[number], readonly string[]> = {
  active: ["new", "in_progress", "waiting_requester"],
  to_close: [],
  history: ["closed", "rejected", "cancelled"],
};

export const QueryTicketWorklistSchema = z.strictObject(
  {
    tab: zChoice(TICKET_WORKLIST_TABS, "Tab").default("active"),
    search: querySearch.optional(),
    status: TicketStatusEnumSchema.optional(),
    priority: TicketPriorityEnumSchema.optional(),
    page: queryPage.default(1),
    take: queryTake(100).default(20),
  },
  { error: rejectUnknownKey },
).superRefine((query, ctx) => {
  if (query.status !== undefined && !TAB_STATUSES[query.tab].includes(query.status)) {
    ctx.addIssue({ code: "custom", message: "Status ini tidak berlaku di tab ini", path: ["status"] });
  }
});
export type QueryTicketWorklistDTO = z.infer<typeof QueryTicketWorklistSchema>;

// The part of the viewer on a worklist row: the PIC works the ticket, a helper only follows it (ADR 0025). Not a Prisma enum.
export const TICKET_WORK_ROLE = ["pic", "helper"] as const;
export const TicketWorkRoleEnumSchema = z.enum(TICKET_WORK_ROLE);
export type TicketWorkRoleEnumDTO = z.infer<typeof TicketWorkRoleEnumSchema>;

// One worklist row. An assigned ticket always has a priority and a target. No description, no ids (H04).
export const ResponseTicketWorklistItemSchema = z.object({
  number: z.number().int().positive(),
  title: z.string(),
  status: TicketStatusEnumSchema,
  priority: TicketPriorityEnumSchema,
  target_at: zDate,
  // BR24 and BR21
  target_mark: TicketTargetMarkEnumSchema.nullable(),
  role: TicketWorkRoleEnumSchema,
  requester: z.object({ name: z.string() }).strict(),
  department: z.object({ slug: z.string(), display_name: z.string().nullable() }).strict().nullable(),
  version: z.number().int().positive(),
  allowed_actions: z.array(TicketActionEnumSchema),
  close_allowed_at: zDate.nullable(),
  no_response_close_at: zDate.nullable(),
  no_response_close_open: z.boolean(),
  close_open: z.boolean(),
  created_at: zDate,
  updated_at: zDate,
}).strict();
export type ResponseTicketWorklistItemDTO = z.infer<typeof ResponseTicketWorklistItemSchema>;

export const ResponseTicketWorklistSchema = z.object({
  items: z.array(ResponseTicketWorklistItemSchema),
  total: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  take: z.number().int().positive(),
  query: QueryTicketWorklistSchema,
});
export type ResponseTicketWorklistDTO = z.infer<typeof ResponseTicketWorklistSchema>;

// Request info, resolve, and reopen answer with the replay flag (S3). Start and close answer ResponseTicketSchema.
export const ResponseTicketWorkResultSchema = ResponseTicketSchema.extend({ replayed: z.boolean() }).strict();
export type ResponseTicketWorkResultDTO = z.infer<typeof ResponseTicketWorkResultSchema>;
