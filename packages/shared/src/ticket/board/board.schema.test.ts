import { describe, expect, test } from "bun:test";
import {
  BOARD_MAX_CARDS,
  BOARD_MAX_COLUMNS,
  ParamTicketBoardCardSchema,
  ParamTicketBoardColumnSchema,
  ParamTicketBoardSchema,
  RequestTicketBoardCardCreateSchema,
  RequestTicketBoardCardMoveSchema,
  RequestTicketBoardCardUpdateSchema,
  RequestTicketBoardColumnDoneSchema,
  RequestTicketBoardColumnMoveSchema,
  RequestTicketBoardColumnNameSchema,
  RequestTicketBoardCreateSchema,
  ResponseTicketBoardSchema,
  TICKET_BOARD_ERROR,
} from "./board.schema.js";

const ID = "3f0c1b9e-6d1a-4c55-9a53-2f4f1f0a7b11";
const OTHER_ID = "0b5e2f6a-1c3d-4e5f-8a7b-9c0d1e2f3a4b";
const at = "2026-12-25T01:00:00.000Z";
const messages = (result: { error?: { issues: Array<{ message: string }> } }) => result.error?.issues.map((i) => i.message) ?? [];

describe("params", () => {
  test("read the ticket number and the uuids", () => {
    expect(ParamTicketBoardSchema.parse({ number: "12" })).toEqual({ number: 12 });
    expect(ParamTicketBoardColumnSchema.parse({ number: "12", column_id: ID })).toEqual({ number: 12, column_id: ID });
    expect(ParamTicketBoardCardSchema.parse({ number: "12", card_id: ID })).toEqual({ number: 12, card_id: ID });
  });

  test("refuse a bad number and a bad uuid", () => {
    expect(ParamTicketBoardSchema.safeParse({ number: "0" }).success).toBe(false);
    expect(ParamTicketBoardSchema.safeParse({ number: "abc" }).success).toBe(false);
    expect(ParamTicketBoardColumnSchema.safeParse({ number: "1", column_id: "x" }).success).toBe(false);
    expect(ParamTicketBoardCardSchema.safeParse({ number: "1", card_id: "x" }).success).toBe(false);
  });
});

describe("empty requests", () => {
  test("accept {} and refuse any key", () => {
    for (const schema of [RequestTicketBoardCreateSchema, RequestTicketBoardColumnDoneSchema]) {
      expect(schema.safeParse({}).success).toBe(true);
      const result = schema.safeParse({ created_by_id: ID });
      expect(result.success).toBe(false);
      expect(messages(result)).toContain("Field tidak dikenal");
    }
  });
});

describe("column name (BR7)", () => {
  test("trims and accepts 1 to 40 characters (create and rename share the schema)", () => {
    for (const schema of [RequestTicketBoardColumnNameSchema]) {
      expect(schema.parse({ name: "  Siap  " })).toEqual({ name: "Siap" });
      expect(schema.safeParse({ name: "a".repeat(40) }).success).toBe(true);
      expect(schema.safeParse({ name: "a".repeat(41) }).success).toBe(false);
      expect(schema.safeParse({ name: "   " }).success).toBe(false);
      expect(schema.safeParse({ name: "" }).success).toBe(false);
      expect(schema.safeParse({}).success).toBe(false);
    }
  });

  test("refuses an unknown key (AB11)", () => {
    expect(RequestTicketBoardColumnNameSchema.safeParse({ name: "A", is_done: true }).success).toBe(false);
    expect(RequestTicketBoardColumnNameSchema.safeParse({ name: "A", position: 1 }).success).toBe(false);
  });
});

describe("column move", () => {
  test("position is an integer from 0 to 9", () => {
    expect(RequestTicketBoardColumnMoveSchema.safeParse({ position: 0 }).success).toBe(true);
    expect(RequestTicketBoardColumnMoveSchema.safeParse({ position: 9 }).success).toBe(true);
    for (const position of [-1, 10, 1.5, "1", null]) {
      expect(RequestTicketBoardColumnMoveSchema.safeParse({ position }).success).toBe(false);
    }
    expect(RequestTicketBoardColumnMoveSchema.safeParse({}).success).toBe(false);
    expect(RequestTicketBoardColumnMoveSchema.safeParse({ position: 1, name: "A" }).success).toBe(false);
  });
});

describe("card create", () => {
  test("takes column_id and a trimmed title of 1 to 120 characters", () => {
    expect(RequestTicketBoardCardCreateSchema.parse({ column_id: ID, title: " Siapkan server " })).toEqual({ column_id: ID, title: "Siapkan server" });
    expect(RequestTicketBoardCardCreateSchema.safeParse({ column_id: ID, title: "a".repeat(120) }).success).toBe(true);
    expect(RequestTicketBoardCardCreateSchema.safeParse({ column_id: ID, title: "a".repeat(121) }).success).toBe(false);
    expect(RequestTicketBoardCardCreateSchema.safeParse({ column_id: ID, title: "  " }).success).toBe(false);
    expect(RequestTicketBoardCardCreateSchema.safeParse({ column_id: "x", title: "A" }).success).toBe(false);
    expect(RequestTicketBoardCardCreateSchema.safeParse({ title: "A" }).success).toBe(false);
  });

  test("refuses a server field (AB11)", () => {
    for (const extra of [{ created_by_id: ID }, { is_done: true }, { ticket_number: 1 }, { id: ID }]) {
      const result = RequestTicketBoardCardCreateSchema.safeParse({ column_id: ID, title: "A", ...extra });
      expect(result.success).toBe(false);
      expect(messages(result)).toContain("Field tidak dikenal");
    }
  });
});

describe("card update (PATCH)", () => {
  test("accepts one field at a time", () => {
    expect(RequestTicketBoardCardUpdateSchema.safeParse({ title: "Baru" }).success).toBe(true);
    expect(RequestTicketBoardCardUpdateSchema.safeParse({ notes: "" }).success).toBe(true);
    expect(RequestTicketBoardCardUpdateSchema.safeParse({ target_date: "2026-12-31" }).success).toBe(true);
    expect(RequestTicketBoardCardUpdateSchema.safeParse({ assignee_id: ID }).success).toBe(true);
  });

  test("accepts null for target_date and assignee_id (clear)", () => {
    expect(RequestTicketBoardCardUpdateSchema.parse({ target_date: null })).toEqual({ target_date: null });
    expect(RequestTicketBoardCardUpdateSchema.parse({ assignee_id: null })).toEqual({ assignee_id: null });
  });

  test("refuses an empty body", () => {
    const result = RequestTicketBoardCardUpdateSchema.safeParse({});
    expect(result.success).toBe(false);
    expect(messages(result)).toContain("Isi minimal satu field");
  });

  test("refuses a timestamp, a bad date, and a bad uuid for target_date and assignee_id", () => {
    for (const target_date of ["2026-12-31T00:00:00.000Z", "2026-02-30", "31-12-2026", "", 5]) {
      expect(RequestTicketBoardCardUpdateSchema.safeParse({ target_date }).success).toBe(false);
    }
    expect(RequestTicketBoardCardUpdateSchema.safeParse({ assignee_id: "x" }).success).toBe(false);
  });

  test("limits title (1..120 after trim) and notes (max 2000)", () => {
    expect(RequestTicketBoardCardUpdateSchema.safeParse({ title: "  " }).success).toBe(false);
    expect(RequestTicketBoardCardUpdateSchema.safeParse({ title: "a".repeat(121) }).success).toBe(false);
    expect(RequestTicketBoardCardUpdateSchema.safeParse({ title: "a".repeat(120) }).success).toBe(true);
    expect(RequestTicketBoardCardUpdateSchema.safeParse({ notes: "a".repeat(2000) }).success).toBe(true);
    expect(RequestTicketBoardCardUpdateSchema.safeParse({ notes: "a".repeat(2001) }).success).toBe(false);
  });

  test("refuses an unknown key (AB11)", () => {
    for (const extra of [{ created_by_id: ID }, { is_done: true }, { column_id: ID }, { position: 1 }]) {
      const result = RequestTicketBoardCardUpdateSchema.safeParse({ title: "A", ...extra });
      expect(result.success).toBe(false);
      expect(messages(result)).toContain("Field tidak dikenal");
    }
  });
});

describe("control characters (S26, L139, L201)", () => {
  const NUL = "\u0000";
  const LF = "\n";
  const BIDI = "\u202e";

  test("the column name and the card title refuse NUL, line feed, and a bidi control", () => {
    for (const bad of [`a${NUL}b`, `a${LF}b`, `a${BIDI}b`]) {
      expect(RequestTicketBoardColumnNameSchema.safeParse({ name: bad }).success).toBe(false);
      expect(RequestTicketBoardCardCreateSchema.safeParse({ column_id: ID, title: bad }).success).toBe(false);
      expect(RequestTicketBoardCardUpdateSchema.safeParse({ title: bad }).success).toBe(false);
    }
  });

  test("the notes refuse NUL and a bidi control, and accept a line feed and a tab", () => {
    expect(RequestTicketBoardCardUpdateSchema.safeParse({ notes: `a${NUL}b` }).success).toBe(false);
    expect(RequestTicketBoardCardUpdateSchema.safeParse({ notes: `a${BIDI}b` }).success).toBe(false);
    expect(RequestTicketBoardCardUpdateSchema.safeParse({ notes: `a${LF}b\tc` }).success).toBe(true);
  });
});

describe("length counts code points, like varchar(n)", () => {
  const emoji = (count: number) => "😀".repeat(count);

  test("a column name of 40 non-BMP characters passes and 41 fails", () => {
    expect(RequestTicketBoardColumnNameSchema.safeParse({ name: emoji(40) }).success).toBe(true);
    expect(RequestTicketBoardColumnNameSchema.safeParse({ name: emoji(41) }).success).toBe(false);
  });

  test("a card title of 120 non-BMP characters passes and 121 fails", () => {
    expect(RequestTicketBoardCardCreateSchema.safeParse({ column_id: ID, title: emoji(120) }).success).toBe(true);
    expect(RequestTicketBoardCardCreateSchema.safeParse({ column_id: ID, title: emoji(121) }).success).toBe(false);
  });

  test("notes of 2000 non-BMP characters pass and 2001 fail", () => {
    expect(RequestTicketBoardCardUpdateSchema.safeParse({ notes: emoji(2000) }).success).toBe(true);
    expect(RequestTicketBoardCardUpdateSchema.safeParse({ notes: emoji(2001) }).success).toBe(false);
  });

  test("the length issue is too_big with the limit as maximum", () => {
    const issueOf = (result: { error?: { issues: Array<{ code: string; maximum?: unknown }> } }) => result.error?.issues[0];
    for (const [result, limit] of [
      [RequestTicketBoardColumnNameSchema.safeParse({ name: emoji(41) }), 40],
      [RequestTicketBoardCardCreateSchema.safeParse({ column_id: ID, title: emoji(121) }), 120],
      [RequestTicketBoardCardUpdateSchema.safeParse({ notes: emoji(2001) }), 2000],
    ] as const) {
      expect(issueOf(result)?.code).toBe("too_big");
      expect(issueOf(result)?.maximum).toBe(limit);
    }
  });

  test("the messages stay the Indonesian ones", () => {
    expect(messages(RequestTicketBoardColumnNameSchema.safeParse({ name: emoji(41) }))).toContain("Nama kolom maksimal 40 karakter");
    expect(messages(RequestTicketBoardCardUpdateSchema.safeParse({ title: emoji(121) }))).toContain("Judul kartu maksimal 120 karakter");
    expect(messages(RequestTicketBoardCardUpdateSchema.safeParse({ notes: emoji(2001) }))).toContain("Catatan maksimal 2000 karakter");
  });
});

describe("card move", () => {
  test("position is an integer from 0 to 199", () => {
    expect(RequestTicketBoardCardMoveSchema.safeParse({ column_id: ID, position: 0 }).success).toBe(true);
    expect(RequestTicketBoardCardMoveSchema.safeParse({ column_id: ID, position: 199 }).success).toBe(true);
    for (const position of [-1, 200, 0.5, "1"]) {
      expect(RequestTicketBoardCardMoveSchema.safeParse({ column_id: ID, position }).success).toBe(false);
    }
    expect(RequestTicketBoardCardMoveSchema.safeParse({ position: 1 }).success).toBe(false);
    expect(RequestTicketBoardCardMoveSchema.safeParse({ column_id: ID, position: 1, title: "A" }).success).toBe(false);
  });
});

describe("ResponseTicketBoardSchema", () => {
  const card = {
    id: ID,
    title: "Siapkan server",
    notes: "",
    target_date: "2026-12-31",
    is_late: false,
    position: 0,
    assignee: { id: OTHER_ID, name: "Sari", is_member: true },
    created_by: { id: OTHER_ID, name: "Sari" },
    updated_by: { id: OTHER_ID, name: "Sari" },
    created_at: at,
    updated_at: at,
  };
  const board = {
    created_at: at,
    progress: { done: 1, total: 1 },
    columns: [{ id: ID, name: "Siap", position: 0, is_done: true, cards: [card] }],
  };

  test("accepts no board and a full board", () => {
    expect(ResponseTicketBoardSchema.safeParse({ can_edit: false, board: null }).success).toBe(true);
    expect(ResponseTicketBoardSchema.safeParse({ can_edit: true, board }).success).toBe(true);
  });

  test("keeps target_date as a YYYY-MM-DD string and accepts null, never a timestamp", () => {
    const withDate = (target_date: unknown) => ({ can_edit: true, board: { ...board, columns: [{ ...board.columns[0], cards: [{ ...card, target_date }] }] } });
    expect(ResponseTicketBoardSchema.parse(withDate("2026-12-31")).board?.columns[0]?.cards[0]?.target_date).toBe("2026-12-31");
    expect(ResponseTicketBoardSchema.safeParse(withDate(null)).success).toBe(true);
    expect(ResponseTicketBoardSchema.safeParse(withDate("2026-12-31T00:00:00.000Z")).success).toBe(false);
  });

  test("accepts a card without an assignee", () => {
    const body = { can_edit: false, board: { ...board, columns: [{ ...board.columns[0], cards: [{ ...card, assignee: null }] }] } };
    expect(ResponseTicketBoardSchema.safeParse(body).success).toBe(true);
  });
});

describe("constants", () => {
  test("limits and error codes", () => {
    expect(BOARD_MAX_COLUMNS).toBe(10);
    expect(BOARD_MAX_CARDS).toBe(200);
    expect(Object.keys(TICKET_BOARD_ERROR).sort()).toEqual(
      [
        "BOARD_EDIT_FORBIDDEN",
        "BOARD_NOT_FOUND",
        "BOARD_COLUMN_NOT_FOUND",
        "BOARD_CARD_NOT_FOUND",
        "BOARD_EXISTS",
        "BOARD_READ_ONLY",
        "BOARD_COLUMN_LIMIT",
        "BOARD_COLUMN_NAME_TAKEN",
        "BOARD_COLUMN_NOT_EMPTY",
        "BOARD_DONE_COLUMN",
        "BOARD_CARD_LIMIT",
        "BOARD_CARD_ASSIGNEE_INVALID",
      ].sort(),
    );
    for (const [key, value] of Object.entries<string>(TICKET_BOARD_ERROR)) expect(value).toBe(key);
  });
});
