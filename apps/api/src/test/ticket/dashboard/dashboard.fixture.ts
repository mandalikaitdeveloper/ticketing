import { spyOn } from "bun:test";
import type { Category, TicketStatus } from "@prisma/client";
import { Client as PgClient } from "pg";
import { createPerson, insertTicket, seedCategory, staffKeys, type TestPerson } from "../ticket.fixture.js";

/**
 * Fixtures of the dashboard tests: the README table TKT-101 to TKT-108 with Staf S1 to S3, Budi, and Citra
 * (docs/modules/ticket/dashboard/README.md → Acceptance criteria). Every test file passes its own prefix to `seedCast`,
 * and `cleanupTickets(prefix)` of `ticket.fixture.ts` deletes only those rows.
 */

/** A wall-clock time of Asia/Jakarta (UTC+7, no daylight saving time) as the stored UTC `Date`. Input: `2027-01-18T10:00`. */
export const jakarta = (local: string): Date => new Date(`${local}:00+07:00`);

/** `now` of AC5 to AC12: Monday 18 Jan 2027 10:00 Asia/Jakarta. */
export const NOW = jakarta("2027-01-18T10:00");

const NUMBER_BASE = 880_000;
/** The ticket number of the README label `TKT-<label>`. The base keeps the fixtures away from the sequence. */
export const ticketNumber = (label: number): number => NUMBER_BASE + label;

export type Cast = {
    requester: TestPerson;
    s1: TestPerson;
    s2: TestPerson;
    s3: TestPerson;
    /** Holds no IT Staff key at the last login (BR6). */
    budi: TestPerson;
    citra: TestPerson;
    category: Category;
};

export async function seedCast(prefix: string): Promise<Cast> {
    return {
        requester: await createPerson(prefix, "requester", { name: "Rina" }),
        s1: await createPerson(prefix, "s1", { name: "Staf S1", keys: staffKeys }),
        s2: await createPerson(prefix, "s2", { name: "Staf S2", keys: staffKeys }),
        s3: await createPerson(prefix, "s3", { name: "Staf S3", keys: staffKeys }),
        budi: await createPerson(prefix, "budi", { name: "Budi", keys: { requester: true } }),
        citra: await createPerson(prefix, "citra", { name: "Citra", keys: { requester: true } }),
        category: await seedCategory(),
    };
}

/** One fixture ticket, assigned to `assignee`, with the target in Asia/Jakarta time. */
export function insertAssigned(
    cast: Cast, label: number, status: TicketStatus, assignee: TestPerson, target: Date,
    overrides: Parameters<typeof insertTicket>[2] = {},
) {
    return insertTicket(cast.requester, cast.category, {
        number: ticketNumber(label), title: `TKT-${label}`, status, assignee_id: assignee.person.id, target_at: target, ...overrides,
    });
}

/** The eight tickets of the README table. */
export async function seedReadmeTickets(cast: Cast): Promise<void> {
    await insertAssigned(cast, 101, "in_progress", cast.s1, jakarta("2027-01-15T10:00"));
    await insertAssigned(cast, 102, "new", cast.s2, jakarta("2027-01-18T09:00"));
    await insertAssigned(cast, 103, "waiting_requester", cast.s1, jakarta("2027-01-14T10:00"));
    // CHECK tickets_close_after_resolve: the close time is not before the resolve time.
    await insertAssigned(cast, 104, "resolved", cast.s1, jakarta("2027-01-13T10:00"), {
        resolved_at: jakarta("2027-01-13T09:00"), close_allowed_at: jakarta("2027-01-20T09:00"),
    });
    await insertAssigned(cast, 105, "in_progress", cast.s2, jakarta("2027-01-18T10:00"));
    await insertAssigned(cast, 106, "in_progress", cast.s2, jakarta("2027-01-18T10:01"));
    await insertAssigned(cast, 107, "in_progress", cast.budi, jakarta("2027-01-20T10:00"));
    await insertAssigned(cast, 108, "closed", cast.citra, jakarta("2027-01-11T10:00"));
}

/**
 * Records the text of every statement that the pg client sends while the callback runs (N5: one statement per read).
 * It wraps `PgClient.prototype.query`, the lowest layer, so a model call, a raw call, and a transaction all show.
 */
export async function recordStatements<T>(run: () => Promise<T>): Promise<{ result: T; statements: string[] }> {
    const statements: string[] = [];
    const original = PgClient.prototype.query;
    const spy = spyOn(PgClient.prototype, "query").mockImplementation(function (this: PgClient, ...args: unknown[]) {
        const first = args[0];
        statements.push(typeof first === "string" ? first : String((first as { text?: string }).text));
        return (original as (...a: unknown[]) => unknown).apply(this, args);
    } as never);
    try {
        return { result: await run(), statements };
    } finally {
        spy.mockRestore();
    }
}
