import { describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { TICKET_STATUS } from "@ticketing/shared/enums";
import { fileHashPart } from "../../lib/idempotency.js";
import { allowedActions, createRequestHash, transition } from "../../modules/application/ticket/ticket.utils.js";

const OTHER_STATUSES = TICKET_STATUS.filter((status) => status !== "new");

describe("transition (the S2 rows of the validator)", () => {
    test("create has no start status and ends in new", () => {
        expect(transition("create", null)).toBe("new");
    });

    test("edit from new ends in new", () => {
        expect(transition("edit", "new")).toBe("new");
    });

    test("cancel from new ends in cancelled", () => {
        expect(transition("cancel", "new")).toBe("cancelled");
    });

    test.each(OTHER_STATUSES)("edit from %s gives 409 INVALID_STATUS_TRANSITION (AC35, BR21)", (status) => {
        expect(() => transition("edit", status)).toThrow(expect.objectContaining({ statusCode: 409, code: "INVALID_STATUS_TRANSITION" }));
    });

    test.each(OTHER_STATUSES)("cancel from %s gives 409 INVALID_STATUS_TRANSITION (AC35, BR22)", (status) => {
        expect(() => transition("cancel", status)).toThrow(expect.objectContaining({ statusCode: 409, code: "INVALID_STATUS_TRANSITION" }));
    });

    test("create from an existing status gives 409", () => {
        expect(() => transition("create", "new")).toThrow(expect.objectContaining({ statusCode: 409, code: "INVALID_STATUS_TRANSITION" }));
    });
});

describe("allowedActions", () => {
    test("is edit and cancel for new (AC34)", () => {
        expect(allowedActions("new")).toEqual(["edit", "cancel"]);
    });

    test.each(OTHER_STATUSES)("is empty for %s in S2 (AC34)", (status) => {
        expect(allowedActions(status)).toEqual([]);
    });

    test("agrees with transition: every listed action is allowed from that status", () => {
        for (const status of TICKET_STATUS) {
            for (const action of allowedActions(status)) expect(() => transition(action, status)).not.toThrow();
        }
    });
});

describe("createRequestHash (BR26, A2)", () => {
    const fields = { title: "Printer error", type: "incident", category_id: "7d6b7ef3-8f0f-4d0e-a5a7-2d1c8f6a1b11", description: "It does not start." } as const;

    test("is 64 lowercase hex characters", () => {
        expect(createRequestHash(fields)).toMatch(/^[0-9a-f]{64}$/);
    });

    test("is the same for the same four fields", () => {
        expect(createRequestHash({ ...fields })).toBe(createRequestHash({ ...fields }));
    });

    test("is the same after trim of the text fields", () => {
        expect(createRequestHash({ ...fields, title: `  ${fields.title}\n`, description: ` ${fields.description} ` })).toBe(createRequestHash(fields));
    });

    test.each([
        ["title", { title: "Other title" }],
        ["type", { type: "service" }],
        ["category_id", { category_id: "11111111-1111-4111-8111-111111111111" }],
        ["description", { description: "Other text" }],
    ] as const)("differs when the %s differs", (_name, change) => {
        expect(createRequestHash({ ...fields, ...change })).not.toBe(createRequestHash(fields));
    });

    test("does not depend on the idempotency key", () => {
        const withKey = { ...fields, idempotency_key: crypto.randomUUID() };
        const withOtherKey = { ...fields, idempotency_key: crypto.randomUUID() };
        expect(createRequestHash(withKey)).toBe(createRequestHash(withOtherKey));
    });

    test("does not mix the boundary between two fields", () => {
        const a = createRequestHash({ ...fields, title: "ab", description: "c" });
        const b = createRequestHash({ ...fields, title: "a", description: "bc" });
        expect(a).not.toBe(b);
    });

    describe("with files (S3 N2: the create is multipart)", () => {
        const file = (name: string, content: string) => fileHashPart(name, new TextEncoder().encode(content));

        test("a create with no file keeps the S2 digest", () => {
            const s2Digest = createHash("sha256")
                .update(JSON.stringify([fields.title, fields.type, fields.category_id, fields.description]))
                .digest("hex");

            expect(createRequestHash(fields)).toBe(s2Digest);
            expect(createRequestHash(fields, [])).toBe(s2Digest);
        });

        test("differs from the hash with no file, and for one changed name, size, content, or order", () => {
            const files = [file("a.txt", "hello"), file("b.txt", "world")];
            const hash = createRequestHash(fields, files);

            expect(hash).not.toBe(createRequestHash(fields));
            expect(createRequestHash(fields, [...files].reverse())).not.toBe(hash);
            expect(createRequestHash(fields, [file("c.txt", "hello"), files[1]!])).not.toBe(hash);
            expect(createRequestHash(fields, [file("a.txt", "hellO"), files[1]!])).not.toBe(hash);
            expect(createRequestHash(fields, [files[0]!])).not.toBe(hash);
            expect(createRequestHash(fields, files)).toBe(hash);
        });
    });
});
