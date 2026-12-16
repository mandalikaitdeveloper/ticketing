import { describe, expect, test } from "bun:test";
import { TICKET_LATE_STATUSES, TICKET_STATUS, type TicketStatusDTO } from "@ticketing/shared/enums";
import { targetMark } from "../../../modules/application/ticket/ticket.utils.js";

/**
 * The late rule exists once (ADR 0020 decision 3, BR3, WB-08). The dashboard SQL uses `TICKET_LATE_STATUSES` and "target_at < now".
 * The S6 function `targetMark` states the same rule for one ticket. These tests prove that the two agree (plan N6, T7).
 */

// Monday 18 Jan 2027 10:00 Asia/Jakarta = 03:00 UTC.
const NOW = new Date("2027-01-18T03:00:00.000Z");
const MINUTE = 60_000;

const LATE_STATUSES: readonly TicketStatusDTO[] = TICKET_LATE_STATUSES;
// `resolved` and `closed` compare `resolved_at` with the target: that mark is not a dashboard fact (plan T7).
const LIVE_OR_NEVER_LATE: readonly TicketStatusDTO[] = TICKET_STATUS.filter((status) => status !== "resolved" && status !== "closed");

/** The rule of the dashboard SQL: the status is in the constant and the target is earlier than `now`. */
const sqlLate = (status: TicketStatusDTO, target: Date | null): boolean =>
    LATE_STATUSES.includes(status) && target !== null && target.getTime() < NOW.getTime();

const offsets: { label: string; target: Date | null }[] = [
    { label: "one minute earlier", target: new Date(NOW.getTime() - MINUTE) },
    { label: "equal to now", target: new Date(NOW.getTime()) },
    { label: "one minute later", target: new Date(NOW.getTime() + MINUTE) },
    { label: "null", target: null },
];

describe("targetMark agrees with TICKET_LATE_STATUSES and target_at < now (BR3, WB-08)", () => {
    for (const status of LIVE_OR_NEVER_LATE) {
        for (const assigned of [true, false]) {
            for (const { label, target } of offsets) {
                // A ticket without an assignee has no target (S5 CHECK tickets_assignment_complete), so that row does not exist.
                if (!assigned && target !== null) continue;
                test(`${status}, ${assigned ? "with" : "without"} an assignee, target ${label}`, () => {
                    const mark = targetMark({ status, assigned, target_at: target, resolved_at: null }, NOW);

                    expect(mark === "overdue").toBe(sqlLate(status, target));
                });
            }
        }
    }

    test("a target equal to now is not late (BR3)", () => {
        for (const status of LATE_STATUSES) {
            expect(targetMark({ status, assigned: true, target_at: new Date(NOW.getTime()), resolved_at: null }, NOW)).toBeNull();
        }
    });

    test("every late status gives overdue one minute after the target, and no other live status does", () => {
        const target = new Date(NOW.getTime() - MINUTE);
        const overdue = LIVE_OR_NEVER_LATE.filter(
            (status) => targetMark({ status, assigned: true, target_at: target, resolved_at: null }, NOW) === "overdue",
        );

        expect([...overdue].sort()).toEqual([...LATE_STATUSES].sort());
    });

    test("the late statuses are the S5 open statuses without waiting_requester (BR3)", () => {
        expect([...LATE_STATUSES]).toEqual(["new", "in_progress"]);
        expect(LATE_STATUSES.includes("waiting_requester")).toBe(false);
    });

    test("resolved and closed tickets are outside the dashboard rule", () => {
        for (const status of ["resolved", "closed"] as const) {
            expect(LATE_STATUSES.includes(status)).toBe(false);
        }
    });
});
