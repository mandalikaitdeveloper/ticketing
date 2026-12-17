import { z } from "zod";
import { zDate, zQueryNumber } from "../lib/boundary.js";
import { rejectUnknownKey } from "../lib/list-query.js";
import { noControlCharacters } from "../lib/text.js";

const SlugSchema = z.string().trim().min(1, "Slug wajib diisi").max(100, "Slug maksimal 100 karakter").check(noControlCharacters("Slug"));

// The body names the display name only. A role, a key list, a division, or a slug is a 422 (AB1).
export const RequestDepartmentSchema = z.strictObject(
  {
    display_name: z.string({ message: "Nama tampilan wajib diisi" }).trim()
      .min(1, "Nama tampilan wajib diisi")
      .max(200, "Nama tampilan maksimal 200 karakter")
      .check(noControlCharacters("Nama tampilan")),
  },
  { error: (issue) => (issue.code === "unrecognized_keys" ? "Field tidak dikenal" : undefined) },
);
export type RequestDepartmentDTO = z.input<typeof RequestDepartmentSchema>;

export const ParamDepartmentSchema = z.object({ slug: SlugSchema });
export type ParamDepartmentDTO = z.infer<typeof ParamDepartmentSchema>;

export const QueryDepartmentSchema = z.strictObject(
  {
    search: z.string().trim().max(100, "Pencarian maksimal 100 karakter").optional(),
    page: zQueryNumber.pipe(z.number().int().min(1)).default(1),
    take: zQueryNumber.pipe(z.number().int().min(1).max(100)).default(20),
  },
  { error: rejectUnknownKey },
);
export type QueryDepartmentDTO = z.infer<typeof QueryDepartmentSchema>;

export const ResponseDepartmentSchema = z.object({
  id: z.string(),
  slug: z.string(),
  display_name: z.string().nullable(),
  created_at: zDate,
}).strict();
export type ResponseDepartmentDTO = z.infer<typeof ResponseDepartmentSchema>;

export const ResponseDepartmentListSchema = z.object({
  items: z.array(ResponseDepartmentSchema),
  total: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  take: z.number().int().positive(),
  query: QueryDepartmentSchema,
});
export type ResponseDepartmentListDTO = z.infer<typeof ResponseDepartmentListSchema>;
