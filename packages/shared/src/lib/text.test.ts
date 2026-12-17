import { describe, expect, test } from "bun:test";
import { z } from "zod";
import { noControlCharacters, noControlCharactersMultiline, stripControlCharacters } from "./text.js";

// One definition of each set (L202): C0, DEL, C1, and the bidi controls. A multi-line field keeps tab, LF, and CR.
const C0_ALL = Array.from({ length: 0x20 }, (_, code) => String.fromCharCode(code));
const C0_BREAKS = ["\t", "\n", "\r"];
const C0_OTHER = C0_ALL.filter((character) => !C0_BREAKS.includes(character));
const DEL_AND_C1 = Array.from({ length: 0x21 }, (_, index) => String.fromCharCode(0x7f + index));
const BIDI = ["‎", "‏", "‪", "‫", "‬", "‭", "‮", "⁦", "⁧", "⁨", "⁩"];

describe("stripControlCharacters", () => {
  test("removes NUL, newline, tab, CR, and DEL, and keeps other text", () => {
    expect(stripControlCharacters("a\u0000b\nc\td\re\u007ff é 日本")).toBe("abcdef é 日本");
  });

  test.each([...C0_ALL, ...DEL_AND_C1, ...BIDI].map((character) => [`U+${character.charCodeAt(0).toString(16).padStart(4, "0")}`, character]))(
    "removes %s and keeps the text around it",
    (_label, character) => {
      expect(stripControlCharacters(`a${character}b é`)).toBe("ab é");
    },
  );

  test("keeps text next to the sets: NBSP U+00A0, ZWJ U+200D, and U+2065", () => {
    expect(stripControlCharacters("a b‍c⁥d")).toBe("a b‍c⁥d");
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

describe("noControlCharacters (one line)", () => {
  const schema = z.string().trim().check(noControlCharacters("Nama Kategori"));
  const refused = [...C0_ALL, ...DEL_AND_C1, ...BIDI];

  test.each(refused.map((character) => [`U+${character.charCodeAt(0).toString(16).padStart(4, "0")}`, character]))("refuses %s in the middle", (_label, character) => {
    expect(messageOf(schema, `a${character}b`)).toBe("Nama Kategori tidak boleh memuat karakter kontrol.");
  });

  test.each([["NBSP", " "], ["ZWJ", "‍"], ["U+00A0 inside", "x y"], ["é and CJK", "é 日本"]])("accepts %s", (_label, value) => {
    expect(schema.parse(`a${value}b`)).toBe(`a${value}b`);
  });

  test("accepts plain text", () => {
    expect(schema.parse("Printer lt 2")).toBe("Printer lt 2");
  });
});

describe("noControlCharactersMultiline", () => {
  const schema = z.string().trim().check(noControlCharactersMultiline("Judul"));
  const refused = [...C0_OTHER, ...DEL_AND_C1, ...BIDI];

  test.each(refused.map((character) => [`U+${character.charCodeAt(0).toString(16).padStart(4, "0")}`, character]))("refuses %s in the middle", (_label, character) => {
    expect(messageOf(schema, `a${character}b`)).toBe("Judul tidak boleh memuat karakter kontrol selain baris baru dan tab.");
  });

  test("refuses a NUL byte at the edges", () => {
    for (const value of ["\u0000", "abc\u0000", "\u0000abc"]) {
      expect(messageOf(schema, value)).toBe("Judul tidak boleh memuat karakter kontrol selain baris baru dan tab.");
    }
  });

  test("accepts a newline, a CR, a tab, and other text", () => {
    expect(schema.parse("baris satu\nbaris dua\r\n\tTab é 日本")).toBe("baris satu\nbaris dua\r\n\tTab é 日本");
  });
});
