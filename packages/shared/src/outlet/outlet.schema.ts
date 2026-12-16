import { z } from "zod";
import { zDate } from "../lib/boundary.js";
import { numberInput, rejectUnknownKey } from "../lib/list-query.js";

// ERP values. DRP has no Prisma enum for them, so they live in this file and not in enums.ts.
// The warehouse contract imports OUTLET_TYPE_VALUES from here.
export const OUTLET_TYPE_VALUES = ["RETAIL", "ONLINE", "POPUP"] as const;
// `created_at` is not a sort key (D1).
export const OUTLET_SORT_KEYS = ["code", "name", "type", "updated_at"] as const;
export const OUTLET_SUPPLIERS_MAX = 100;

const INT32_MAX = 2147483647;
const LIST_MAX_TAKE = 500;
const CODE_MAX = 50;
// No whitespace and no control character. The code is not trimmed.
const CODE_PATTERN = /^[^\s\p{Cc}]+$/u;

// Used by the list query: trimmed, at most 100 characters, blank means absent.
const searchField = z
  .string({ message: "Pencarian harus berupa teks" })
  .trim()
  .max(100, "Pencarian maksimal 100 karakter")
  .transform((value) => (value === "" ? undefined : value))
  .optional();

const slugField = z
  .string({ message: "Slug harus berupa teks" })
  .min(1, "Slug wajib diisi")
  .max(255, "Slug maksimal 255 karakter");

const outletTypeField = z.enum(OUTLET_TYPE_VALUES, { message: "Tipe outlet tidak valid" });

// Strict: `trash`, `updated_since`, and any other key are rejected.
export const QueryOutletListSchema = z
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
      take: numberInput("Jumlah data harus berupa angka")
        .pipe(
          z
            .number()
            .int("Jumlah data harus bilangan bulat")
            .min(1, "Jumlah data minimal 1")
            .max(LIST_MAX_TAKE, `Jumlah data maksimal ${LIST_MAX_TAKE}`),
        )
        .default(25),
      search: searchField,
      type: outletTypeField.optional(),
      sortBy: z.enum(OUTLET_SORT_KEYS, { message: "Kolom urutan tidak valid" }).default("updated_at"),
      sortOrder: z.enum(["asc", "desc"], { message: "Arah urutan tidak valid" }).default("desc"),
    },
    { error: rejectUnknownKey },
  )
  .superRefine((query, ctx) => {
    if ((query.page - 1) * query.take > INT32_MAX) {
      ctx.addIssue({ code: "custom", path: ["page"], message: "Halaman melebihi batas data" });
    }
  });
export type QueryOutletListDTO = z.infer<typeof QueryOutletListSchema>;

// The ERP outlet code limit. `.` and `..` would change the ERP path (AB4).
export const ParamOutletSchema = z.strictObject({
  code: z
    .string({ message: "Kode outlet harus berupa teks" })
    .min(1, "Kode outlet wajib diisi")
    .max(CODE_MAX, `Kode outlet maksimal ${CODE_MAX} karakter`)
    .regex(CODE_PATTERN, "Kode outlet tidak boleh berisi spasi atau karakter kontrol")
    .refine((code) => code !== "." && code !== "..", "Kode outlet tidak valid"),
});
export type ParamOutletDTO = z.infer<typeof ParamOutletSchema>;

// A supplying warehouse of an outlet. ERP lists live warehouses only, ordered by priority.
export const ResponseOutletSupplierSchema = z.strictObject({
  slug: slugField,
  name: z.string({ message: "Nama harus berupa teks" }),
  priority: z.number({ message: "Prioritas harus berupa angka" }).int("Prioritas harus bilangan bulat"),
});
export type ResponseOutletSupplierDTO = z.infer<typeof ResponseOutletSupplierSchema>;

const suppliersField = z
  .array(ResponseOutletSupplierSchema, { message: "Daftar pemasok harus berupa array" })
  .max(OUTLET_SUPPLIERS_MAX, `Daftar pemasok maksimal ${OUTLET_SUPPLIERS_MAX}`);

// BR12: no schema carries id, updated_by, or deleted_at. A strict parse rejects them.
export const ResponseOutletSchema = z.strictObject({
  slug: slugField,
  code: z.string({ message: "Kode harus berupa teks" }),
  name: z.string({ message: "Nama harus berupa teks" }),
  type: outletTypeField,
  phone: z.string({ message: "Telepon harus berupa teks" }).nullable(),
  updated_at: zDate,
  suppliers: suppliersField,
});
export type ResponseOutletDTO = z.infer<typeof ResponseOutletSchema>;

export const ResponseOutletListSchema = z
  .strictObject({
    items: z
      .array(ResponseOutletSchema, { message: "Daftar outlet harus berupa array" })
      .max(LIST_MAX_TAKE, `Daftar outlet maksimal ${LIST_MAX_TAKE} baris`),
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
    query: QueryOutletListSchema,
  })
  .superRefine((data, ctx) => {
    if (data.items.length > data.take) {
      ctx.addIssue({ code: "custom", path: ["items"], message: "Jumlah baris melebihi take" });
    }
    if (data.items.length > data.total) {
      ctx.addIssue({ code: "custom", path: ["items"], message: "Jumlah baris melebihi total" });
    }
  });
export type ResponseOutletListDTO = z.infer<typeof ResponseOutletListSchema>;

export const ResponseOutletDetailSchema = z.strictObject({
  slug: slugField,
  code: z.string({ message: "Kode harus berupa teks" }),
  name: z.string({ message: "Nama harus berupa teks" }),
  type: outletTypeField,
  phone: z.string({ message: "Telepon harus berupa teks" }).nullable(),
  address: z.string({ message: "Alamat harus berupa teks" }).nullable(),
  latitude: z.number({ message: "Latitude harus berupa angka" }).nullable(),
  longitude: z.number({ message: "Longitude harus berupa angka" }).nullable(),
  created_at: zDate,
  updated_at: zDate,
  suppliers: suppliersField,
});
export type ResponseOutletDetailDTO = z.infer<typeof ResponseOutletDetailSchema>;
