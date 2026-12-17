import { describe, expect, test } from "bun:test";
import { z } from "zod";
import { noControlCharacters, noNul, stripControlCharacters } from "./text.js";

describe("stripControlCharacters", () => {
  test("removes NUL, newline, tab, CR, and DEL, and keeps other text", () => {
    expect(stripControlCharacters("a\u0000b\nc\td\re\u007ff é 日本")).toBe("abcdef é 日本");
  });

  test("gives the same answer on a second call (no regex state)", () => {
    expect(stripControlCharacters("a\u0000b")).toBe("ab");
    expect(stripControlCharacters("a\u0000b")).toBe("ab");
  });
});

const messageOf = (schema: z.ZodType, value: unknown): string | undefined => {
  const result = schema.safeParse(value);
  return result.success ? undefined : result.error.issues[0]?.message;
};

describe("noNul", () => {
  const schema = z.string().trim().check(noNul("Judul"));

  test("refuses a NUL byte anywhere, with an Indonesian message that names the field", () => {
    for (const value of ["\u0000", "a\u0000b", "abc\u0000", "\u0000abc"]) {
      expect(messageOf(schema, value)).toBe("Judul tidak boleh memuat karakter NUL.");
    }
  });

  test("accepts a newline, a tab, and other text", () => {
    expect(schema.parse("baris satu\nbaris dua\tTab é 日本")).toBe("baris satu\nbaris dua\tTab é 日本");
  });
});

describe("noControlCharacters", () => {
  const schema = z.string().trim().check(noControlCharacters("Nama Kategori"));

  test.each([["a NUL byte", "a\u0000b"], ["a newline", "a\nb"], ["a tab", "a\tb"], ["DEL", "a\u007fb"]])("refuses %s", (_label, value) => {
    expect(messageOf(schema, value)).toBe("Nama Kategori tidak boleh memuat karakter kontrol.");
  });

  test("accepts plain text", () => {
    expect(schema.parse("Printer lt 2")).toBe("Printer lt 2");
  });
});
