import { describe, expect, it } from "bun:test";
import { resolveRecipients } from "../../../modules/application/ticket/notification/notification.service.js";
import type { TicketEvent } from "../../../modules/application/ticket/notification/notification.schema.js";

// WB-12: the pure resolver, table-driven over every row of docs/modules/notification/flow.md → Recipient table.
const REQUESTER = "requester-rina";
const ASSIGNEE = "staff-s1";
const OLD_ASSIGNEE = "staff-s2";
const ADMIN_1 = "admin-a1";
const ADMIN_2 = "admin-a2";
const ADMINS = [ADMIN_1, ADMIN_2];
const ACTOR = "actor-someone";

function event(overrides: Partial<TicketEvent> & Pick<TicketEvent, "type">): TicketEvent {
    return {
        ticket_number: 7, version: 3, actor_id: ACTOR, actor_role: "it_admin", requester_id: REQUESTER,
        assignee_id: ASSIGNEE, previous_assignee_id: null, ...overrides,
    };
}
const pairs = (list: ReturnType<typeof resolveRecipients>) => list.map((row) => `${row.recipient_id}:${row.audience}`).sort();

describe("resolveRecipients", () => {
    it.each<[string, TicketEvent, string[]]>([
        ["ticket_created", event({ type: "ticket_created", actor_role: "requester", actor_id: REQUESTER, assignee_id: null }), [`${ADMIN_1}:it_admin`, `${ADMIN_2}:it_admin`]],
        ["ticket_cancelled", event({ type: "ticket_cancelled", actor_role: "requester", actor_id: REQUESTER, assignee_id: null }), [`${ADMIN_1}:it_admin`, `${ADMIN_2}:it_admin`]],
        ["ticket_rejected with an assignee", event({ type: "ticket_rejected" }), [`${REQUESTER}:requester`, `${ASSIGNEE}:assignee`]],
        ["ticket_rejected without an assignee", event({ type: "ticket_rejected", assignee_id: null }), [`${REQUESTER}:requester`]],
        ["ticket_assigned", event({ type: "ticket_assigned" }), [`${REQUESTER}:requester`, `${ASSIGNEE}:assignee`]],
        ["ticket_reassigned", event({ type: "ticket_reassigned", previous_assignee_id: OLD_ASSIGNEE }), [`${REQUESTER}:requester`, `${ASSIGNEE}:assignee`, `${OLD_ASSIGNEE}:previous_assignee`]],
        ["work_started", event({ type: "work_started", actor_role: "it_staff", actor_id: ASSIGNEE }), [`${REQUESTER}:requester`]],
        ["info_requested", event({ type: "info_requested", actor_role: "it_staff", actor_id: ASSIGNEE }), [`${REQUESTER}:requester`]],
        ["requester_replied with an assignee", event({ type: "requester_replied", actor_role: "requester", actor_id: REQUESTER }), [`${ASSIGNEE}:assignee`]],
        ["requester_replied without an assignee", event({ type: "requester_replied", actor_role: "requester", actor_id: REQUESTER, assignee_id: null }), [`${ADMIN_1}:it_admin`, `${ADMIN_2}:it_admin`]],
        ["it_replied by the IT Staff", event({ type: "it_replied", actor_role: "it_staff", actor_id: ASSIGNEE }), [`${REQUESTER}:requester`]],
        ["it_replied by the IT Admin", event({ type: "it_replied", actor_role: "it_admin" }), [`${REQUESTER}:requester`, `${ASSIGNEE}:assignee`]],
        ["ticket_resolved", event({ type: "ticket_resolved", actor_role: "it_staff", actor_id: ASSIGNEE }), [`${REQUESTER}:requester`]],
        ["ticket_reopened", event({ type: "ticket_reopened", actor_role: "requester", actor_id: REQUESTER }), [`${ASSIGNEE}:assignee`, `${ADMIN_1}:it_admin`, `${ADMIN_2}:it_admin`]],
        ["ticket_closed by the IT Staff", event({ type: "ticket_closed", actor_role: "it_staff", actor_id: ASSIGNEE }), [`${REQUESTER}:requester`]],
        ["ticket_closed by the IT Admin", event({ type: "ticket_closed", actor_role: "it_admin" }), [`${REQUESTER}:requester`, `${ASSIGNEE}:assignee`]],
    ])("%s gives the listed recipients", (_label, input, expected) => {
        expect(pairs(resolveRecipients(input, ADMINS))).toEqual([...expected].sort());
    });

    it("removes the actor from every group (BR2, AC20)", () => {
        const input = event({ type: "ticket_assigned", actor_id: ASSIGNEE, actor_role: "it_admin" });
        expect(pairs(resolveRecipients(input, ADMINS))).toEqual([`${REQUESTER}:requester`]);
        const created = event({ type: "ticket_created", actor_role: "requester", actor_id: ADMIN_1, assignee_id: null });
        expect(pairs(resolveRecipients(created, ADMINS))).toEqual([`${ADMIN_2}:it_admin`]);
    });

    it("gives one row with the audience `assignee` to a person in two groups (BR3, AC21)", () => {
        const input = event({ type: "ticket_reopened", actor_role: "requester", actor_id: REQUESTER, assignee_id: ADMIN_1 });
        expect(resolveRecipients(input, ADMINS)).toEqual([
            { recipient_id: ADMIN_1, audience: "assignee" },
            { recipient_id: ADMIN_2, audience: "it_admin" },
        ]);
    });

    it("orders the groups requester, assignee, previous_assignee, it_admin", () => {
        const input = event({ type: "ticket_reassigned", previous_assignee_id: OLD_ASSIGNEE });
        expect(resolveRecipients(input, ADMINS).map((row) => row.audience)).toEqual(["requester", "assignee", "previous_assignee"]);
    });

    it("writes no it_admin row when the IT Admin set is empty", () => {
        const input = event({ type: "ticket_created", actor_role: "requester", actor_id: REQUESTER, assignee_id: null });
        expect(resolveRecipients(input, [])).toEqual([]);
    });

    it("gives the old staff the audience `previous_assignee` (AC6)", () => {
        const input = event({ type: "ticket_reassigned", previous_assignee_id: OLD_ASSIGNEE });
        expect(resolveRecipients(input, ADMINS)).toContainEqual({ recipient_id: OLD_ASSIGNEE, audience: "previous_assignee" });
    });

    it("throws on a type the resolver does not know", () => {
        expect(() => resolveRecipients(event({ type: "target_missed" }), ADMINS)).toThrow();
        expect(() => resolveRecipients({ ...event({ type: "ticket_created" }), type: "nope" } as unknown as TicketEvent, ADMINS)).toThrow();
    });
});
