import { z } from "zod";
import type { TicketAttachmentKindDTO } from "../enums.js";
import { TicketAttachmentKindEnumSchema, TicketChangeTypeEnumSchema, TicketPriorityEnumSchema, TicketStatusEnumSchema, TicketTypeEnumSchema, zChoice } from "../enums.js";
import { zDate, zDateTime, zQueryNumber } from "../lib/boundary.js";
import { queryPage, querySearch, queryTake, rejectUnknownField, rejectUnknownKey } from "../lib/list-query.js";
import { noControlCharacters, noControlCharactersMultiline } from "../lib/text.js";

// Actions the detail offers to its viewer. The status table that decides them stays in the backend (ADR 0013).
export const TICKET_ACTIONS = ["edit", "cancel", "reply", "remove", "assign", "reassign", "reject", "change_type", "change_priority", "change_target", "change_start", "change_helpers", "start", "request_info", "resolve", "reopen", "close", "close_without_response"] as const;
export const TicketActionEnumSchema = z.enum(TICKET_ACTIONS);
export type TicketActionEnumDTO = z.infer<typeof TicketActionEnumSchema>;

// Limits of one post (BR14, BR15). The web imports them (FT02). The service checks the size after the parse.
export const TICKET_ATTACHMENT_MAX_FILES = 3;
export const TICKET_ATTACHMENT_MAX_BYTES = 5_242_880;
export const TICKET_ATTACHMENT_MIN_BYTES = 1;

// One map for the backend and the web accept list (BR13, BR19). The kind comes from the bytes, never from the declared type.
export const TICKET_ATTACHMENT_KIND_MAP = {
  pdf: { content_type: "application/pdf", disposition: "inline", extension: "pdf" },
  jpg: { content_type: "image/jpeg", disposition: "inline", extension: "jpg" },
  png: { content_type: "image/png", disposition: "inline", extension: "png" },
  txt: { content_type: "text/plain; charset=utf-8", disposition: "attachment", extension: "txt" },
} as const satisfies Record<TicketAttachmentKindDTO, { content_type: string; disposition: "inline" | "attachment"; extension: string }>;

const TitleSchema = z.string({ message: "Judul wajib diisi" }).trim()
  .min(1, "Judul wajib diisi")
  .max(120, "Judul maksimal 120 karakter")
  .check(noControlCharacters("Judul"));
const DescriptionSchema = z.string({ message: "Deskripsi wajib diisi" }).trim()
  .min(1, "Deskripsi wajib diisi")
  .max(4000, "Deskripsi maksimal 4000 karakter")
  .check(noControlCharactersMultiline("Deskripsi"));
const TypeSchema = TicketTypeEnumSchema;
// An empty pick is "wajib dipilih". A malformed value is "tidak valid".
const CategoryIdSchema = z.guid({
  error: (issue) => (issue.input === undefined || issue.input === "" || issue.input === null ? "Kategori wajib dipilih" : "Kategori tidak valid"),
});
const VersionSchema = z.number({ message: "Versi wajib diisi" }).int("Versi harus bilangan bulat").min(1, "Versi minimal 1");

// The body names the four user fields and the key. The server sets the rest (S10, BR5).
export const RequestTicketCreateSchema = z.strictObject(
  {
    title: TitleSchema,
    type: TypeSchema,
    category_id: CategoryIdSchema,
    description: DescriptionSchema,
    idempotency_key: z.guid({ message: "Kunci idempotensi harus berupa UUID" }),
  },
  { error: rejectUnknownField },
);
export type RequestTicketCreateDTO = z.input<typeof RequestTicketCreateSchema>;

export const RequestTicketEditSchema = z.strictObject(
  {
    title: TitleSchema,
    type: TypeSchema,
    category_id: CategoryIdSchema,
    description: DescriptionSchema,
    version: VersionSchema,
  },
  { error: rejectUnknownField },
);
export type RequestTicketEditDTO = z.input<typeof RequestTicketEditSchema>;

// A cancel needs no reason (BR20).
export const RequestTicketCancelSchema = z.strictObject(
  { version: VersionSchema },
  { error: rejectUnknownField },
);
export type RequestTicketCancelDTO = z.input<typeof RequestTicketCancelSchema>;

const AssigneeIdSchema = z.guid({ message: "Staf IT wajib dipilih" });
const PrioritySchema = TicketPriorityEnumSchema;

// The helpers of a ticket (ADR 0025): at most 100 guids, no duplicate after lowercase, lowercase in the output.
// Whether a guid names an IT staff member who is not the PIC is the service rule (422), not a shape rule.
const HELPER_INVALID = "Pendamping tidak valid";
const HelperIdsSchema = z.array(z.guid({ message: HELPER_INVALID }), { message: HELPER_INVALID })
  .max(100, HELPER_INVALID)
  .superRefine((ids, ctx) => {
    if (new Set(ids.map((id) => id.toLowerCase())).size !== ids.length) {
      ctx.addIssue({ code: "custom", message: HELPER_INVALID });
    }
  })
  .transform((ids) => ids.map((id) => id.toLowerCase()));

// Not a Prisma enum (ADR 0024). `now` stores the server time of the request; `scheduled` carries `planned_start_at`.
export const TICKET_START_MODE = ["now", "scheduled"] as const;
export const TicketStartModeEnumSchema = z.enum(TICKET_START_MODE, { error: "Pilih cara mulai" });
export type TicketStartModeEnumDTO = z.infer<typeof TicketStartModeEnumSchema>;

// The start pairing (api.md → Start inputs): `scheduled` needs a time, `now` refuses one, a time alone has no mode.
// `planned_start_at: null` fails in zDateTime. A request that keeps the start sends neither key.
const checkStartPairing = (body: { start_mode?: TicketStartModeEnumDTO | undefined; planned_start_at?: Date | undefined }, ctx: z.RefinementCtx) => {
  if (body.start_mode === undefined) {
    if (body.planned_start_at !== undefined) ctx.addIssue({ code: "custom", message: "Pilih cara mulai", path: ["start_mode"] });
    return;
  }
  if (body.start_mode === "scheduled" && body.planned_start_at === undefined) {
    ctx.addIssue({ code: "custom", message: "Waktu mulai wajib diisi", path: ["planned_start_at"] });
  }
  if (body.start_mode === "now" && body.planned_start_at !== undefined) {
    ctx.addIssue({ code: "custom", message: "Waktu mulai hanya untuk jadwal", path: ["planned_start_at"] });
  }
};

// Assign (T6): the priority, the target, and the start mode go together (BR4, BR25). The target is the IT Admin's own input, never computed by the server (BR8).
export const RequestTicketAssignSchema = z.strictObject(
  {
    assignee_id: AssigneeIdSchema,
    priority: PrioritySchema,
    target_at: z.string({ message: "Target wajib diisi" }).trim().min(1, "Target wajib diisi").pipe(zDateTime),
    start_mode: TicketStartModeEnumSchema,
    planned_start_at: zDateTime.optional(),
    helper_ids: HelperIdsSchema.optional(),
    version: VersionSchema,
  },
  { error: rejectUnknownField },
).superRefine(checkStartPairing);
export type RequestTicketAssignDTO = z.input<typeof RequestTicketAssignSchema>;

// Reassign (T8): the priority, the target, and the start stay as they are unless sent. The ticket already holds them.
export const RequestTicketReassignSchema = z.strictObject(
  {
    assignee_id: AssigneeIdSchema,
    priority: PrioritySchema.optional(),
    target_at: zDateTime.optional(),
    start_mode: TicketStartModeEnumSchema.optional(),
    planned_start_at: zDateTime.optional(),
    helper_ids: HelperIdsSchema.optional(),
    version: VersionSchema,
  },
  { error: rejectUnknownField },
).superRefine(checkStartPairing);
export type RequestTicketReassignDTO = z.input<typeof RequestTicketReassignSchema>;

// The reason rule of a reject (S5) and of a close without response (S10): 1 to 1000 characters after trim.
// The label names the field in the message ("Alasan penolakan", "Alasan").
export const ticketReason = (label: string) => z.string({ message: `${label} wajib diisi` }).trim()
  .min(1, `${label} wajib diisi`)
  .max(1000, `${label} maksimal 1000 karakter`)
  .check(noControlCharactersMultiline(label));

export const RequestTicketRejectSchema = z.strictObject(
  {
    reason: ticketReason("Alasan penolakan"),
    version: VersionSchema,
  },
  { error: rejectUnknownField },
);
export type RequestTicketRejectDTO = z.input<typeof RequestTicketRejectSchema>;

export const RequestTicketChangeTypeSchema = z.strictObject(
  {
    type: TypeSchema,
    category_id: CategoryIdSchema,
    version: VersionSchema,
  },
  { error: rejectUnknownField },
);
export type RequestTicketChangeTypeDTO = z.input<typeof RequestTicketChangeTypeSchema>;

// F-14: one of the priority, the target, the start, and the helpers at least. A request with a target is checked as change_target (ADR 0015 decision 8).
// A request with a start is checked as change_start (ADR 0024). A request with helpers is checked as change_helpers (ADR 0025).
export const RequestTicketChangePrioritySchema = z.strictObject(
  {
    priority: PrioritySchema.optional(),
    target_at: zDateTime.optional(),
    start_mode: TicketStartModeEnumSchema.optional(),
    planned_start_at: zDateTime.optional(),
    helper_ids: HelperIdsSchema.optional(),
    version: VersionSchema,
  },
  { error: rejectUnknownField },
).superRefine((body, ctx) => {
  if (body.priority === undefined && body.target_at === undefined && body.start_mode === undefined && body.planned_start_at === undefined && body.helper_ids === undefined) {
    ctx.addIssue({ code: "custom", message: "Isi prioritas, target, waktu mulai, atau pendamping", path: ["priority"] });
  }
  checkStartPairing(body, ctx);
});
export type RequestTicketChangePriorityDTO = z.input<typeof RequestTicketChangePrioritySchema>;

// The ticket is named by its number in every path (L048).
export const ParamTicketSchema = z.object({
  number: zQueryNumber.pipe(z.number({ message: "Nomor tiket tidak valid" }).int("Nomor tiket tidak valid").min(1, "Nomor tiket tidak valid")),
});
export type ParamTicketDTO = z.infer<typeof ParamTicketSchema>;

export const QueryTicketSchema = z.strictObject(
  {
    search: querySearch.optional(),
    status: TicketStatusEnumSchema.optional(),
    type: TicketTypeEnumSchema.optional(),
    page: queryPage.default(1),
    take: queryTake(100).default(20),
  },
  { error: rejectUnknownKey },
);
export type QueryTicketDTO = z.infer<typeof QueryTicketSchema>;

// The IT Admin queue (api.md → List query). `status` has no default here: the service applies `new` in the view `unassigned`.
const UNASSIGNED_STATUSES: readonly string[] = ["new", "rejected", "cancelled"];
export const TICKET_QUEUE_VIEWS = ["unassigned", "assigned"] as const;

// Not Prisma enums. The mark is computed at the read (BR24). The worklist tabs group the statuses of one assignee (BR1).
export const TICKET_TARGET_MARK = ["overdue", "on_time"] as const;
export const TicketTargetMarkEnumSchema = z.enum(TICKET_TARGET_MARK);
export type TicketTargetMarkEnumDTO = z.infer<typeof TicketTargetMarkEnumSchema>;
export const TICKET_WORKLIST_TABS = ["active", "to_close", "history"] as const;
export const QueryTicketAssignmentSchema = z.strictObject(
  {
    view: zChoice(TICKET_QUEUE_VIEWS, "Tampilan").default("unassigned"),
    search: querySearch.optional(),
    status: TicketStatusEnumSchema.optional(),
    type: TicketTypeEnumSchema.optional(),
    priority: TicketPriorityEnumSchema.optional(),
    assignee_id: z.guid({ message: "Staf IT tidak valid" }).optional(),
    page: queryPage.default(1),
    take: queryTake(100).default(20),
  },
  { error: rejectUnknownKey },
).superRefine((query, ctx) => {
  if (query.view === "assigned") return;
  if (query.priority !== undefined) ctx.addIssue({ code: "custom", message: "Prioritas hanya berlaku di tampilan Sudah Ditugaskan", path: ["priority"] });
  if (query.assignee_id !== undefined) ctx.addIssue({ code: "custom", message: "Staf IT hanya berlaku di tampilan Sudah Ditugaskan", path: ["assignee_id"] });
  if (query.status !== undefined && !UNASSIGNED_STATUSES.includes(query.status)) {
    ctx.addIssue({ code: "custom", message: "Status ini tidak berlaku di tampilan Belum Ditugaskan", path: ["status"] });
  }
});
export type QueryTicketAssignmentDTO = z.infer<typeof QueryTicketAssignmentSchema>;

// The proposal read: one priority for the ticket of the path (api.md → Target proposal).
// `start_at` is the anchor of the finish. Without it the anchor is `now` (ADR 0024).
export const QueryTicketTargetSuggestionSchema = z.strictObject(
  { priority: PrioritySchema, start_at: zDateTime.optional() },
  { error: rejectUnknownKey },
);
// Input: `start_at` is a string, for the web. Infer: `start_at` is a Date, for the API.
export type QueryTicketTargetSuggestionInputDTO = z.input<typeof QueryTicketTargetSuggestionSchema>;
export type QueryTicketTargetSuggestionDTO = z.infer<typeof QueryTicketTargetSuggestionSchema>;

export const QueryTicketChangeSchema = z.strictObject(
  {
    page: queryPage.default(1),
    take: queryTake(100).default(20),
  },
  { error: rejectUnknownKey },
);
export type QueryTicketChangeDTO = z.infer<typeof QueryTicketChangeSchema>;

// A deleted item keeps its mark and loses its name (BR26). Never names object_key, request_hash, or the ticket number (H04).
export const ResponseTicketAttachmentSchema = z.object({
  id: z.string(),
  kind: TicketAttachmentKindEnumSchema,
  original_name: z.string().nullable(),
  size_bytes: z.number().int().positive(),
  created_at: zDate,
  deleted_at: zDate.nullable(),
  removable: z.boolean(),
}).strict().refine((item) => (item.deleted_at === null) === (item.original_name !== null), {
  message: "Nama berkas dan waktu hapus tidak sesuai",
  path: ["original_name"],
});
export type ResponseTicketAttachmentDTO = z.infer<typeof ResponseTicketAttachmentSchema>;

// One helper IT staff member of a ticket (ADR 0025): the id and the name, sorted by name by the service.
const ResponseTicketHelperSchema = z.object({ id: z.string(), name: z.string() }).strict();

// How the viewer relates to the ticket. The detail and the web follow it, not the held keys alone. Not a Prisma enum.
export const TICKET_VIEWER_RELATION = ["requester", "pic", "helper", "none"] as const;
export const TicketViewerRelationEnumSchema = z.enum(TICKET_VIEWER_RELATION);
export type TicketViewerRelationEnumDTO = z.infer<typeof TicketViewerRelationEnumSchema>;

// Never names idempotency_key, request_hash, requester_id, or the category id of the row (H04).
export const ResponseTicketSchema = z.object({
  number: z.number().int().positive(),
  title: z.string(),
  description: z.string(),
  status: TicketStatusEnumSchema,
  type: TicketTypeEnumSchema,
  category: z.object({ id: z.string(), name: z.string(), is_active: z.boolean() }).strict(),
  department: z.object({ slug: z.string(), display_name: z.string().nullable() }).strict().nullable(),
  requester: z.object({ id: z.string(), name: z.string() }).strict(),
  assignee: z.object({ id: z.string(), name: z.string() }).strict().nullable(),
  helpers: z.array(ResponseTicketHelperSchema),
  viewer_relation: TicketViewerRelationEnumSchema,
  // The text of the history row `rejected`. Null unless the status is `rejected`.
  reject_reason: z.string().nullable(),
  priority: TicketPriorityEnumSchema.nullable(),
  target_at: zDate.nullable(),
  planned_start_at: zDate.nullable(),
  // Lateness mark (BR23, BR24) and the work times (BR18, BR19, BR21). The times are null until the step happens.
  target_mark: TicketTargetMarkEnumSchema.nullable(),
  first_responded_at: zDate.nullable(),
  resolved_at: zDate.nullable(),
  close_allowed_at: zDate.nullable(),
  // S10 waiting automation: the next priority drop, the no-response close time, the two open flags, and the close reason.
  priority_drop_at: zDate.nullable(),
  no_response_close_at: zDate.nullable(),
  no_response_close_open: z.boolean(),
  close_open: z.boolean(),
  close_reason: z.string().nullable(),
  // The latest `solution` entry. Null unless the status is `resolved` or `closed` (BR16).
  solution: z.object({ body: z.string(), sender: z.object({ name: z.string() }).strict(), created_at: zDate }).strict().nullable(),
  version: z.number().int().positive(),
  allowed_actions: z.array(TicketActionEnumSchema),
  // True once an IT Admin changed the type or the category (a `reclassified` history row, BR33). The Requester edit then keeps
  // title and description only: a form locks the two fields. The server answers 409 TYPE_CATEGORY_LOCKED to a change.
  type_category_locked: z.boolean(),
  attachments: z.array(ResponseTicketAttachmentSchema).max(TICKET_ATTACHMENT_MAX_FILES),
  created_at: zDate,
  updated_at: zDate,
}).strict();
export type ResponseTicketDTO = z.infer<typeof ResponseTicketSchema>;

export const ResponseTicketCreateSchema = ResponseTicketSchema.extend({ replayed: z.boolean() }).strict();
export type ResponseTicketCreateDTO = z.infer<typeof ResponseTicketCreateSchema>;

export const ResponseTicketItemSchema = z.object({
  number: z.number().int().positive(),
  title: z.string(),
  status: TicketStatusEnumSchema,
  type: TicketTypeEnumSchema,
  priority: TicketPriorityEnumSchema.nullable(),
  target_at: zDate.nullable(),
  // BR24
  target_mark: TicketTargetMarkEnumSchema.nullable(),
  updated_at: zDate,
}).strict();
export type ResponseTicketItemDTO = z.infer<typeof ResponseTicketItemSchema>;

// One queue row. No description, no requester id, no assignee id beyond the reference (H04).
export const ResponseTicketAssignmentItemSchema = z.object({
  number: z.number().int().positive(),
  title: z.string(),
  status: TicketStatusEnumSchema,
  type: TicketTypeEnumSchema,
  priority: TicketPriorityEnumSchema.nullable(),
  target_at: zDate.nullable(),
  planned_start_at: zDate.nullable(),
  // BR24 and BR21
  target_mark: TicketTargetMarkEnumSchema.nullable(),
  close_allowed_at: zDate.nullable(),
  no_response_close_at: zDate.nullable(),
  no_response_close_open: z.boolean(),
  close_open: z.boolean(),
  assignee: z.object({ id: z.string(), name: z.string() }).strict().nullable(),
  helpers: z.array(ResponseTicketHelperSchema),
  requester: z.object({ name: z.string() }).strict(),
  department: z.object({ slug: z.string(), display_name: z.string().nullable() }).strict().nullable(),
  version: z.number().int().positive(),
  allowed_actions: z.array(TicketActionEnumSchema),
  created_at: zDate,
  updated_at: zDate,
}).strict();
export type ResponseTicketAssignmentItemDTO = z.infer<typeof ResponseTicketAssignmentItemSchema>;

export const ResponseTicketAssignmentListSchema = z.object({
  items: z.array(ResponseTicketAssignmentItemSchema),
  total: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  take: z.number().int().positive(),
  query: QueryTicketAssignmentSchema,
});
export type ResponseTicketAssignmentListDTO = z.infer<typeof ResponseTicketAssignmentListSchema>;

export const ResponseTicketAssigneeListSchema = z.object({
  items: z.array(z.object({
    id: z.string(),
    name: z.string(),
    // Only for duplicate names. Never an email address or a directory record.
    staff_hint: z.string().min(1).optional(),
    open_tickets: z.number().int().nonnegative(),
  }).strict()).max(100),
}).strict();
export type ResponseTicketAssigneeListDTO = z.infer<typeof ResponseTicketAssigneeListSchema>;

// `suggested_at` is null for a `project` ticket (AC21). The answer still names the hours.
// `start_at` echoes the anchor that the proposal used.
export const ResponseTicketTargetSuggestionSchema = z.object({
  priority: TicketPriorityEnumSchema,
  hours: z.number().int().positive(),
  start_at: zDate,
  suggested_at: zDate.nullable(),
}).strict();
export type ResponseTicketTargetSuggestionDTO = z.infer<typeof ResponseTicketTargetSuggestionSchema>;

export const ResponseTicketListSchema = z.object({
  items: z.array(ResponseTicketItemSchema),
  total: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  take: z.number().int().positive(),
  query: QueryTicketSchema,
});
export type ResponseTicketListDTO = z.infer<typeof ResponseTicketListSchema>;

// before and after hold only the changed values (flow.md → History rows), so the shape is open.
export const ResponseTicketChangeSchema = z.object({
  type: TicketChangeTypeEnumSchema,
  version: z.number().int().positive(),
  // Null means the system (S10 priority drop).
  actor: z.object({ name: z.string() }).strict().nullable(),
  before: z.record(z.string(), z.unknown()).nullable(),
  after: z.record(z.string(), z.unknown()),
  created_at: zDate,
}).strict();
export type ResponseTicketChangeDTO = z.infer<typeof ResponseTicketChangeSchema>;

export const ResponseTicketChangeListSchema = z.object({
  items: z.array(ResponseTicketChangeSchema),
  total: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  take: z.number().int().positive(),
  query: QueryTicketChangeSchema,
});
export type ResponseTicketChangeListDTO = z.infer<typeof ResponseTicketChangeListSchema>;

// A bounded options read of at most 100 rows, with no paging (api.md → Request and answer shapes).
export const ResponseTicketCategorySchema = z.object({ id: z.string(), name: z.string() }).strict();
export type ResponseTicketCategoryDTO = z.infer<typeof ResponseTicketCategorySchema>;

export const ResponseTicketCategoryListSchema = z.object({
  items: z.array(ResponseTicketCategorySchema).max(100),
}).strict();
export type ResponseTicketCategoryListDTO = z.infer<typeof ResponseTicketCategoryListSchema>;
