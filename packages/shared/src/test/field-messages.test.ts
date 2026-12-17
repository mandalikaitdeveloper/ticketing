import { describe, expect, test } from "bun:test";
import { RequestTicketCreateSchema, RequestTicketChangeTypeSchema } from "../ticket/ticket.schema.js";
import { RequestTicketReplySchema } from "../ticket/reply/reply.schema.js";
import { RequestTicketReopenSchema, RequestTicketRequestInfoSchema, RequestTicketResolveSchema } from "../ticket/work/work.schema.js";

const KEY = "3f2504e0-4f89-41d3-9a0c-0305e82c3301";
const CATEGORY = "7c9e6679-7425-40de-944b-e07fc1f90ae7";

const messagesAt = (result: { success: boolean; error?: { issues: Array<{ message: string; path: PropertyKey[] }> } }, field: string): string[] =>
  result.error?.issues.filter((issue) => issue.path[0] === field).map((issue) => issue.message) ?? [];

describe("ticket create form (N4)", () => {
  const valid = { title: "Printer", type: "incident", category_id: CATEGORY, description: "Rusak", idempotency_key: KEY };

  test("an empty submit names the type and the category as a pick to make", () => {
    const empties = [{ type: undefined, category_id: undefined }, { type: "", category_id: "" }, { type: null, category_id: null }];
    for (const empty of empties) {
      const result = RequestTicketCreateSchema.safeParse({ ...valid, ...empty });
      expect(messagesAt(result, "type")).toEqual(["Jenis permintaan wajib dipilih"]);
      expect(messagesAt(result, "category_id")).toEqual(["Kategori wajib dipilih"]);
    }
  });

  test("a value outside the list or a malformed id stays 'tidak valid'", () => {
    const result = RequestTicketCreateSchema.safeParse({ ...valid, type: "bogus", category_id: "not-a-guid" });
    expect(messagesAt(result, "type")).toEqual(["Jenis permintaan tidak valid"]);
    expect(messagesAt(result, "category_id")).toEqual(["Kategori tidak valid"]);
  });

  test("the change-type body gives the same category messages", () => {
    const missing = RequestTicketChangeTypeSchema.safeParse({ type: "service", version: 1 });
    expect(messagesAt(missing, "category_id")).toEqual(["Kategori wajib dipilih"]);
    const malformed = RequestTicketChangeTypeSchema.safeParse({ type: "service", category_id: "x", version: 1 });
    expect(messagesAt(malformed, "category_id")).toEqual(["Kategori tidak valid"]);
  });
});

describe("text actions name the field the user sees (N9)", () => {
  const withControl = { body: "a\u0000b", version: 1, idempotency_key: KEY };
  const cases = [
    ["Isi balasan", RequestTicketReplySchema],
    ["Pertanyaan", RequestTicketRequestInfoSchema],
    ["Solusi", RequestTicketResolveSchema],
    ["Penjelasan", RequestTicketReopenSchema],
  ] as const;

  for (const [label, schema] of cases) {
    test(`${label}: control character, empty, too long, missing`, () => {
      expect(messagesAt(schema.safeParse(withControl), "body")).toEqual([`${label} tidak boleh memuat karakter kontrol selain baris baru dan tab.`]);
      expect(messagesAt(schema.safeParse({ ...withControl, body: "   " }), "body")).toEqual([`${label} wajib diisi`]);
      expect(messagesAt(schema.safeParse({ ...withControl, body: "x".repeat(2001) }), "body")).toEqual([`${label} maksimal 2000 karakter`]);
      expect(messagesAt(schema.safeParse({ version: 1, idempotency_key: KEY }), "body")).toEqual([`${label} wajib diisi`]);
    });
  }

  test("the four schemas keep the same limits and keys", () => {
    for (const [, schema] of cases) {
      expect(schema.safeParse({ body: "ok", version: "2", idempotency_key: KEY }).success).toBe(true);
      expect(schema.safeParse({ body: "ok", version: 1, idempotency_key: KEY, extra: 1 }).success).toBe(false);
    }
  });
});
