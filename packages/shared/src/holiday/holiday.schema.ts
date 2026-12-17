import { z } from "zod";
import { zCalendarDate, zQueryNumber } from "../lib/boundary.js";
import { noControlCharacters } from "../lib/text.js";

const rejectUnknownField = (issue: { code: string }): string | undefined =>
  issue.code === "unrecognized_keys" ? "Field tidak dikenal" : undefined;

// One add holds at most 14 dates (BR3). A name holds 1 to 100 characters after trim (BR5). The database CHECK holidays_name_not_blank backs the name.
export const HOLIDAY_RANGE_MAX_DATES = 14;
export const HOLIDAY_NAME_MAX = 100;
export const HOLIDAY_LIST_MAX = 366;

const DAY_MS = 24 * 60 * 60 * 1000;

// Calendar arithmetic on the strings with Date.UTC: no local zone moves a day (ADR 0017). The input passed zCalendarDate already.
const utcDay = (value: string): number => {
  return Date.UTC(Number(value.slice(0, 4)), Number(value.slice(5, 7)) - 1, Number(value.slice(8, 10)));
};

const NameSchema = z
  .string({ message: "Nama Hari Libur wajib diisi." })
  .trim()
  .min(1, "Nama Hari Libur wajib diisi.")
  .max(HOLIDAY_NAME_MAX, `Nama Hari Libur paling banyak ${HOLIDAY_NAME_MAX} karakter.`)
  .check(noControlCharacters("Nama Hari Libur"));

export const RequestHolidayCreateSchema = z
  .strictObject(
    {
      start_date: zCalendarDate,
      end_date: zCalendarDate.optional(),
      name: NameSchema,
    },
    { error: rejectUnknownField },
  )
  .superRefine((value, ctx) => {
    if (value.end_date === undefined) return;
    const span = (utcDay(value.end_date) - utcDay(value.start_date)) / DAY_MS;
    if (span < 0) {
      ctx.addIssue({ code: "custom", path: ["end_date"], message: "Tanggal Selesai tidak boleh sebelum Tanggal Mulai." });
    } else if (span + 1 > HOLIDAY_RANGE_MAX_DATES) {
      ctx.addIssue({ code: "custom", path: ["end_date"], message: `Rentang paling banyak ${HOLIDAY_RANGE_MAX_DATES} hari.` });
    }
  });
export type RequestHolidayCreateDTO = z.input<typeof RequestHolidayCreateSchema>;

// The date is the key and never changes (BR8): the body carries the name only.
export const RequestHolidayRenameSchema = z.strictObject({ name: NameSchema }, { error: rejectUnknownField });
export type RequestHolidayRenameDTO = z.input<typeof RequestHolidayRenameSchema>;

export const ParamHolidaySchema = z.object({ date: zCalendarDate });
export type ParamHolidayDTO = z.infer<typeof ParamHolidaySchema>;

// The service checks that `year` is one of `years` (AC20). Only the server clock decides today (ADR 0017 decision 5).
export const QueryHolidayListSchema = z.object({
  year: zQueryNumber.pipe(z.number().int("Tahun harus bilangan bulat")).optional(),
});
export type QueryHolidayListDTO = z.input<typeof QueryHolidayListSchema>;

export const ResponseHolidayItemSchema = z.object({ date: z.string(), name: z.string() }).strict();
export type ResponseHolidayItemDTO = z.infer<typeof ResponseHolidayItemSchema>;

export const ResponseHolidayListSchema = z.object({
  year: z.number().int(),
  years: z.array(z.number().int()),
  missing_years: z.array(z.number().int()),
  items: z.array(ResponseHolidayItemSchema).max(HOLIDAY_LIST_MAX),
}).strict();
export type ResponseHolidayListDTO = z.infer<typeof ResponseHolidayListSchema>;

export const ResponseHolidayCreateSchema = z.object({
  items: z.array(ResponseHolidayItemSchema).max(HOLIDAY_RANGE_MAX_DATES),
}).strict();
export type ResponseHolidayCreateDTO = z.infer<typeof ResponseHolidayCreateSchema>;

export const ResponseHolidayRenameSchema = ResponseHolidayItemSchema;
export type ResponseHolidayRenameDTO = z.infer<typeof ResponseHolidayRenameSchema>;

export const ResponseHolidayDeleteSchema = z.object({ date: z.string() }).strict();
export type ResponseHolidayDeleteDTO = z.infer<typeof ResponseHolidayDeleteSchema>;
