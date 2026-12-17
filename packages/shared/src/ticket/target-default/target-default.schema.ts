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
// The order high ≤ medium ≤ low holds here, so the web form and the API refuse the same save (BR24, AC72 to AC74).
// A value with a range error already has its own message, so the order check skips it.
export const RequestTargetDefaultSchema = z
  .strictObject(
    {
      high_hours: HoursSchema("Jam prioritas tinggi"),
      medium_hours: HoursSchema("Jam prioritas sedang"),
      low_hours: HoursSchema("Jam prioritas rendah"),
    },
    { error: rejectUnknownField },
  )
  .superRefine((value, ctx) => {
    // Zod 4 runs this check even when a field failed its own check, so each pair first needs two valid values.
    const valid = (hours: unknown): hours is number =>
      typeof hours === "number" && Number.isInteger(hours) && hours >= TARGET_DEFAULT_MIN_HOURS && hours <= TARGET_DEFAULT_MAX_HOURS;
    const { high_hours: high, medium_hours: medium, low_hours: low } = value;
    if (valid(high) && valid(medium) && high > medium) {
      ctx.addIssue({ code: "custom", path: ["high_hours"], message: "Jam prioritas tinggi tidak boleh lebih besar dari prioritas sedang" });
    }
    if (valid(medium) && valid(low) && medium > low) {
      ctx.addIssue({ code: "custom", path: ["medium_hours"], message: "Jam prioritas sedang tidak boleh lebih besar dari prioritas rendah" });
    }
  });
export type RequestTargetDefaultDTO = z.input<typeof RequestTargetDefaultSchema>;

export const ResponseTargetDefaultSchema = z.object({
  high_hours: z.number().int(),
  medium_hours: z.number().int(),
  low_hours: z.number().int(),
}).strict();
export type ResponseTargetDefaultDTO = z.infer<typeof ResponseTargetDefaultSchema>;
