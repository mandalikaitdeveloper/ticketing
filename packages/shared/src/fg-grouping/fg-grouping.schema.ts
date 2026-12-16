import { z } from "zod";
import { FINISHED_GOODS_STATUS_FILTER_VALUES } from "../finished-goods/finished-goods.schema.js";
import { zQueryNumber } from "../lib/boundary.js";

// ERP values. DRP has no Prisma enum for them, so they live in this file and not in enums.ts.
export const FG_GROUPING_KIND_VALUES = ["GROUP", "UNGROUPED"] as const;
// Member order of BR9; the web app maps each role to its label.
export const FG_GROUPING_ROLE_VALUES = ["MAIN_BOTTLE", "VIAL", "ATOMIZER", "SINGLE"] as const;

const INT32_MAX = 2147483647;
const LIST_MAX_TAKE = 100;
const MEMBERS_MAX = 500;

const TAKE_NOT_NUMBER = "Jumlah data harus berupa angka";

const rejectUnknownKey = (issue: { code: string }): string | undefined =>
  issue.code === "unrecognized_keys" ? "Parameter tidak dikenal" : undefined;

// zQueryNumber reports a non-numeric value as "Invalid input". This wrapper maps its failure
// to a field-specific Indonesian message. zQueryNumber still does all parsing.
const numberInput = (message: string) =>
  z.unknown().transform((value, ctx) => {
    const parsed = zQueryNumber.safeParse(value);
    if (parsed.success) return parsed.data;
    ctx.addIssue({ code: "custom", message });
    return z.NEVER;
  });

// Used by the list query: trimmed, at most 100 characters, blank means absent.
const searchField = z
  .string({ message: "Pencarian harus berupa teks" })
  .trim()
  .max(100, "Pencarian maksimal 100 karakter")
  .transform((value) => (value === "" ? undefined : value))
  .optional();

// Strict: any key other than page, take, and search is rejected (N2). ERP uses the same bounds.
export const QueryFgGroupingSchema = z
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
    },
    { error: rejectUnknownKey },
  )
  .superRefine((query, ctx) => {
    if ((query.page - 1) * query.take > INT32_MAX) {
      ctx.addIssue({ code: "custom", path: ["page"], message: "Halaman melebihi batas data" });
    }
  });
export type QueryFgGroupingDTO = z.infer<typeof QueryFgGroupingSchema>;

// BR5: a member carries no issuance figure, forecast percentage, warning, or eligibility.
export const ResponseFgGroupingMemberSchema = z.strictObject({
  slug: z.string({ message: "Slug harus berupa teks" }).min(1, "Slug wajib diisi"),
  code: z.string({ message: "Kode harus berupa teks" }),
  name: z.string({ message: "Nama harus berupa teks" }),
  role: z.enum(FG_GROUPING_ROLE_VALUES, { message: "Peran tidak valid" }).nullable(),
  // Same values as the ERP FG status; the finished-goods list reuses this tuple.
  status: z.enum(FINISHED_GOODS_STATUS_FILTER_VALUES, { message: "Status tidak valid" }),
});
export type ResponseFgGroupingMemberDTO = z.infer<typeof ResponseFgGroupingMemberSchema>;

// One section of the grouped table. `members` can hold fewer entries than `member_count` (BR14 cap).
export const ResponseFgGroupingItemSchema = z
  .strictObject({
    kind: z.enum(FG_GROUPING_KIND_VALUES, { message: "Jenis grup tidak valid" }),
    id: z.uuid({ message: "ID grup tidak valid" }).nullable(),
    name: z.string({ message: "Nama grup harus berupa teks" }).nullable(),
    member_count: z
      .number({ message: "Jumlah anggota harus berupa angka" })
      .int("Jumlah anggota harus bilangan bulat")
      .min(0, "Jumlah anggota minimal 0")
      .max(INT32_MAX, "Jumlah anggota terlalu besar"),
    members: z
      .array(ResponseFgGroupingMemberSchema, { message: "Daftar anggota harus berupa array" })
      .max(MEMBERS_MAX, `Daftar anggota maksimal ${MEMBERS_MAX}`),
  })
  .superRefine((item, ctx) => {
    if (item.kind === "GROUP") {
      if (item.id === null) ctx.addIssue({ code: "custom", path: ["id"], message: "ID grup wajib diisi" });
      if (item.name === null) ctx.addIssue({ code: "custom", path: ["name"], message: "Nama grup wajib diisi" });
    } else {
      if (item.id !== null) ctx.addIssue({ code: "custom", path: ["id"], message: "Tanpa grup tidak memiliki ID" });
      if (item.name !== null) ctx.addIssue({ code: "custom", path: ["name"], message: "Tanpa grup tidak memiliki nama" });
    }
    if (item.members.length > item.member_count) {
      ctx.addIssue({ code: "custom", path: ["members"], message: "Jumlah anggota melebihi member_count" });
    }
  });
export type ResponseFgGroupingItemDTO = z.infer<typeof ResponseFgGroupingItemSchema>;

export const ResponseFgGroupingListSchema = z
  .strictObject({
    items: z
      .array(ResponseFgGroupingItemSchema, { message: "Daftar grup harus berupa array" })
      .max(LIST_MAX_TAKE, `Daftar grup maksimal ${LIST_MAX_TAKE} baris`),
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
    query: QueryFgGroupingSchema,
  })
  .superRefine((data, ctx) => {
    if (data.items.length > data.take) {
      ctx.addIssue({ code: "custom", path: ["items"], message: "Jumlah baris melebihi take" });
    }
    if (data.items.length > data.total) {
      ctx.addIssue({ code: "custom", path: ["items"], message: "Jumlah baris melebihi total" });
    }
  });
export type ResponseFgGroupingListDTO = z.infer<typeof ResponseFgGroupingListSchema>;
