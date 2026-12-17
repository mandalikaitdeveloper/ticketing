import { describe, expect, test } from "bun:test";
import { z } from "zod";
import * as shared from "../index.js";

// No Zod default (English) message may reach a user. The test walks every request, query, and param schema
// with bad input at the root and at each field, and fails on an issue message that Zod wrote itself.
const ZOD_DEFAULT_MESSAGE = /^Invalid|^Expected|^Unrecognized|expected one of|expected (string|number|boolean|object|array)|Too (big|small)|^Required|must (be|contain|have)|^Input not/i;

const REQUEST_SCHEMA_NAME = /^(Request|Query|Param|idParam|paginationQuery)[A-Za-z]*Schema$/;

type ObjectShape = Record<string, z.ZodType>;

const isSchema = (value: unknown): value is z.ZodType =>
  typeof value === "object" && value !== null && "safeParse" in value && "_zod" in value;

// The shape of an object schema, also when a refine wraps it. A discriminated union gives the merge of its options.
const shapeOf = (schema: z.ZodType): ObjectShape => {
  const candidate = schema as unknown as { shape?: ObjectShape; options?: z.ZodType[] };
  if (candidate.shape !== undefined) return candidate.shape;
  if (candidate.options !== undefined) return Object.assign({}, ...candidate.options.map(shapeOf));
  return {};
};

const BAD_VALUES: readonly unknown[] = [undefined, null, "", "   ", "not-valid", "abc", "x".repeat(5000), 0, -1, 1.5, 1e12, true, false, {}, [], ["x"], "2026-13-45", "9999999999"];

const ROOT_INPUTS: readonly unknown[] = [undefined, null, "text", 0, true, [], {}, { unknown_key: 1 }];

// Two checks. (1) The message equals the text of Zod's own English locale for the same issue: it catches every default message,
// also one that the pattern below does not name. (2) The pattern: it catches an English default of a custom check by wording.
const ENGLISH_LOCALE = z.locales.en();
const isZodDefault = (issue: z.core.$ZodIssue): boolean => {
  const own = ENGLISH_LOCALE.localeError(issue as never);
  const text = typeof own === "string" ? own : own?.message;
  return text === issue.message || ZOD_DEFAULT_MESSAGE.test(issue.message);
};

const defaultMessagesOf = (schema: z.ZodType, input: unknown): string[] => {
  const result = schema.safeParse(input, { reportInput: true } as never);
  return result.success ? [] : result.error.issues.filter(isZodDefault).map((issue) => issue.message);
};

// The barrel exports no module schema, so the walk imports every `*.schema.ts` file and the barrel itself.
const SRC = new URL("..", import.meta.url).pathname;
const schemaFiles = [...new Bun.Glob("**/*.schema.ts").scanSync({ cwd: SRC })].sort();
const modules = [
  ...(await Promise.all(schemaFiles.map((file) => import(`${SRC}${file}`) as Promise<Record<string, unknown>>))),
  shared as Record<string, unknown>,
];

const requestSchemas = modules
  .flatMap((module) => Object.entries(module))
  .filter((entry): entry is [string, z.ZodType] => REQUEST_SCHEMA_NAME.test(entry[0]) && isSchema(entry[1]));

describe("request schemas never show a Zod default message", () => {
  test("the walk finds the request schemas", () => {
    expect(requestSchemas.length).toBeGreaterThan(30);
  });

  test("the scan flags a default message that the pattern does not name", () => {
    // These defaults have no "Invalid", "Expected", or "Too big/small" wording. Only the locale comparison catches them.
    expect(defaultMessagesOf(z.string().refine(() => false), "x")).toEqual(["Invalid input"]);
    expect(defaultMessagesOf(z.object({ a: z.string() }), { a: 1, b: 2 }).length).toBe(1);
    expect(defaultMessagesOf(z.strictObject({ a: z.string({ message: "A wajib diisi" }) }), { a: 1, b: 2 })).toEqual(["Unrecognized key: \"b\""]);
  });

  test("the scan accepts an explicit message", () => {
    expect(defaultMessagesOf(z.string({ message: "A wajib diisi" }), 1)).toEqual([]);
    expect(defaultMessagesOf(z.enum(["a"], { error: "A tidak valid" }), "b")).toEqual([]);
  });

  for (const [name, schema] of requestSchemas) {
    test(name, () => {
      const offenders: string[] = [];
      const check = (label: string, input: unknown): void => {
        for (const message of defaultMessagesOf(schema, input)) offenders.push(`${label} -> ${message}`);
      };
      // A query and a param always reach the schema as an object. Only a request body can hold any value at the root.
      if (name.startsWith("Request")) for (const input of ROOT_INPUTS) check(`root ${JSON.stringify(input)}`, input);
      for (const key of Object.keys(shapeOf(schema))) {
        for (const bad of BAD_VALUES) {
          check(`${key}=${JSON.stringify(bad)?.slice(0, 30)}`, { [key]: bad });
        }
      }
      expect([...new Set(offenders)]).toEqual([]);
    });
  }
});
