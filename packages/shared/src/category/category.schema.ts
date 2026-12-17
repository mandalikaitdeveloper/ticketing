import { z } from "zod";

import { noControlCharacters } from "../lib/text.js";

const rejectUnknownField = (issue: { code: string }): string | undefined =>
  issue.code === "unrecognized_keys" ? "Field tidak dikenal" : undefined;

// At most 100 categories (BR8). The order is a whole number from 1 to 999 (BR4). The database CHECK categories_sort_order_range holds the same range.
export const CATEGORY_LIMIT = 100;
export const CATEGORY_SORT_ORDER_MIN = 1;
export const CATEGORY_SORT_ORDER_MAX = 999;
export const CATEGORY_NAME_MAX = 100;

const NameSchema = z
  .string({ message: "Nama Kategori wajib diisi." })
  .trim()
  .min(1, "Nama Kategori wajib diisi.")
  .max(CATEGORY_NAME_MAX, `Nama Kategori paling banyak ${CATEGORY_NAME_MAX} karakter.`)
  .check(noControlCharacters("Nama Kategori"));

const SortOrderSchema = z
  .number({ message: `Isi Urutan antara ${CATEGORY_SORT_ORDER_MIN} dan ${CATEGORY_SORT_ORDER_MAX}.` })
  .int(`Isi Urutan antara ${CATEGORY_SORT_ORDER_MIN} dan ${CATEGORY_SORT_ORDER_MAX}.`)
  .min(CATEGORY_SORT_ORDER_MIN, `Isi Urutan antara ${CATEGORY_SORT_ORDER_MIN} dan ${CATEGORY_SORT_ORDER_MAX}.`)
  .max(CATEGORY_SORT_ORDER_MAX, `Isi Urutan antara ${CATEGORY_SORT_ORDER_MIN} dan ${CATEGORY_SORT_ORDER_MAX}.`);

export const RequestCategoryCreateSchema = z.strictObject(
  { name: NameSchema, sort_order: SortOrderSchema.optional() },
  { error: rejectUnknownField },
);
export type RequestCategoryCreateDTO = z.input<typeof RequestCategoryCreateSchema>;

// The PATCH writes free values only. The active flag has its own action endpoints (api.md).
export const RequestCategoryUpdateSchema = z
  .strictObject(
    { name: NameSchema.optional(), sort_order: SortOrderSchema.optional() },
    { error: rejectUnknownField },
  )
  .refine((value) => value.name !== undefined || value.sort_order !== undefined, {
    message: "Isi paling sedikit satu field",
  });
export type RequestCategoryUpdateDTO = z.input<typeof RequestCategoryUpdateSchema>;

export const ParamCategorySchema = z.object({ id: z.guid({ message: "Kategori tidak valid" }) });
export type ParamCategoryDTO = z.infer<typeof ParamCategorySchema>;

export const ResponseCategoryItemSchema = z.object({
  id: z.string(),
  name: z.string(),
  sort_order: z.number().int(),
  is_active: z.boolean(),
}).strict();
export type ResponseCategoryItemDTO = z.infer<typeof ResponseCategoryItemSchema>;

export const ResponseCategoryListSchema = z.object({
  items: z.array(ResponseCategoryItemSchema).max(CATEGORY_LIMIT),
  limit: z.number().int(),
}).strict();
export type ResponseCategoryListDTO = z.infer<typeof ResponseCategoryListSchema>;
