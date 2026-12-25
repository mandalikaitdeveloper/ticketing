import { z } from "zod";
import { zCalendarDate, zDate } from "../../lib/boundary.js";
import { rejectUnknownField } from "../../lib/list-query.js";
import { noControlCharacters, noControlCharactersMultiline } from "../../lib/text.js";
import { ParamTicketSchema } from "../ticket.schema.js";

// Limits of one board (BR8, BR13). The service counts them under the board lock; the position CHECKs bound the values only.
export const BOARD_MAX_COLUMNS = 10;
export const BOARD_MAX_CARDS = 200;

// Error codes of api.md → Error codes. The value equals the key.
export const TICKET_BOARD_ERROR = {
  BOARD_EDIT_FORBIDDEN: "BOARD_EDIT_FORBIDDEN",
  BOARD_NOT_FOUND: "BOARD_NOT_FOUND",
  BOARD_COLUMN_NOT_FOUND: "BOARD_COLUMN_NOT_FOUND",
  BOARD_CARD_NOT_FOUND: "BOARD_CARD_NOT_FOUND",
  BOARD_EXISTS: "BOARD_EXISTS",
  BOARD_READ_ONLY: "BOARD_READ_ONLY",
  BOARD_COLUMN_LIMIT: "BOARD_COLUMN_LIMIT",
  BOARD_COLUMN_NAME_TAKEN: "BOARD_COLUMN_NAME_TAKEN",
  BOARD_COLUMN_NOT_EMPTY: "BOARD_COLUMN_NOT_EMPTY",
  BOARD_DONE_COLUMN: "BOARD_DONE_COLUMN",
  BOARD_CARD_LIMIT: "BOARD_CARD_LIMIT",
  BOARD_CARD_ASSIGNEE_INVALID: "BOARD_CARD_ASSIGNEE_INVALID",
} as const;
export type TicketBoardErrorCode = (typeof TICKET_BOARD_ERROR)[keyof typeof TICKET_BOARD_ERROR];

const BOARD_COLUMN_NAME_MAX = 40;
const BOARD_CARD_TITLE_MAX = 120;
const BOARD_CARD_NOTES_MAX = 2000;

// Postgres varchar(n) counts code points, not UTF-16 units. The check counts them explicitly, so the limit never depends on the zod version.
const maxCodePoints = (max: number, message: string) => z.refine<string>((value) => [...value].length <= max, { message });

const IdSchema =(label: string) => z.guid({ message: `${label} tidak valid` });

const ColumnNameSchema = z
  .string({ message: "Nama kolom wajib diisi" })
  .trim()
  .min(1, "Nama kolom wajib diisi")
  .check(maxCodePoints(BOARD_COLUMN_NAME_MAX, `Nama kolom maksimal ${BOARD_COLUMN_NAME_MAX} karakter`))
  .check(noControlCharacters("Nama kolom"));

const CardTitleSchema = z
  .string({ message: "Judul kartu wajib diisi" })
  .trim()
  .min(1, "Judul kartu wajib diisi")
  .check(maxCodePoints(BOARD_CARD_TITLE_MAX, `Judul kartu maksimal ${BOARD_CARD_TITLE_MAX} karakter`))
  .check(noControlCharacters("Judul kartu"));

const CardNotesSchema = z
  .string({ message: "Catatan tidak valid" })
  .trim()
  .check(maxCodePoints(BOARD_CARD_NOTES_MAX, `Catatan maksimal ${BOARD_CARD_NOTES_MAX} karakter`))
  .check(noControlCharactersMultiline("Catatan"));

const positionSchema = (max: number) =>
  z
    .number({ message: "Posisi wajib diisi" })
    .int("Posisi harus bilangan bulat")
    .min(0, "Posisi minimal 0")
    .max(max, `Posisi maksimal ${max}`);

// Params. The ticket is named by its number (L048).
export const ParamTicketBoardSchema = ParamTicketSchema;
export type ParamTicketBoardDTO = z.infer<typeof ParamTicketBoardSchema>;

export const ParamTicketBoardColumnSchema = ParamTicketSchema.extend({ column_id: IdSchema("Kolom") });
export type ParamTicketBoardColumnDTO = z.infer<typeof ParamTicketBoardColumnSchema>;

export const ParamTicketBoardCardSchema = ParamTicketSchema.extend({ card_id: IdSchema("Kartu") });
export type ParamTicketBoardCardDTO = z.infer<typeof ParamTicketBoardCardSchema>;

// Requests. Every schema is strict: a server field gives 422 (AB11).
export const RequestTicketBoardCreateSchema = z.strictObject({}, { error: rejectUnknownField });
export type RequestTicketBoardCreateDTO = z.input<typeof RequestTicketBoardCreateSchema>;

// Create and rename take the same body. The Create and Rename names stay as aliases for the importers.
export const RequestTicketBoardColumnNameSchema = z.strictObject({ name: ColumnNameSchema }, { error: rejectUnknownField });
export type RequestTicketBoardColumnNameDTO = z.input<typeof RequestTicketBoardColumnNameSchema>;

export const RequestTicketBoardColumnCreateSchema = RequestTicketBoardColumnNameSchema;
export type RequestTicketBoardColumnCreateDTO = RequestTicketBoardColumnNameDTO;

export const RequestTicketBoardColumnRenameSchema = RequestTicketBoardColumnNameSchema;
export type RequestTicketBoardColumnRenameDTO = RequestTicketBoardColumnNameDTO;

export const RequestTicketBoardColumnMoveSchema = z.strictObject(
  { position: positionSchema(BOARD_MAX_COLUMNS - 1) },
  { error: rejectUnknownField },
);
export type RequestTicketBoardColumnMoveDTO = z.input<typeof RequestTicketBoardColumnMoveSchema>;

export const RequestTicketBoardColumnDoneSchema = z.strictObject({}, { error: rejectUnknownField });
export type RequestTicketBoardColumnDoneDTO = z.input<typeof RequestTicketBoardColumnDoneSchema>;

export const RequestTicketBoardCardCreateSchema = z.strictObject(
  { column_id: IdSchema("Kolom"), title: CardTitleSchema },
  { error: rejectUnknownField },
);
export type RequestTicketBoardCardCreateDTO = z.input<typeof RequestTicketBoardCardCreateSchema>;

// `target_date` is a calendar date `YYYY-MM-DD` (BR17); a timestamp fails. `null` clears it. `assignee_id: null` clears the assignee.
export const RequestTicketBoardCardUpdateSchema = z
  .strictObject(
    {
      title: CardTitleSchema.optional(),
      notes: CardNotesSchema.optional(),
      target_date: zCalendarDate.nullable().optional(),
      assignee_id: IdSchema("Pelaksana kartu").nullable().optional(),
    },
    { error: rejectUnknownField },
  )
  .superRefine((body, ctx) => {
    if (Object.values(body).every((value) => value === undefined)) {
      ctx.addIssue({ code: "custom", message: "Isi minimal satu field", path: ["title"] });
    }
  });
export type RequestTicketBoardCardUpdateDTO = z.input<typeof RequestTicketBoardCardUpdateSchema>;

export const RequestTicketBoardCardMoveSchema = z.strictObject(
  { column_id: IdSchema("Kolom"), position: positionSchema(BOARD_MAX_CARDS - 1) },
  { error: rejectUnknownField },
);
export type RequestTicketBoardCardMoveDTO = z.input<typeof RequestTicketBoardCardMoveSchema>;

// Answer. `target_date` stays a `YYYY-MM-DD` string, never a Date (api.md). Times are Dates after zDate, like the other ticket answers.
const BoardPersonSchema = z.object({ id: z.string(), name: z.string() }).strict();

export const ResponseTicketBoardCardSchema = z.object({
  id: z.string(),
  title: z.string(),
  notes: z.string(),
  target_date: zCalendarDate.nullable(),
  is_late: z.boolean(),
  position: z.number().int().min(0),
  assignee: z.object({ id: z.string(), name: z.string(), is_member: z.boolean() }).strict().nullable(),
  created_by: BoardPersonSchema,
  updated_by: BoardPersonSchema,
  created_at: zDate,
  updated_at: zDate,
}).strict();
export type ResponseTicketBoardCardDTO = z.infer<typeof ResponseTicketBoardCardSchema>;

export const ResponseTicketBoardColumnSchema = z.object({
  id: z.string(),
  name: z.string(),
  position: z.number().int().min(0),
  is_done: z.boolean(),
  cards: z.array(ResponseTicketBoardCardSchema),
}).strict();
export type ResponseTicketBoardColumnDTO = z.infer<typeof ResponseTicketBoardColumnSchema>;

export const ResponseTicketBoardSchema = z.object({
  can_edit: z.boolean(),
  board: z
    .object({
      created_at: zDate,
      progress: z.object({ done: z.number().int().min(0), total: z.number().int().min(0) }).strict(),
      columns: z.array(ResponseTicketBoardColumnSchema),
    })
    .strict()
    .nullable(),
}).strict();
export type ResponseTicketBoardDTO = z.infer<typeof ResponseTicketBoardSchema>;
