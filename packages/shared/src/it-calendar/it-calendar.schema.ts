import { z } from "zod";
import { TicketPriorityEnumSchema, TicketTypeEnumSchema, zChoice } from "../enums.js";
import { zCalendarDate, zQueryBool } from "../lib/boundary.js";
import { rejectUnknownKey } from "../lib/list-query.js";

const rejectUnknownField = (issue: { code: string }): string | undefined =>
  issue.code === "unrecognized_keys" ? "Field tidak dikenal" : undefined;

// The label of a calendar entry. It has no Prisma enum: the service derives it from the ticket status.
export const CALENDAR_LABEL = ["scheduled", "in_progress", "waiting_requester", "done"] as const;
export const CalendarLabelEnumSchema = zChoice(CALENDAR_LABEL, "Label");
export type CalendarLabelEnumDTO = z.infer<typeof CalendarLabelEnumSchema>;
export type CalendarLabelDTO = CalendarLabelEnumDTO;

// One query covers at most 62 days, both ends counted. One answer holds at most 2000 entries.
export const CALENDAR_WINDOW_MAX_DAYS = 62;
export const CALENDAR_ENTRIES_MAX = 2000;

const DAY_MS = 24 * 60 * 60 * 1000;

// Calendar arithmetic on the strings with Date.UTC: no local zone moves a day. The input passed zCalendarDate already.
const utcDay = (value: string): number =>
  Date.UTC(Number(value.slice(0, 4)), Number(value.slice(5, 7)) - 1, Number(value.slice(8, 10)));

export const QueryCalendarEntriesSchema = z
  .strictObject(
    {
      from: zCalendarDate,
      to: zCalendarDate,
      staff_id: z.guid({ message: "ID staf tidak valid" }).optional(),
      label: CalendarLabelEnumSchema.optional(),
      type: TicketTypeEnumSchema.optional(),
      mine: zQueryBool.optional(),
    },
    { error: rejectUnknownKey },
  )
  .superRefine((value, ctx) => {
    const span = (utcDay(value.to) - utcDay(value.from)) / DAY_MS;
    if (span < 0) {
      ctx.addIssue({ code: "custom", path: ["to"], message: "Tanggal akhir tidak boleh sebelum tanggal awal." });
    } else if (span + 1 > CALENDAR_WINDOW_MAX_DAYS) {
      ctx.addIssue({ code: "custom", path: ["to"], message: `Rentang kalender paling banyak ${CALENDAR_WINDOW_MAX_DAYS} hari.` });
    }
  });
export type QueryCalendarEntriesDTO = z.infer<typeof QueryCalendarEntriesSchema>;

// An entry shows no description, type, requester, target, or status. `detail` is filled for the Requester of the ticket,
// the IT Staff, and the IT Admin, and null for every other viewer (BR9). `can_open` is a separate rule (BR10).
const ResponseCalendarEntryDetailSchema = z.strictObject(
  {
    number: z.number().int().positive(),
    priority: TicketPriorityEnumSchema,
    is_overdue: z.boolean(),
  },
  { error: rejectUnknownField },
);

export const ResponseCalendarEntrySchema = z.strictObject(
  {
    title: z.string(),
    department: z.object({ slug: z.string(), display_name: z.string().nullable() }).strict().nullable(),
    assignee: z.object({ id: z.string(), name: z.string() }).strict(),
    helpers: z.array(z.object({ id: z.string(), name: z.string() }).strict()),
    label: CalendarLabelEnumSchema,
    start_date: zCalendarDate,
    end_date: zCalendarDate,
    can_open: z.boolean(),
    detail: ResponseCalendarEntryDetailSchema.nullable(),
  },
  { error: rejectUnknownField },
);
export type ResponseCalendarEntryDTO = z.infer<typeof ResponseCalendarEntrySchema>;

export const ResponseCalendarHolidaySchema = z.strictObject(
  { date: zCalendarDate, name: z.string() },
  { error: rejectUnknownField },
);
export type ResponseCalendarHolidayDTO = z.infer<typeof ResponseCalendarHolidaySchema>;

export const ResponseCalendarEntriesSchema = z.strictObject(
  {
    entries: z.array(ResponseCalendarEntrySchema),
    holidays: z.array(ResponseCalendarHolidaySchema),
  },
  { error: rejectUnknownField },
);
export type ResponseCalendarEntriesDTO = z.infer<typeof ResponseCalendarEntriesSchema>;

export const ResponseCalendarItStaffSchema = z.strictObject(
  {
    items: z.array(z.strictObject({ id: z.guid(), name: z.string() }, { error: rejectUnknownField })),
  },
  { error: rejectUnknownField },
);
export type ResponseCalendarItStaffDTO = z.infer<typeof ResponseCalendarItStaffSchema>;
