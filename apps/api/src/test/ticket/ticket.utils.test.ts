import { describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { TICKET_STATUS, type TicketStatusDTO } from "@ticketing/shared/enums";
import { fileHashPart } from "../../lib/idempotency.js";
import {
    allowedActions, createRequestHash, replyRequestHash, transition, type TicketState,
} from "../../modules/application/ticket/ticket.utils.js";

const OTHER_STATUSES = TICKET_STATUS.filter((status) => status !== "new");
const state = (status: TicketStatusDTO, assigned: boolean): TicketState => ({ status, assigned });
const REFUSED = expect.objectContaining({ statusCode: 409, code: "INVALID_STATUS_TRANSITION" });

/** The statuses from which the action is allowed, for a state with the given assignment. */
const statusesAllowing = (action: Parameters<typeof transition>[0], assigned: boolean): TicketStatusDTO[] =>
    TICKET_STATUS.filter((status) => {
        try {
            transition(action, state(status, assigned));
            return true;
        } catch {
            return false;
        }
    });

describe("transition: the S2 rows (AC65, an unassigned ticket gives the answers of S2)", () => {
    test("create has no start state and ends in new", () => {
        expect(transition("create", null)).toBe("new");
    });

    test("edit from new, unassigned, ends in new", () => {
        expect(transition("edit", state("new", false))).toBe("new");
    });

    test("cancel from new, unassigned, ends in cancelled", () => {
        expect(transition("cancel", state("new", false))).toBe("cancelled");
    });

    test.each(OTHER_STATUSES)("edit from %s gives 409 INVALID_STATUS_TRANSITION (AC35, BR21)", (status) => {
        expect(() => transition("edit", state(status, false))).toThrow(REFUSED);
    });

    test.each(OTHER_STATUSES)("cancel from %s gives 409 INVALID_STATUS_TRANSITION (AC35, BR22)", (status) => {
        expect(() => transition("cancel", state(status, false))).toThrow(REFUSED);
    });

    test("create from an existing state gives 409", () => {
        expect(() => transition("create", state("new", false))).toThrow(REFUSED);
    });

    test("an action other than create from no state gives 409", () => {
        expect(() => transition("edit", null)).toThrow(REFUSED);
    });
});

describe("transition: the guard no assignee on edit and cancel (BR17, AC54, AC55)", () => {
    test("edit and cancel from new with an assignee give 409", () => {
        expect(() => transition("edit", state("new", true))).toThrow(REFUSED);
        expect(() => transition("cancel", state("new", true))).toThrow(REFUSED);
    });
});

describe("transition: the S5 rows (flow.md → Validator)", () => {
    test("AC13: assign is allowed only from new with no assignee (6 of 7 statuses give 409)", () => {
        expect(statusesAllowing("assign", false)).toEqual(["new"]);
        expect(statusesAllowing("assign", true)).toEqual([]);
        expect(transition("assign", state("new", false))).toBe("new");
    });

    test("AC33: reject is allowed only from new, with or without an assignee", () => {
        expect(statusesAllowing("reject", false)).toEqual(["new"]);
        expect(statusesAllowing("reject", true)).toEqual(["new"]);
        expect(transition("reject", state("new", true))).toBe("rejected");
        expect(transition("reject", state("new", false))).toBe("rejected");
    });

    test("AC38: reassign is allowed from 3 of 7 statuses, and only with an assignee", () => {
        expect(statusesAllowing("reassign", true)).toEqual(["new", "in_progress", "waiting_requester"]);
        expect(statusesAllowing("reassign", false)).toEqual([]);
        expect(transition("reassign", state("in_progress", true))).toBe("in_progress");
    });

    test("A3, AC46: change_type needs new AND no assignee", () => {
        expect(statusesAllowing("change_type", false)).toEqual(["new"]);
        expect(statusesAllowing("change_type", true)).toEqual([]);
        expect(() => transition("change_type", state("in_progress", false))).toThrow(REFUSED);
    });

    test("change_priority is allowed from 3 statuses with an assignee", () => {
        expect(statusesAllowing("change_priority", true)).toEqual(["new", "in_progress", "waiting_requester"]);
        expect(statusesAllowing("change_priority", false)).toEqual([]);
    });

    test("AC41, AC71: change_target is refused in waiting_requester", () => {
        expect(statusesAllowing("change_target", true)).toEqual(["new", "in_progress"]);
        expect(() => transition("change_target", state("waiting_requester", true))).toThrow(REFUSED);
        expect(statusesAllowing("change_target", false)).toEqual([]);
    });

    test("every action keeps the status, except cancel and reject", () => {
        expect(transition("change_priority", state("waiting_requester", true))).toBe("waiting_requester");
        expect(transition("change_target", state("in_progress", true))).toBe("in_progress");
        expect(transition("change_type", state("new", false))).toBe("new");
    });
});

describe("replyRequestHash (AC16, AC66)", () => {
    const file = (name: string, content: string) => fileHashPart(name, new TextEncoder().encode(content));

    test("is 64 hex characters, the same for the same input, and the same after trim of the text", () => {
        expect(replyRequestHash(7, "Halo", [])).toMatch(/^[0-9a-f]{64}$/);
        expect(replyRequestHash(7, "Halo", [])).toBe(replyRequestHash(7, "Halo", []));
        expect(replyRequestHash(7, "  Halo\n", [])).toBe(replyRequestHash(7, "Halo", []));
    });

    test("differs for another ticket number, another text, and another file set", () => {
        const base = replyRequestHash(7, "Halo", [file("a.txt", "x")]);

        expect(replyRequestHash(10, "Halo", [file("a.txt", "x")])).not.toBe(base);
        expect(replyRequestHash(7, "Halo!", [file("a.txt", "x")])).not.toBe(base);
        expect(replyRequestHash(7, "Halo", [file("a.txt", "y")])).not.toBe(base);
        expect(replyRequestHash(7, "Halo", [])).not.toBe(base);
    });
});

// The S3 rows reply and remove, keyed by the S5 state. Both are Requester actions that ignore the assignment: a Requester
// may reply and remove after an assignment, while S5 BR17 locks only edit and cancel.
describe("transition (the S3 rows: reply and remove)", () => {
    test.each([false, true])("reply from new ends in new, assigned %s (AC7)", (assigned) => {
        expect(transition("reply", state("new", assigned))).toBe("new");
    });

    test.each(OTHER_STATUSES)("reply from %s gives 409 INVALID_STATUS_TRANSITION (AC7, AC8, AB11)", (status) => {
        expect(() => transition("reply", state(status, false))).toThrow(REFUSED);
        expect(() => transition("reply", state(status, true))).toThrow(REFUSED);
    });

    test.each(["new", "in_progress", "waiting_requester"] as const)("remove from %s returns the same status, assigned or not (AC48, AC49)", (status) => {
        expect(transition("remove", state(status, false))).toBe(status);
        expect(transition("remove", state(status, true))).toBe(status);
    });

    test.each(["resolved", "closed", "rejected", "cancelled"] as const)("remove from %s gives 409 INVALID_STATUS_TRANSITION (AC48, AB11)", (status) => {
        expect(() => transition("remove", state(status, false))).toThrow(REFUSED);
        expect(() => transition("remove", state(status, true))).toThrow(REFUSED);
    });

    test("remove and reply have no start state", () => {
        expect(() => transition("remove", null)).toThrow(expect.objectContaining({ statusCode: 409 }));
        expect(() => transition("reply", null)).toThrow(expect.objectContaining({ statusCode: 409 }));
    });

    test("the S2 create, edit, and cancel pairs give the same answers as before, for an unassigned ticket", () => {
        expect(transition("create", null)).toBe("new");
        expect(transition("edit", state("new", false))).toBe("new");
        expect(transition("cancel", state("new", false))).toBe("cancelled");
        expect(() => transition("edit", state("in_progress", false))).toThrow(expect.objectContaining({ code: "INVALID_STATUS_TRANSITION" }));
        expect(() => transition("cancel", state("waiting_requester", false))).toThrow(expect.objectContaining({ code: "INVALID_STATUS_TRANSITION" }));
    });
});

describe("allowedActions", () => {
    test("AC34, S3: a Requester gets edit, cancel, reply, and remove for a new ticket with no assignee", () => {
        expect(allowedActions(state("new", false), "requester")).toEqual(["edit", "cancel", "reply", "remove"]);
    });

    test("BR17, AC54: once the ticket has an assignee a Requester keeps reply and remove and loses edit and cancel", () => {
        expect(allowedActions(state("new", true), "requester")).toEqual(["reply", "remove"]);
    });

    test.each(["in_progress", "waiting_requester"] as const)("AC49: a Requester gets remove only for %s", (status) => {
        expect(allowedActions(state(status, false), "requester")).toEqual(["remove"]);
        expect(allowedActions(state(status, true), "requester")).toEqual(["remove"]);
    });

    test.each(["resolved", "closed", "rejected", "cancelled"] as const)("a Requester gets nothing for the final status %s (AC34, AC48)", (status) => {
        expect(allowedActions(state(status, false), "requester")).toEqual([]);
        expect(allowedActions(state(status, true), "requester")).toEqual([]);
    });

    test("the IT Admin never gets reply or remove: they are Requester actions of S3", () => {
        for (const status of TICKET_STATUS) {
            for (const assigned of [false, true]) {
                const actions = allowedActions(state(status, assigned), "it_admin");
                expect(actions).not.toContain("reply");
                expect(actions).not.toContain("remove");
            }
        }
    });

    test("BR21: the IT Admin gets assign, reject, and change_type for a new ticket with no assignee", () => {
        expect(allowedActions(state("new", false), "it_admin")).toEqual(["assign", "reject", "change_type"]);
    });

    test("the IT Admin gets reassign, reject, change_priority, and change_target for a new assigned ticket", () => {
        expect(allowedActions(state("new", true), "it_admin")).toEqual(["reject", "reassign", "change_priority", "change_target"]);
    });

    test("the IT Admin gets no change_target in waiting_requester (AC41)", () => {
        expect(allowedActions(state("waiting_requester", true), "it_admin")).toEqual(["reassign", "change_priority"]);
    });

    test("the IT Admin gets nothing for a rejected, cancelled, resolved, or closed ticket (AC34)", () => {
        for (const status of ["rejected", "cancelled", "resolved", "closed"] as const) {
            expect(allowedActions(state(status, false), "it_admin")).toEqual([]);
            expect(allowedActions(state(status, true), "it_admin")).toEqual([]);
        }
    });

    test("an IT Staff and no role get nothing in S5", () => {
        expect(allowedActions(state("new", true), "it_staff")).toEqual([]);
        expect(allowedActions(state("new", false), null)).toEqual([]);
    });

    test("agrees with transition: every listed action is allowed from that state", () => {
        for (const status of TICKET_STATUS) {
            for (const assigned of [false, true]) {
                for (const role of ["requester", "it_admin"] as const) {
                    for (const action of allowedActions(state(status, assigned), role)) {
                        expect(() => transition(action, state(status, assigned))).not.toThrow();
                    }
                }
            }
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
