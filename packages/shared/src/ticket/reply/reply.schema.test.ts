import { describe, expect, test } from "bun:test";
import {
  ParamTicketAttachmentSchema,
  ParamTicketReplySchema,
  QueryTicketReplySchema,
  RequestTicketAttachmentDeleteSchema,
  RequestTicketReplyDeleteSchema,
  RequestTicketReplySchema,
  ResponseTicketAttachmentLinkSchema,
  ResponseTicketReplyCreateSchema,
  ResponseTicketReplyListSchema,
  ResponseTicketReplySchema,
} from "./reply.schema.js";

const KEY = "3f0c1b9e-6d1a-4c55-9a53-2f4f1f0a7b11";
const ID = "0b5e2f6a-1c3d-4e5f-8a7b-9c0d1e2f3a4b";
const at = "2026-12-16T01:00:00.000Z";
const messages = (result: { error?: { issues: Array<{ message: string }> } }) => result.error?.issues.map((i) => i.message) ?? [];
const reply = { body: "Sudah dicek", version: 3, idempotency_key: KEY };

describe("RequestTicketReplySchema", () => {
  test("accepts the three text parts and trims the text", () => {
    expect(RequestTicketReplySchema.parse({ ...reply, body: " isi " })).toEqual({ ...reply, body: "isi" });
  });

  test("counts the text after trim (AC5)", () => {
    expect(RequestTicketReplySchema.safeParse({ ...reply, body: "a".repeat(2000) }).success).toBe(true);
    expect(RequestTicketReplySchema.safeParse({ ...reply, body: `${"a".repeat(2000)}  ` }).success).toBe(true);
  });

  test("refuses 2001 characters, an empty text, and spaces only (AC6)", () => {
    for (const body of ["a".repeat(2001), "", "   ", "\t\n"]) {
      expect(RequestTicketReplySchema.safeParse({ ...reply, body }).success).toBe(false);
    }
  });

  test("refuses an authority key (AC10, AB9)", () => {
    for (const extra of [{ sender_id: "p1" }, { role: "it_admin" }, { created_at: at }, { status: "closed" }, { ticket_number: 1 }]) {
      const result = RequestTicketReplySchema.safeParse({ ...reply, ...extra });
      expect(result.success).toBe(false);
      expect(messages(result)).toContain("Field tidak dikenal");
    }
  });

  test("needs an idempotency key in UUID form (AC17)", () => {
    const { idempotency_key: _key, ...withoutKey } = reply;
    expect(RequestTicketReplySchema.safeParse(withoutKey).success).toBe(false);
    for (const bad of ["abc", "", 5, null]) expect(RequestTicketReplySchema.safeParse({ ...reply, idempotency_key: bad }).success).toBe(false);
  });

  test("needs a version, and reads the text part of a multipart body (AC21)", () => {
    const { version: _version, ...withoutVersion } = reply;
    expect(RequestTicketReplySchema.safeParse(withoutVersion).success).toBe(false);
    expect(RequestTicketReplySchema.parse({ ...reply, version: "3" }).version).toBe(3);
    for (const version of ["0", "1.5", "abc", "", 0, -1, null]) {
      expect(RequestTicketReplySchema.safeParse({ ...reply, version }).success).toBe(false);
    }
  });

  test("never names a files key: the controller reads the files apart (N5)", () => {
    expect(RequestTicketReplySchema.safeParse({ ...reply, files: [] }).success).toBe(false);
  });
});

describe("the delete bodies (AC43)", () => {
  test("hold the version only", () => {
    for (const schema of [RequestTicketReplyDeleteSchema, RequestTicketAttachmentDeleteSchema]) {
      expect(schema.parse({ version: 4 })).toEqual({ version: 4 });
      expect(schema.safeParse({}).success).toBe(false);
      expect(schema.safeParse({ version: 0 }).success).toBe(false);
      expect(schema.safeParse({ version: 1, reason: "x" }).success).toBe(false);
      expect(schema.safeParse({ version: 1, idempotency_key: KEY }).success).toBe(false);
    }
  });
});

describe("QueryTicketReplySchema (AC14)", () => {
  test("defaults to page 1 and take 20", () => {
    expect(QueryTicketReplySchema.parse({})).toEqual({ page: 1, take: 20 });
  });

  test("reads strings, accepts take 1 to 100, and refuses the rest", () => {
    expect(QueryTicketReplySchema.parse({ page: "2", take: "100" })).toEqual({ page: 2, take: 100 });
    expect(QueryTicketReplySchema.safeParse({ take: "1" }).success).toBe(true);
    for (const bad of [{ take: "0" }, { take: "101" }, { page: "0" }, { page: "1.5" }, { sortBy: "id" }]) {
      expect(QueryTicketReplySchema.safeParse(bad).success).toBe(false);
    }
  });
});

describe("the path params", () => {
  test("name the ticket by number and the reply or file by UUID", () => {
    expect(ParamTicketReplySchema.parse({ number: "7", reply_id: ID })).toEqual({ number: 7, reply_id: ID });
    expect(ParamTicketAttachmentSchema.parse({ number: "7", attachment_id: ID })).toEqual({ number: 7, attachment_id: ID });
    expect(ParamTicketReplySchema.safeParse({ number: "7", reply_id: "abc" }).success).toBe(false);
    expect(ParamTicketAttachmentSchema.safeParse({ number: "0", attachment_id: ID }).success).toBe(false);
  });
});

describe("answers", () => {
  const file = { id: ID, kind: "png", original_name: "foto.png", size_bytes: 10, created_at: at, deleted_at: null, removable: true };
  const live = {
    id: ID, sender: { name: "Rina" }, sender_role: "requester", kind: "reply", body: "isi", created_at: at, deleted_at: null, removable: true, attachments: [file],
  };
  const deleted = { ...live, body: null, deleted_at: at, removable: false, attachments: [{ ...file, original_name: null, deleted_at: at, removable: false }] };

  test("a live reply has a body and no deleted_at, a deleted reply the reverse (BR26)", () => {
    expect(ResponseTicketReplySchema.parse(live).created_at).toBeInstanceOf(Date);
    expect(ResponseTicketReplySchema.parse(deleted).deleted_at).toBeInstanceOf(Date);
    expect(ResponseTicketReplySchema.safeParse({ ...live, body: null }).success).toBe(false);
    expect(ResponseTicketReplySchema.safeParse({ ...live, deleted_at: at }).success).toBe(false);
    expect(ResponseTicketReplySchema.safeParse({ ...deleted, body: "isi" }).success).toBe(false);
    expect(ResponseTicketReplySchema.safeParse({ ...deleted, deleted_at: null }).success).toBe(false);
  });

  test("the reply is strict and never names a secret field (H04)", () => {
    for (const extra of [{ object_key: "k" }, { request_hash: "a" }, { idempotency_key: KEY }, { sender_id: "p1" }, { ticket_number: 1 }]) {
      expect(ResponseTicketReplySchema.safeParse({ ...live, ...extra }).success).toBe(false);
    }
    expect(ResponseTicketReplySchema.safeParse({ ...live, sender: { name: "Rina", id: "p1" } }).success).toBe(false);
    expect(ResponseTicketReplySchema.safeParse({ ...live, sender_role: "owner" }).success).toBe(false);
    expect(ResponseTicketReplySchema.safeParse({ ...live, attachments: [file, file, file, file] }).success).toBe(false);
  });

  test("the reply item needs a kind of the four values (BR16)", () => {
    const { kind: _kind, ...withoutKind } = live;
    expect(ResponseTicketReplySchema.safeParse(withoutKind).success).toBe(false);
    expect(ResponseTicketReplyCreateSchema.safeParse({ ...withoutKind, replayed: false }).success).toBe(false);
    for (const kind of ["reply", "question", "solution", "explanation"]) expect(ResponseTicketReplySchema.safeParse({ ...live, kind }).success).toBe(true);
    expect(ResponseTicketReplySchema.safeParse({ ...live, kind: "note" }).success).toBe(false);
  });

  test("the create answer adds replayed", () => {
    expect(ResponseTicketReplyCreateSchema.parse({ ...live, replayed: true }).replayed).toBe(true);
    expect(ResponseTicketReplyCreateSchema.safeParse(live).success).toBe(false);
    expect(ResponseTicketReplyCreateSchema.safeParse({ ...live, body: null, replayed: false }).success).toBe(false);
  });

  test("the list answer holds the paging fields and the echoed query", () => {
    const list = { items: [live, deleted], total: 2, page: 1, take: 20, query: { page: 1, take: 20 } };
    expect(ResponseTicketReplyListSchema.safeParse(list).success).toBe(true);
    expect(ResponseTicketReplyListSchema.safeParse({ ...list, total: -1 }).success).toBe(false);
    expect(ResponseTicketReplyListSchema.safeParse({ ...list, items: [{ ...live, ticket_number: 1 }] }).success).toBe(false);
  });

  test("the link answer holds url and expires_at only", () => {
    const link = { url: "https://storage.example.test/ticket-attachments/k?X-Amz-Signature=a", expires_at: at };
    expect(ResponseTicketAttachmentLinkSchema.parse(link).expires_at).toBeInstanceOf(Date);
    expect(ResponseTicketAttachmentLinkSchema.safeParse({ ...link, id: ID }).success).toBe(false);
    expect(ResponseTicketAttachmentLinkSchema.safeParse({ url: "not a url", expires_at: at }).success).toBe(false);
    expect(ResponseTicketAttachmentLinkSchema.safeParse({ url: link.url }).success).toBe(false);
  });
});
