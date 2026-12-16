import { z } from "zod";
import { numberInput, rejectUnknownKey } from "../lib/list-query.js";

const TAKE_NOT_NUMBER = "Jumlah data harus berupa angka";

// Used by the list query: trimmed, at most 100 characters, blank means absent.
const searchField = z
  .string({ message: "Pencarian harus berupa teks" })
  .trim()
  .max(100, "Pencarian maksimal 100 karakter")
  .transform((value) => (value === "" ? undefined : value))
  .optional();

export const ResponseFinishedGoodsSchema = z.object({
  slug: z.string({ message: "Slug harus berupa teks" }).min(1, "Slug wajib diisi"),
  code: z.string({ message: "Kode harus berupa teks" }),
  name: z.string({ message: "Nama harus berupa teks" }),
  size: z.number({ message: "Ukuran harus berupa angka" }).nullable(),
  unit: z.string({ message: "Satuan harus berupa teks" }).nullable(),
  gender: z.string({ message: "Gender harus berupa teks" }).min(1, "Gender wajib diisi"),
  is_others: z.boolean({ message: "Others harus berupa boolean" }),
  status: z.string({ message: "Status harus berupa teks" }).min(1, "Status wajib diisi"),
  category: z.string({ message: "Kategori harus berupa teks" }).nullable(),
});
export type ResponseFinishedGoodsDTO = z.infer<typeof ResponseFinishedGoodsSchema>;

// List parity with the ERP page read. The values match the ERP enums and also serve the filter UI.
export const FINISHED_GOODS_STATUS_FILTER_VALUES = ["PENDING", "ACTIVE", "FAVOURITE", "DISCONTINUE", "NEW_LAUNCHING"] as const;
export const FINISHED_GOODS_GENDER_FILTER_VALUES = ["WOMEN", "MEN", "UNISEX"] as const;

const INT32_MAX = 2147483647;
const LIST_MAX_TAKE = 500;
const FILTER_OPTIONS_MAX = 500;

// Strict: `cursor` and any other key are rejected. The web route strips old cursor bookmarks first.
export const QueryFinishedGoodsListSchema = z
  .strictObject(
    {
      page: numberInput("Halaman harus berupa angka")
        .pipe(
          z
            .number()
            .int("Halaman harus bilangan bulat")
            .min(1, "Halaman minimal 1")
            .max(INT32_MAX, "Halaman terlalu besar"),
        )
        .default(1),
      take: numberInput(TAKE_NOT_NUMBER)
        .pipe(
          z
            .number()
            .int("Jumlah data harus bilangan bulat")
            .min(1, "Jumlah data minimal 1")
            .max(LIST_MAX_TAKE, `Jumlah data maksimal ${LIST_MAX_TAKE}`),
        )
        .default(25),
      search: searchField,
      category_slug: z
        .string({ message: "Kategori tidak valid" })
        .trim()
        .min(1, "Kategori tidak valid")
        .max(100, "Kategori maksimal 100 karakter")
        .optional(),
      size: numberInput("Ukuran harus berupa angka")
        .pipe(
          z
            .number()
            .int("Ukuran harus bilangan bulat positif")
            .positive("Ukuran harus bilangan bulat positif")
            .max(INT32_MAX, "Ukuran harus bilangan bulat positif"),
        )
        .optional(),
      status: z.enum(FINISHED_GOODS_STATUS_FILTER_VALUES, { message: "Status tidak valid" }).optional(),
      gender: z.enum(FINISHED_GOODS_GENDER_FILTER_VALUES, { message: "Gender tidak valid" }).optional(),
    },
    { error: rejectUnknownKey },
  )
  .superRefine((query, ctx) => {
    if ((query.page - 1) * query.take > INT32_MAX) {
      ctx.addIssue({ code: "custom", path: ["page"], message: "Halaman melebihi batas data" });
    }
  });
export type QueryFinishedGoodsListDTO = z.infer<typeof QueryFinishedGoodsListSchema>;

export const ResponseFinishedGoodsListSchema = z
  .strictObject({
    items: z
      .array(ResponseFinishedGoodsSchema, { message: "Daftar produk harus berupa array" })
      .max(LIST_MAX_TAKE, `Daftar produk maksimal ${LIST_MAX_TAKE} baris`),
    total: z
      .number({ message: "Total harus berupa angka" })
      .int("Total harus bilangan bulat")
      .min(0, "Total minimal 0")
      .max(INT32_MAX, "Total terlalu besar"),
    page: z
      .number({ message: "Halaman harus berupa angka" })
      .int("Halaman harus bilangan bulat")
      .min(1, "Halaman minimal 1")
      .max(INT32_MAX, "Halaman terlalu besar"),
    take: z
      .number({ message: "Jumlah data harus berupa angka" })
      .int("Jumlah data harus bilangan bulat")
      .min(1, "Jumlah data minimal 1")
      .max(LIST_MAX_TAKE, `Jumlah data maksimal ${LIST_MAX_TAKE}`),
    query: QueryFinishedGoodsListSchema,
  })
  .superRefine((data, ctx) => {
    if (data.items.length > data.take) {
      ctx.addIssue({ code: "custom", path: ["items"], message: "Jumlah baris melebihi take" });
    }
    if (data.items.length > data.total) {
      ctx.addIssue({ code: "custom", path: ["items"], message: "Jumlah baris melebihi total" });
    }
  });
export type ResponseFinishedGoodsListDTO = z.infer<typeof ResponseFinishedGoodsListSchema>;

// Bounds follow the ERP finish_good_categories columns (slug and name VarChar(100)) and the size query domain.
export const ResponseFinishedGoodsFilterOptionsSchema = z.strictObject({
  categories: z
    .array(
      z.strictObject({
        slug: z.string({ message: "Slug harus berupa teks" }).min(1, "Slug wajib diisi").max(100, "Slug maksimal 100 karakter"),
        name: z.string({ message: "Nama harus berupa teks" }).min(1, "Nama wajib diisi").max(100, "Nama maksimal 100 karakter"),
      }),
      { message: "Daftar kategori harus berupa array" },
    )
    .max(FILTER_OPTIONS_MAX, `Daftar kategori maksimal ${FILTER_OPTIONS_MAX}`),
  sizes: z
    .array(
      z
        .number({ message: "Ukuran harus berupa angka" })
        .int("Ukuran harus bilangan bulat")
        .positive("Ukuran harus positif")
        .max(INT32_MAX, "Ukuran terlalu besar"),
      { message: "Daftar ukuran harus berupa array" },
    )
    .max(FILTER_OPTIONS_MAX, `Daftar ukuran maksimal ${FILTER_OPTIONS_MAX}`),
});
export type ResponseFinishedGoodsFilterOptionsDTO = z.infer<typeof ResponseFinishedGoodsFilterOptionsSchema>;
