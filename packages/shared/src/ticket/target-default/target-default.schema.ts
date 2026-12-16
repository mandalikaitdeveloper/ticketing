import { z } from "zod";

const rejectUnknownField = (issue: { code: string }): string | undefined =>
  issue.code === "unrecognized_keys" ? "Field tidak dikenal" : undefined;

// Whole hours from 1 to 720 (A12). The database CHECK ticket_target_defaults_hours_range holds the same range.
export const TARGET_DEFAULT_MIN_HOURS = 1;
export const TARGET_DEFAULT_MAX_HOURS = 720;

const HoursSchema = (label: string) =>
  z.number({ message: `${label} wajib diisi` })
    .int(`${label} harus bilangan bulat`)
    .min(TARGET_DEFAULT_MIN_HOURS, `${label} minimal ${TARGET_DEFAULT_MIN_HOURS} jam`)
    .max(TARGET_DEFAULT_MAX_HOURS, `${label} maksimal ${TARGET_DEFAULT_MAX_HOURS} jam`);

// The PUT replaces all three values, so all three are required. It carries no version: the last write wins (api.md → Default hours).
export const RequestTargetDefaultSchema = z.strictObject(
  {
    high_hours: HoursSchema("Jam prioritas tinggi"),
    medium_hours: HoursSchema("Jam prioritas sedang"),
    low_hours: HoursSchema("Jam prioritas rendah"),
  },
  { error: rejectUnknownField },
);
export type RequestTargetDefaultDTO = z.input<typeof RequestTargetDefaultSchema>;

export const ResponseTargetDefaultSchema = z.object({
  high_hours: z.number().int(),
  medium_hours: z.number().int(),
  low_hours: z.number().int(),
}).strict();
export type ResponseTargetDefaultDTO = z.infer<typeof ResponseTargetDefaultSchema>;
