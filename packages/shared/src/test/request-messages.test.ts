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

const messagesOf = (schema: z.ZodType, input: unknown): string[] => {
  const result = schema.safeParse(input);
  return result.success ? [] : result.error.issues.map((issue) => issue.message);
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

  for (const [name, schema] of requestSchemas) {
    test(name, () => {
      const offenders: string[] = [];
      const check = (label: string, input: unknown): void => {
        for (const message of messagesOf(schema, input)) {
          if (ZOD_DEFAULT_MESSAGE.test(message)) offenders.push(`${label} -> ${message}`);
        }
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
