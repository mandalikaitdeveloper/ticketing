import { describe, expect, test } from "bun:test";
import { sanitizeReturnTo, statesMatch } from "../../../modules/auth/sso/sso.utils.js";

const WEB = "https://ticketing.example";

describe("sanitizeReturnTo (README BR7)", () => {
    test("keeps a same-origin path, query, and fragment-free form", () => {
        expect(sanitizeReturnTo("/integration-client?status=ACTIVE", WEB)).toBe("/integration-client?status=ACTIVE");
        expect(sanitizeReturnTo("/", WEB)).toBe("/");
    });

    for (const bad of [undefined, "", "evil", "//evil.example", "/\\evil.example", "/%5Cevil.example", "/%2F%2Fevil.example", "/a\\b", "/a\nb", "/a%0Ab", "https://evil.example", "/%E0%A4%A", "/" + "a".repeat(3000)]) {
        test(`rejects ${JSON.stringify(bad)?.slice(0, 40)}`, () => {
            expect(sanitizeReturnTo(bad, WEB)).toBe("/");
        });
    }
});

describe("statesMatch", () => {
    test("compares equal and different values", () => {
        expect(statesMatch("abc", "abc")).toBe(true);
        expect(statesMatch("abc", "abd")).toBe(false);
        expect(statesMatch("abc", "abcd")).toBe(false);
        expect(statesMatch("", "")).toBe(false);
    });
});
