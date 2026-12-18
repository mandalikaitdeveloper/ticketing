import { describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { TICKET_STATUS, type TicketStatusDTO } from "@ticketing/shared/enums";
import { PERMISSIONS } from "@ticketing/shared/rbac/permissions";
import { PRESET_REQUESTER } from "@ticketing/shared/rbac/permission-presets";
import { fileHashPart } from "../../lib/idempotency.js";
import {
    allowedActions, closeOpenFlags, createRequestHash, grantsOf, replyRequestHash, targetMark, transition, type TicketState,
} from "../../modules/application/ticket/ticket.utils.js";
import { presetKeys } from "./ticket.fixture.js";

// The grants of one person on one ticket (`grantsOf`). The person is `ME`. The Requester owns the ticket, and the worker is the assignee.
const ME = "person-me";
const SOMEONE = "person-other";
const REQUESTER = grantsOf(PRESET_REQUESTER, ME, { requester_id: ME, assignee_id: SOMEONE, helper_ids: [] });
const WORKER = grantsOf(presetKeys({ it_staff: true }), ME, { requester_id: SOMEONE, assignee_id: ME, helper_ids: [] });
const ADMIN = grantsOf(presetKeys({ it_admin: true }), ME, { requester_id: SOMEONE, assignee_id: SOMEONE, helper_ids: [] });
/** An IT Admin who also holds the work key and is the assignee. */
const BOTH = grantsOf(presetKeys({ it_admin: true }, [PERMISSIONS.ticketing.ticketWork]), ME, { requester_id: SOMEONE, assignee_id: ME, helper_ids: [] });
/** An IT Staff who is neither the PIC nor a helper: no relation holds. */
const STAFF_NOT_ASSIGNEE = grantsOf(presetKeys({ it_staff: true }), ME, { requester_id: SOMEONE, assignee_id: SOMEONE, helper_ids: [] });
const NONE = grantsOf([], ME, { requester_id: SOMEONE, assignee_id: SOMEONE, helper_ids: [] });
/** An IT Staff who is a helper of the ticket (ADR 0025): the team relation holds, the assigned relation does not. */
const HELPER = grantsOf(presetKeys({ it_staff: true }), ME, { requester_id: SOMEONE, assignee_id: SOMEONE, helper_ids: [ME] });
/** An IT Admin who is a helper: the admin actions come from the all relation. */
const ADMIN_HELPER = grantsOf(presetKeys({ it_admin: true }, [PERMISSIONS.ticketing.ticketWork]), ME, { requester_id: SOMEONE, assignee_id: SOMEONE, helper_ids: [ME] });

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

    test("AC87, BR30: change_start is allowed only from new with an assignee, so work, a wait, a resolve, and a reject lock it", () => {
        expect(statusesAllowing("change_start", true)).toEqual(["new"]);
        expect(statusesAllowing("change_start", false)).toEqual([]);
        for (const status of ["in_progress", "waiting_requester", "resolved", "closed", "rejected", "cancelled"] as const) {
            expect(() => transition("change_start", state(status, true))).toThrow(REFUSED);
        }
        expect(transition("change_start", state("new", true))).toBe("new");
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

    test("S6: a plain reply keeps the S3 digest, and every other kind gives its own digest", () => {
        const plain = replyRequestHash(7, "Halo", []);

        expect(replyRequestHash(7, "Halo", [], "reply")).toBe(plain);
        const kinds = (["question", "solution", "explanation"] as const).map((kind) => replyRequestHash(7, "Halo", [], kind));
        expect(new Set([plain, ...kinds]).size).toBe(4);
    });
});

// The S3 rows reply and remove, keyed by the S5 state. Both are Requester actions that ignore the assignment: a Requester
// may reply and remove after an assignment, while S5 BR17 locks only edit and cancel.
describe("transition (the S3 rows: reply and remove)", () => {
    test.each([false, true])("reply from new ends in new, assigned %s (AC7)", (assigned) => {
        expect(transition("reply", state("new", assigned))).toBe("new");
    });

    // S6 widens the reply row to `in_progress` and `waiting_requester` (AC29, N2). The four final statuses stay refused (AC28).
    test.each(["resolved", "closed", "rejected", "cancelled"] as const)("reply from %s gives 409 INVALID_STATUS_TRANSITION (AC7, AC28, AB11)", (status) => {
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

describe("change_helpers and the team relation (ADR 0025, AC95, AC98)", () => {
    test("AC98: change_helpers is allowed from new, in_progress, and waiting_requester with a PIC, and nowhere else", () => {
        expect(statusesAllowing("change_helpers", true)).toEqual(["new", "in_progress", "waiting_requester"]);
        expect(statusesAllowing("change_helpers", false)).toEqual([]);
        expect(transition("change_helpers", state("in_progress", true))).toBe("in_progress");
    });

    test("AC98: change_helpers needs ticket:assign: the IT Admin gets it, a worker and a Requester never do", () => {
        expect(allowedActions(state("in_progress", true), ADMIN)).toContain("change_helpers");
        expect(allowedActions(state("new", true), WORKER)).not.toContain("change_helpers");
        expect(allowedActions(state("new", true), REQUESTER)).not.toContain("change_helpers");
        expect(() => transition("change_helpers", state("in_progress", true), WORKER)).toThrow(REFUSED);
    });

    test("AC95: a helper gets reply and nothing else: no work action, no remove, no close", () => {
        for (const status of ["new", "in_progress", "waiting_requester"] as const) {
            expect(allowedActions(state(status, true), HELPER)).toEqual(["reply"]);
        }
        expect(allowedActions(state("resolved", true), HELPER)).toEqual([]);
        expect(() => transition("start", state("new", true), HELPER)).toThrow(REFUSED);
        expect(() => transition("close", state("resolved", true), HELPER)).toThrow(REFUSED);
        expect(allowedActions(state("in_progress", true), HELPER)).not.toContain("remove");
    });

    test("AC95: an IT Staff who is neither the PIC nor a helper gets no reply", () => {
        expect(allowedActions(state("in_progress", true), STAFF_NOT_ASSIGNEE)).toEqual([]);
    });

    test("AC95: a helper who holds an IT Admin key still gets no work action (the work relation stays the PIC)", () => {
        const actions = allowedActions(state("in_progress", true), ADMIN_HELPER);
        expect(actions).not.toContain("request_info");
        expect(actions).not.toContain("resolve");
        expect(actions).toContain("reply");
    });

    test("the PIC keeps every work action: the assigned relation is unchanged", () => {
        expect(allowedActions(state("in_progress", true), WORKER)).toEqual(["reply", "request_info", "resolve"]);
    });

    test("a ticket with no helper_ids entry for the person gives the person no team relation", () => {
        const grants = grantsOf(presetKeys({ it_staff: true }), ME, { requester_id: SOMEONE, assignee_id: SOMEONE, helper_ids: [SOMEONE] });
        expect(allowedActions(state("in_progress", true), grants)).toEqual([]);
    });
});

describe("allowedActions", () => {
    test("AC34, S3: a Requester gets edit, cancel, reply, and remove for a new ticket with no assignee", () => {
        expect(allowedActions(state("new", false), REQUESTER)).toEqual(["edit", "cancel", "reply", "remove"]);
    });

    test("BR17, AC54: once the ticket has an assignee a Requester keeps reply and remove and loses edit and cancel", () => {
        expect(allowedActions(state("new", true), REQUESTER)).toEqual(["reply", "remove"]);
    });

    test.each(["in_progress", "waiting_requester"] as const)("AC49, AC29: a Requester gets reply and remove for %s", (status) => {
        expect(allowedActions(state(status, false), REQUESTER)).toEqual(["reply", "remove"]);
        expect(allowedActions(state(status, true), REQUESTER)).toEqual(["reply", "remove"]);
    });

    test.each(["closed", "rejected", "cancelled"] as const)("a Requester gets nothing for the final status %s (AC34, AC48)", (status) => {
        expect(allowedActions(state(status, false), REQUESTER)).toEqual([]);
        expect(allowedActions(state(status, true), REQUESTER)).toEqual([]);
    });

    test("the IT Admin never gets remove: it is a Requester action of S3", () => {
        for (const status of TICKET_STATUS) {
            for (const assigned of [false, true]) {
                expect(allowedActions(state(status, assigned), ADMIN)).not.toContain("remove");
            }
        }
    });

    test("BR21, AC27: the IT Admin gets reply, assign, reject, and change_type for a new ticket with no assignee", () => {
        expect(allowedActions(state("new", false), ADMIN)).toEqual(["reply", "assign", "reject", "change_type"]);
    });

    test("the IT Admin gets reply, reject, reassign, change_priority, change_target, and change_start for a new assigned ticket", () => {
        expect(allowedActions(state("new", true), ADMIN)).toEqual(["reply", "reject", "reassign", "change_priority", "change_target", "change_start", "change_helpers"]);
    });

    test("the IT Admin gets no change_start after work begins (AC87)", () => {
        expect(allowedActions(state("in_progress", true), ADMIN)).not.toContain("change_start");
        expect(allowedActions(state("waiting_requester", true), ADMIN)).not.toContain("change_start");
    });

    test("a Requester and a worker never get change_start (AB19)", () => {
        expect(allowedActions(state("new", true), REQUESTER)).not.toContain("change_start");
        expect(allowedActions(state("new", true), WORKER)).not.toContain("change_start");
    });

    test("the IT Admin gets no change_target in waiting_requester (AC41)", () => {
        expect(allowedActions(state("waiting_requester", true), ADMIN)).toEqual(["reply", "reassign", "change_priority", "change_helpers", "close_without_response"]);
    });

    test("the IT Admin gets nothing for a rejected, cancelled, or closed ticket (AC34)", () => {
        for (const status of ["rejected", "cancelled", "closed"] as const) {
            expect(allowedActions(state(status, false), ADMIN)).toEqual([]);
            expect(allowedActions(state(status, true), ADMIN)).toEqual([]);
        }
    });

    test("the IT Admin gets only close for a resolved ticket (AC48)", () => {
        expect(allowedActions(state("resolved", true), ADMIN)).toEqual(["close"]);
    });

    test("an IT Staff who is not the assignee and a person with no key get nothing in S5", () => {
        expect(allowedActions(state("new", true), STAFF_NOT_ASSIGNEE)).toEqual([]);
        expect(allowedActions(state("new", false), NONE)).toEqual([]);
    });

    test("agrees with transition: every listed action is allowed from that state", () => {
        for (const status of TICKET_STATUS) {
            for (const assigned of [false, true]) {
                for (const grants of [REQUESTER, ADMIN]) {
                    for (const action of allowedActions(state(status, assigned), grants)) {
                        expect(() => transition(action, state(status, assigned))).not.toThrow();
                    }
                }
            }
        }
    });
});

/** The statuses from which the action is allowed for the grants, for a state with the given assignment. */
const statusesFor = (action: Parameters<typeof transition>[0], assigned: boolean, grants: ReadonlySet<string>): TicketStatusDTO[] =>
    TICKET_STATUS.filter((status) => {
        try {
            transition(action, state(status, assigned), grants);
            return true;
        } catch {
            return false;
        }
    });

describe("transition: the S6 rows (flow.md → Validator)", () => {
    test("AC15: start is allowed only from an assigned `new` ticket, for a worker, and ends in in_progress", () => {
        expect(statusesFor("start", true, WORKER)).toEqual(["new"]);
        expect(statusesFor("start", false, WORKER)).toEqual([]);
        expect(transition("start", state("new", true), WORKER)).toBe("in_progress");
    });

    test("AC18: request_info is allowed only from an assigned `in_progress` ticket and ends in waiting_requester", () => {
        expect(statusesFor("request_info", true, WORKER)).toEqual(["in_progress"]);
        expect(statusesFor("request_info", false, WORKER)).toEqual([]);
        expect(transition("request_info", state("in_progress", true), WORKER)).toBe("waiting_requester");
    });

    test("AC20: resolve is allowed only from `in_progress` (`waiting_requester` is refused) and ends in resolved", () => {
        expect(statusesFor("resolve", true, WORKER)).toEqual(["in_progress"]);
        expect(() => transition("resolve", state("waiting_requester", true), WORKER)).toThrow(REFUSED);
        expect(transition("resolve", state("in_progress", true), WORKER)).toBe("resolved");
    });

    test("AC23: reopen is allowed only from `resolved`, for the requester, and ends in in_progress", () => {
        expect(statusesFor("reopen", true, REQUESTER)).toEqual(["resolved"]);
        expect(transition("reopen", state("resolved", true), REQUESTER)).toBe("in_progress");
        expect(statusesFor("reopen", true, WORKER)).toEqual([]);
        expect(statusesFor("reopen", true, ADMIN)).toEqual([]);
    });

    test("AC50: close is allowed only from `resolved`, for a worker or an IT Admin, and ends in closed", () => {
        expect(statusesFor("close", true, WORKER)).toEqual(["resolved"]);
        expect(statusesFor("close", true, ADMIN)).toEqual(["resolved"]);
        expect(statusesFor("close", true, REQUESTER)).toEqual([]);
        expect(transition("close", state("resolved", true), ADMIN)).toBe("closed");
        expect(() => transition("close", state("new", true), WORKER)).toThrow(REFUSED);
    });

    test("an IT Admin who is not the worker cannot start, ask, or resolve", () => {
        for (const action of ["start", "request_info", "resolve"] as const) expect(statusesFor(action, true, ADMIN)).toEqual([]);
    });

    test("AC28: reply is refused in resolved, closed, rejected, and cancelled for every kind", () => {
        for (const status of ["resolved", "closed", "rejected", "cancelled"] as const) {
            for (const kinds of [REQUESTER, WORKER, ADMIN, BOTH]) {
                expect(() => transition("reply", state(status, true), kinds)).toThrow(REFUSED);
            }
        }
    });

    test("AC26, AC27, AC29: reply is allowed in the three live statuses for the requester, the worker, and the IT Admin", () => {
        for (const kinds of [REQUESTER, WORKER, ADMIN]) {
            expect(statusesFor("reply", true, kinds)).toEqual(["new", "in_progress", "waiting_requester"]);
        }
        expect(transition("reply", state("in_progress", true), REQUESTER)).toBe("in_progress");
    });

    test("a kind outside the row gives 409: remove is a requester action only", () => {
        expect(statusesFor("remove", true, REQUESTER)).toEqual(["new", "in_progress", "waiting_requester"]);
        expect(statusesFor("remove", true, BOTH)).toEqual([]);
    });

    test("an empty set of grants gives 409 for every S6 action", () => {
        for (const action of ["start", "request_info", "resolve", "reopen", "close", "reply"] as const) {
            expect(statusesFor(action, true, NONE)).toEqual([]);
        }
    });
});

describe("allowedActions: the kinds of the viewer (S6)", () => {
    test("a worker gets start for a new assigned ticket, and reply", () => {
        expect(allowedActions(state("new", true), WORKER)).toEqual(["reply", "start"]);
    });

    test("a worker gets reply, request_info, and resolve for an in_progress ticket", () => {
        expect(allowedActions(state("in_progress", true), WORKER)).toEqual(["reply", "request_info", "resolve"]);
    });

    test("a worker gets reply and close_without_response for a waiting ticket, and close only for a resolved ticket", () => {
        expect(allowedActions(state("waiting_requester", true), WORKER)).toEqual(["reply", "close_without_response"]);
        expect(allowedActions(state("resolved", true), WORKER)).toEqual(["close"]);
    });

    test("the requester gets reopen for a resolved ticket, and nothing for a closed one", () => {
        expect(allowedActions(state("resolved", true), REQUESTER)).toEqual(["reopen"]);
        expect(allowedActions(state("closed", true), REQUESTER)).toEqual([]);
    });

    test("an IT Admin who is the worker gets the union of both rows, once each, in table order", () => {
        expect(allowedActions(state("new", true), BOTH)).toEqual(["reply", "reject", "reassign", "change_priority", "change_target", "change_start", "change_helpers", "start"]);
        expect(allowedActions(state("in_progress", true), BOTH)).toEqual(["reply", "reassign", "change_priority", "change_target", "change_helpers", "request_info", "resolve"]);
        expect(allowedActions(state("resolved", true), BOTH)).toEqual(["close"]);
    });

    test("an empty set of grants gets nothing, and an IT Staff who is not the assignee gets nothing", () => {
        expect(allowedActions(state("in_progress", true), NONE)).toEqual([]);
        expect(allowedActions(state("in_progress", true), STAFF_NOT_ASSIGNEE)).toEqual([]);
    });

    test("agrees with transition: every listed action is allowed for those kinds", () => {
        for (const status of TICKET_STATUS) {
            for (const assigned of [false, true]) {
                for (const kinds of [REQUESTER, WORKER, ADMIN, BOTH]) {
                    for (const action of allowedActions(state(status, assigned), kinds)) {
                        expect(() => transition(action, state(status, assigned), kinds)).not.toThrow();
                    }
                }
            }
        }
    });
});

describe("targetMark (flow.md → Lateness mark, BR23, BR24)", () => {
    const TARGET = new Date("2027-01-12T11:00:00Z"); // Tue 12 Jan 2027 18.00 WIB
    const at = (offsetMs: number) => new Date(TARGET.getTime() + offsetMs);
    const ticket = (status: TicketStatusDTO, extra: Partial<Parameters<typeof targetMark>[0]> = {}) =>
        ({ status, assigned: true, target_at: TARGET, resolved_at: null, ...extra }) satisfies Parameters<typeof targetMark>[0];

    test("AC56: in_progress at the target gives no mark, one minute later gives overdue", () => {
        expect(targetMark(ticket("in_progress"), TARGET)).toBeNull();
        expect(targetMark(ticket("in_progress"), at(60_000))).toBe("overdue");
        expect(targetMark(ticket("in_progress"), at(-60_000))).toBeNull();
    });

    test("AC57: an assigned `new` ticket past the target is overdue; waiting_requester is never late", () => {
        expect(targetMark(ticket("new"), at(60_000))).toBe("overdue");
        expect(targetMark(ticket("waiting_requester"), at(86_400_000))).toBeNull();
    });

    test("AC58: resolved at the target is on_time, one minute later is overdue; closed keeps the mark", () => {
        expect(targetMark(ticket("resolved", { resolved_at: TARGET }), at(10 * 86_400_000))).toBe("on_time");
        expect(targetMark(ticket("resolved", { resolved_at: at(60_000) }), at(10 * 86_400_000))).toBe("overdue");
        expect(targetMark(ticket("closed", { resolved_at: TARGET }), at(10 * 86_400_000))).toBe("on_time");
        expect(targetMark(ticket("closed", { resolved_at: at(60_000) }), at(10 * 86_400_000))).toBe("overdue");
    });

    test("AC59: rejected and cancelled have no mark, also when past the target", () => {
        expect(targetMark(ticket("rejected"), at(86_400_000))).toBeNull();
        expect(targetMark(ticket("cancelled"), at(86_400_000))).toBeNull();
    });

    test("AB13: a new ticket with no assignee and a closed ticket with no resolve time have no mark", () => {
        expect(targetMark({ status: "new", assigned: false, target_at: null, resolved_at: null }, at(86_400_000))).toBeNull();
        expect(targetMark(ticket("closed"), at(86_400_000))).toBeNull();
    });

    test("AC60: after a reopen the old target applies: in_progress with the old past target is overdue", () => {
        expect(targetMark(ticket("in_progress", { resolved_at: null }), at(5 * 86_400_000))).toBe("overdue");
    });
});

describe("S10 T11: the row close_without_response (AC22, BR1)", () => {
    const waiting = { status: "waiting_requester", assigned: true } as const;

    test("AC22: only a `waiting_requester` assigned ticket allows it, for a worker and for an IT Admin; the end status is `closed`", () => {
        expect(transition("close_without_response", waiting, WORKER)).toBe("closed");
        expect(transition("close_without_response", waiting, ADMIN)).toBe("closed");
        expect(transition("close_without_response", waiting, BOTH)).toBe("closed");
    });

    test("AC22: the 7 statuses give 409 `INVALID_STATUS_TRANSITION` except `waiting_requester`", () => {
        const refusedFor = TICKET_STATUS.filter((status) => {
            try {
                transition("close_without_response", { status, assigned: true }, BOTH);
                return false;
            } catch (error) {
                return (error as { code?: string }).code === "INVALID_STATUS_TRANSITION";
            }
        });
        expect(refusedFor).toEqual(TICKET_STATUS.filter((status) => status !== "waiting_requester"));
        expect(TICKET_STATUS).toHaveLength(7);
    });

    test("the Requester grants and an empty set of grants are refused", () => {
        expect(() => transition("close_without_response", waiting, REQUESTER)).toThrow();
        expect(() => transition("close_without_response", waiting, NONE)).toThrow();
    });

    test("allowedActions lists it for the worker and for an IT Admin on a waiting ticket, also before the close moment", () => {
        expect(allowedActions(waiting, WORKER)).toContain("close_without_response");
        expect(allowedActions(waiting, ADMIN)).toContain("close_without_response");
    });

    test("allowedActions hides it from the Requester, from an IT Staff who is not the assignee, and on other statuses", () => {
        expect(allowedActions(waiting, REQUESTER)).not.toContain("close_without_response");
        expect(allowedActions(waiting, STAFF_NOT_ASSIGNEE)).not.toContain("close_without_response");
        expect(allowedActions({ status: "in_progress", assigned: true }, BOTH)).not.toContain("close_without_response");
        expect(allowedActions({ status: "resolved", assigned: true }, BOTH)).not.toContain("close_without_response");
    });
});

describe("closeOpenFlags (BR24, AC34)", () => {
    const close = new Date("2027-01-18T03:00:00.000Z");
    const waiting = { status: "waiting_requester", no_response_close_at: close, close_allowed_at: null } as const;
    const resolved = { status: "resolved", no_response_close_at: null, close_allowed_at: close } as const;

    test("no_response_close_open is false one minute before the moment and true at the moment", () => {
        expect(closeOpenFlags(waiting, new Date("2027-01-18T02:59:00.000Z"))).toEqual({ no_response_close_open: false, close_open: false });
        expect(closeOpenFlags(waiting, close)).toEqual({ no_response_close_open: true, close_open: false });
    });

    test("close_open is false before `close_allowed_at` and true from it, only while `resolved`", () => {
        expect(closeOpenFlags(resolved, new Date("2027-01-18T02:59:00.000Z"))).toEqual({ no_response_close_open: false, close_open: false });
        expect(closeOpenFlags(resolved, close)).toEqual({ no_response_close_open: false, close_open: true });
        expect(closeOpenFlags({ ...resolved, status: "closed" }, close).close_open).toBe(false);
    });

    test("a waiting ticket without a close moment is never open", () => {
        expect(closeOpenFlags({ ...waiting, no_response_close_at: null }, close).no_response_close_open).toBe(false);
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
