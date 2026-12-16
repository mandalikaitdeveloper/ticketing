import { z } from "zod";
import { TicketChangeTypeEnumSchema, TicketPriorityEnumSchema, TicketStatusEnumSchema, TicketTypeEnumSchema } from "../enums.js";
import { zDate, zQueryNumber } from "../lib/boundary.js";
import { rejectUnknownKey } from "../lib/list-query.js";

// Actions the detail offers to its viewer. The status table that decides them stays in the backend (ADR 0013).
export const TICKET_ACTIONS = ["edit", "cancel"] as const;
export const TicketActionEnumSchema = z.enum(TICKET_ACTIONS);
export type TicketActionEnumDTO = z.infer<typeof TicketActionEnumSchema>;

const rejectUnknownField = (issue: { code: string }): string | undefined =>
  issue.code === "unrecognized_keys" ? "Field tidak dikenal" : undefined;

const TitleSchema = z.string({ message: "Judul wajib diisi" }).trim()
  .min(1, "Judul wajib diisi")
  .max(120, "Judul maksimal 120 karakter");
const DescriptionSchema = z.string({ message: "Deskripsi wajib diisi" }).trim()
  .min(1, "Deskripsi wajib diisi")
  .max(4000, "Deskripsi maksimal 4000 karakter");
const TypeSchema = TicketTypeEnumSchema;
const CategoryIdSchema = z.guid({ message: "Kategori tidak valid" });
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

// The ticket is named by its number in every path (L048).
export const ParamTicketSchema = z.object({
  number: zQueryNumber.pipe(z.number({ message: "Nomor tiket tidak valid" }).int("Nomor tiket tidak valid").min(1, "Nomor tiket tidak valid")),
});
export type ParamTicketDTO = z.infer<typeof ParamTicketSchema>;

export const QueryTicketSchema = z.strictObject(
  {
    search: z.string().trim().max(100, "Pencarian maksimal 100 karakter").optional(),
    status: TicketStatusEnumSchema.optional(),
    type: TicketTypeEnumSchema.optional(),
    page: zQueryNumber.pipe(z.number().int().min(1)).default(1),
    take: zQueryNumber.pipe(z.number().int().min(1).max(100)).default(20),
  },
  { error: rejectUnknownKey },
);
export type QueryTicketDTO = z.infer<typeof QueryTicketSchema>;

export const QueryTicketChangeSchema = z.strictObject(
  {
    page: zQueryNumber.pipe(z.number().int().min(1)).default(1),
    take: zQueryNumber.pipe(z.number().int().min(1).max(100)).default(20),
  },
  { error: rejectUnknownKey },
);
export type QueryTicketChangeDTO = z.infer<typeof QueryTicketChangeSchema>;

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
  priority: TicketPriorityEnumSchema.nullable(),
  target_at: zDate.nullable(),
  version: z.number().int().positive(),
  allowed_actions: z.array(TicketActionEnumSchema),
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
  updated_at: zDate,
}).strict();
export type ResponseTicketItemDTO = z.infer<typeof ResponseTicketItemSchema>;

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
  actor: z.object({ name: z.string() }).strict(),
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
