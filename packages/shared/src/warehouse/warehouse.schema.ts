import { z } from "zod";
import { zDate } from "../lib/boundary.js";
import { numberInput, rejectUnknownKey } from "../lib/list-query.js";
import { OUTLET_TYPE_VALUES } from "../outlet/outlet.schema.js";

// ERP values. DRP has no Prisma enum for them, so they live in this file and not in enums.ts.
export const WAREHOUSE_TYPE_VALUES = ["FINISH_GOODS", "RAW_MATERIAL"] as const;
export const WAREHOUSE_STOCK_ROLE_VALUES = ["STANDARD", "QC_INCOMING"] as const;
export const WAREHOUSE_SORT_KEYS = ["name", "created_at", "updated_at"] as const;

const INT32_MAX = 2147483647;
const LIST_MAX_TAKE = 500;
const OUTLETS_MAX = 500;
const SLUG_PATTERN = /^[a-z0-9-]{1,255}$/;

const TAKE_NOT_NUMBER = "Jumlah data harus berupa angka";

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

const warehouseTypeField = z.enum(WAREHOUSE_TYPE_VALUES, { message: "Tipe gudang tidak valid" });

const latitudeField = z.number({ message: "Latitude harus berupa angka" }).nullable();
const longitudeField = z.number({ message: "Longitude harus berupa angka" }).nullable();
const addressField = z.string({ message: "Alamat harus berupa teks" }).nullable();

// Strict: `trash`, `stock_role`, and any other key are rejected.
export const QueryWarehouseListSchema = z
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
      type: warehouseTypeField.optional(),
      sortBy: z.enum(WAREHOUSE_SORT_KEYS, { message: "Kolom urutan tidak valid" }).default("updated_at"),
      sortOrder: z.enum(["asc", "desc"], { message: "Arah urutan tidak valid" }).default("desc"),
    },
    { error: rejectUnknownKey },
  )
  .superRefine((query, ctx) => {
    if ((query.page - 1) * query.take > INT32_MAX) {
      ctx.addIssue({ code: "custom", path: ["page"], message: "Halaman melebihi batas data" });
    }
  });
export type QueryWarehouseListDTO = z.infer<typeof QueryWarehouseListSchema>;

export const ParamWarehouseSchema = z.strictObject({
  slug: z.string({ message: "Slug harus berupa teks" }).regex(SLUG_PATTERN, "Slug tidak valid"),
});
export type ParamWarehouseDTO = z.infer<typeof ParamWarehouseSchema>;

// BR11: no schema carries id, updated_by, or deleted_at. A strict parse rejects them.
export const ResponseWarehouseSchema = z.strictObject({
  slug: slugField,
  name: z.string({ message: "Nama harus berupa teks" }),
  type: z.array(warehouseTypeField, { message: "Tipe gudang harus berupa array" }).min(1, "Tipe gudang wajib diisi"),
  address: addressField,
  latitude: latitudeField,
  longitude: longitudeField,
  updated_at: zDate,
});
export type ResponseWarehouseDTO = z.infer<typeof ResponseWarehouseSchema>;

export const ResponseWarehouseListSchema = z
  .strictObject({
    items: z
      .array(ResponseWarehouseSchema, { message: "Daftar gudang harus berupa array" })
      .max(LIST_MAX_TAKE, `Daftar gudang maksimal ${LIST_MAX_TAKE} baris`),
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
    query: QueryWarehouseListSchema,
  })
  .superRefine((data, ctx) => {
    if (data.items.length > data.take) {
      ctx.addIssue({ code: "custom", path: ["items"], message: "Jumlah baris melebihi take" });
    }
    if (data.items.length > data.total) {
      ctx.addIssue({ code: "custom", path: ["items"], message: "Jumlah baris melebihi total" });
    }
  });
export type ResponseWarehouseListDTO = z.infer<typeof ResponseWarehouseListSchema>;

export const ResponseWarehouseOutletSchema = z.strictObject({
  slug: slugField,
  code: z.string({ message: "Kode harus berupa teks" }),
  name: z.string({ message: "Nama harus berupa teks" }),
  type: z.enum(OUTLET_TYPE_VALUES, { message: "Tipe outlet tidak valid" }),
  priority: z.number({ message: "Prioritas harus berupa angka" }).int("Prioritas harus bilangan bulat"),
});
export type ResponseWarehouseOutletDTO = z.infer<typeof ResponseWarehouseOutletSchema>;

export const ResponseWarehouseDetailSchema = z.strictObject({
  slug: slugField,
  name: z.string({ message: "Nama harus berupa teks" }),
  type: z.array(warehouseTypeField, { message: "Tipe gudang harus berupa array" }).min(1, "Tipe gudang wajib diisi"),
  stock_role: z.enum(WAREHOUSE_STOCK_ROLE_VALUES, { message: "Peran stok tidak valid" }),
  address: addressField,
  latitude: latitudeField,
  longitude: longitudeField,
  created_at: zDate,
  updated_at: zDate,
  outlets: z
    .array(ResponseWarehouseOutletSchema, { message: "Daftar outlet harus berupa array" })
    .max(OUTLETS_MAX, `Daftar outlet maksimal ${OUTLETS_MAX}`),
});
export type ResponseWarehouseDetailDTO = z.infer<typeof ResponseWarehouseDetailSchema>;
