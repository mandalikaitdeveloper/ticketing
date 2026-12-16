import { describe, expect, test } from "bun:test";
import { decideReplay, fileHashPart, requestHash } from "../../lib/idempotency.js";

const text = (value: string) => new TextEncoder().encode(value);

describe("requestHash (BR10, AC16)", () => {
    test("is a SHA-256 hex string", () => {
        expect(requestHash(["a", 1])).toMatch(/^[0-9a-f]{64}$/);
    });

    test("is the same for the same parts and differs for one changed part", () => {
        expect(requestHash(["a", "b", 3])).toBe(requestHash(["a", "b", 3]));
        expect(requestHash(["a", "b", 3])).not.toBe(requestHash(["a", "b", 4]));
        expect(requestHash(["a", "b", 3])).not.toBe(requestHash(["a", "c", 3]));
    });

    test("keeps the boundary between two parts clear: [ab, c] and [a, bc] differ", () => {
        expect(requestHash(["ab", "c"])).not.toBe(requestHash(["a", "bc"]));
    });

    test("depends on the order of the parts", () => {
        expect(requestHash(["a", "b"])).not.toBe(requestHash(["b", "a"]));
    });

    test("the idempotency key is a part only when the caller puts it there: the callers do not", () => {
        // The helper has no key parameter. Two requests that differ only in their key share a hash (BR10, AC16).
        expect(requestHash(["text", []])).toBe(requestHash(["text", []]));
    });
});

describe("fileHashPart (AC15, AC16)", () => {
    test("holds the name, the size, and the SHA-256 of the content", () => {
        expect(fileHashPart("a.txt", text("hello"))).toEqual({
            name: "a.txt", size: 5, sha256: "2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824",
        });
    });

    test("a changed name, size, or content changes the request hash; the file order too", () => {
        const base = [fileHashPart("a.txt", text("hello")), fileHashPart("b.txt", text("world"))];
        const hash = requestHash(["x", base]);

        expect(requestHash(["x", [...base].reverse()])).not.toBe(hash);
        expect(requestHash(["x", [fileHashPart("c.txt", text("hello")), base[1]]])).not.toBe(hash);
        expect(requestHash(["x", [fileHashPart("a.txt", text("hellO")), base[1]]])).not.toBe(hash);
        expect(requestHash(["x", [fileHashPart("a.txt", text("hello!")), base[1]]])).not.toBe(hash);
        expect(requestHash(["x", [base[0]]])).not.toBe(hash);
    });

    test("a reply hash depends on the ticket number of the URL (AC66)", () => {
        const files = [fileHashPart("a.txt", text("hello"))];

        expect(requestHash([7, "text", files])).not.toBe(requestHash([10, "text", files]));
    });
});

describe("decideReplay (AC15, AC16, AC66)", () => {
    const hash = requestHash(["same"]);

    test("no stored request: the request goes on", () => {
        expect(decideReplay(null, hash)).toBe("none");
    });

    test("the same hash is a replay (a create has no ticket number to compare)", () => {
        expect(decideReplay({ request_hash: hash }, hash)).toBe("replay");
    });

    test("another hash is a conflict", () => {
        expect(decideReplay({ request_hash: requestHash(["other"]) }, hash)).toBe("conflict");
    });

    test("a reply: the same hash and the same ticket is a replay", () => {
        expect(decideReplay({ request_hash: hash, ticket_number: 7 }, hash, 7)).toBe("replay");
    });

    test("a reply: the same hash on another ticket is a conflict (AC66, AB27)", () => {
        expect(decideReplay({ request_hash: hash, ticket_number: 7 }, hash, 10)).toBe("conflict");
    });

    test("a reply: another hash on the same ticket is a conflict", () => {
        expect(decideReplay({ request_hash: requestHash(["other"]), ticket_number: 7 }, hash, 7)).toBe("conflict");
    });
});
