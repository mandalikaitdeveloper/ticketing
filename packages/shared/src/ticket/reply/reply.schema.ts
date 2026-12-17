import { z } from "zod";
import { TicketReplyKindEnumSchema, TicketSenderRoleEnumSchema } from "../../enums.js";
import { zDate, zQueryNumber } from "../../lib/boundary.js";
import { queryPage, queryTake, rejectUnknownField, rejectUnknownKey } from "../../lib/list-query.js";
import { noControlCharactersMultiline } from "../../lib/text.js";
import { ParamTicketSchema, ResponseTicketAttachmentSchema, TICKET_ATTACHMENT_MAX_FILES } from "../ticket.schema.js";

// The text parts of the multipart reply. The part `files` is never here: the controller reads the File list apart (N5).
// `version` arrives as a string in multipart, so it passes zQueryNumber.
// The three work actions (request info, resolve, reopen) reuse this shape. The label names the field the user sees in every message
// ("Isi balasan", "Pertanyaan", "Solusi", "Penjelasan"). The limits stay in this one place.
export const ticketTextRequest = (label: string) => z.strictObject(
  {
    body: z.string({ message: `${label} wajib diisi` }).trim()
      .min(1, `${label} wajib diisi`)
      .max(2000, `${label} maksimal 2000 karakter`)
      .check(noControlCharactersMultiline(label)),
    version: zQueryNumber.pipe(z.number().int("Versi harus bilangan bulat").min(1, "Versi minimal 1")),
    idempotency_key: z.guid({ message: "Kunci idempotensi harus berupa UUID" }),
  },
  { error: rejectUnknownField },
);

export const RequestTicketReplySchema = ticketTextRequest("Isi balasan");
export type RequestTicketReplyDTO = z.input<typeof RequestTicketReplySchema>;

const DeleteVersionSchema = z.number({ message: "Versi wajib diisi" }).int("Versi harus bilangan bulat").min(1, "Versi minimal 1");

// A delete takes the version only. A repeated delete is a no-op (A12).
export const RequestTicketReplyDeleteSchema = z.strictObject({ version: DeleteVersionSchema }, { error: rejectUnknownField });
export type RequestTicketReplyDeleteDTO = z.input<typeof RequestTicketReplyDeleteSchema>;

export const RequestTicketAttachmentDeleteSchema = z.strictObject({ version: DeleteVersionSchema }, { error: rejectUnknownField });
export type RequestTicketAttachmentDeleteDTO = z.input<typeof RequestTicketAttachmentDeleteSchema>;

export const QueryTicketReplySchema = z.strictObject(
  {
    page: queryPage.default(1),
    take: queryTake(100).default(20),
  },
  { error: rejectUnknownKey },
);
export type QueryTicketReplyDTO = z.infer<typeof QueryTicketReplySchema>;

export const ParamTicketReplySchema = ParamTicketSchema.extend({ reply_id: z.guid({ message: "Balasan tidak valid" }) });
export type ParamTicketReplyDTO = z.infer<typeof ParamTicketReplySchema>;

export const ParamTicketAttachmentSchema = ParamTicketSchema.extend({ attachment_id: z.guid({ message: "Lampiran tidak valid" }) });
export type ParamTicketAttachmentDTO = z.infer<typeof ParamTicketAttachmentSchema>;

// Never names sender_id, ticket_number, request_hash, or idempotency_key (H04). The sender shows the current name (S1 A6).
const ReplyShape = z.object({
  id: z.string(),
  sender: z.object({ name: z.string() }).strict(),
  sender_role: TicketSenderRoleEnumSchema,
  // BR15: a question, a solution, or an explanation marks a work step.
  kind: TicketReplyKindEnumSchema,
  body: z.string().nullable(),
  created_at: zDate,
  deleted_at: zDate.nullable(),
  removable: z.boolean(),
  attachments: z.array(ResponseTicketAttachmentSchema).max(TICKET_ATTACHMENT_MAX_FILES),
}).strict();

const bodyMatchesDeletedMark = (reply: { body: string | null; deleted_at: Date | null }): boolean =>
  (reply.deleted_at === null) === (reply.body !== null);
const deletedMarkIssue = { message: "Isi balasan dan waktu hapus tidak sesuai", path: ["body"] };

export const ResponseTicketReplySchema = ReplyShape.refine(bodyMatchesDeletedMark, deletedMarkIssue);
export type ResponseTicketReplyDTO = z.infer<typeof ResponseTicketReplySchema>;

export const ResponseTicketReplyCreateSchema = ReplyShape.extend({ replayed: z.boolean() }).strict()
  .refine(bodyMatchesDeletedMark, deletedMarkIssue);
export type ResponseTicketReplyCreateDTO = z.infer<typeof ResponseTicketReplyCreateSchema>;

export const ResponseTicketReplyListSchema = z.object({
  items: z.array(ResponseTicketReplySchema),
  total: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  take: z.number().int().positive(),
  query: QueryTicketReplySchema,
});
export type ResponseTicketReplyListDTO = z.infer<typeof ResponseTicketReplyListSchema>;

// The link is not stored. It holds a bearer token, so the answer names nothing else.
export const ResponseTicketAttachmentLinkSchema = z.object({
  url: z.url({ message: "Alamat tidak valid" }),
  expires_at: zDate,
}).strict();
export type ResponseTicketAttachmentLinkDTO = z.infer<typeof ResponseTicketAttachmentLinkSchema>;
