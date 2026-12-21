import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { Client } from "pg";
import { env } from "../../config/env.js";
import { resetDatabase } from "../setup.js";

// Run only this path: bun run --cwd apps/api test:migration (L120).
// Proves the table, keys, index, enum values, and the two deferred constraint triggers of migration ticket_helpers on the real migrated tables (L021).
// Every case runs in a transaction that rolls back. The triggers are DEFERRABLE INITIALLY DEFERRED, so a case that checks "at commit" runs
// `SET CONSTRAINTS ALL IMMEDIATE` before the rollback: Postgres then fires the pending checks, as COMMIT does. Only the resetDatabase case commits rows.
const client = new Client({ connectionString: env.DATABASE_URL });

beforeAll(async () => {
    await client.connect();
});
afterAll(async () => {
    await client.end();
});

const NOW = "NOW() AT TIME ZONE 'UTC'";
const HASH = "a".repeat(64);

type Fixture = { rina: string; pic: string; other: string; helper: string; ticket: number };
type PgFailure = { code?: string; constraint?: string };

async function insertPerson(label: string): Promise<string> {
    const id = crypto.randomUUID();
    await client.query(
        `INSERT INTO persons (id, sub, email, name, is_system, last_login_at, created_at, updated_at)
         VALUES ($1, $2, $3, $4, false, ${NOW}, ${NOW}, ${NOW})`,
        [id, `sub-${id}`, `${label}-${id}@test.local`, label],
    );
    return id;
}

/** A ticket with no PIC (status `new`). A case assigns it with `assign` when it needs a PIC. */
async function seedFixture(): Promise<Fixture> {
    const rina = await insertPerson("Rina");
    const pic = await insertPerson("Pic");
    const other = await insertPerson("Other");
    const helper = await insertPerson("Helper");
    const { rows: categories } = await client.query<{ id: string }>("SELECT id FROM categories ORDER BY sort_order LIMIT 1");
    const { rows } = await client.query<{ number: number }>(
        `INSERT INTO tickets (requester_id, category_id, type, title, description, status, idempotency_key, request_hash, created_at, updated_at)
         VALUES ($1, $2, 'incident', 'Printer error', 'The printer does not start.', 'new', $3, $4, ${NOW}, ${NOW})
         RETURNING number`,
        [rina, categories[0]!.id, crypto.randomUUID(), HASH],
    );
    return { rina, pic, other, helper, ticket: rows[0]!.number };
}

/** The CHECK `tickets_assignment_complete` ties the PIC to a priority and a target. */
const assign = (fixture: Fixture, person: string) =>
    client.query(
        `UPDATE tickets SET assignee_id = $1, priority = 'high', target_at = ${NOW} + interval '1 day' WHERE number = $2`,
        [person, fixture.ticket],
    );

const addHelper = (fixture: Fixture, person: string) =>
    client.query("INSERT INTO ticket_helpers (ticket_number, person_id) VALUES ($1, $2)", [fixture.ticket, person]);

/** Fire the deferred checks now, as COMMIT does. */
const atCommit = () => client.query("SET CONSTRAINTS ALL IMMEDIATE");

/** Run `body` in a transaction that always rolls back. Returns the Postgres error of the body, or null. */
async function inRollback(body: (fixture: Fixture) => Promise<unknown>): Promise<PgFailure | null> {
    await client.query("BEGIN");
    try {
        await body(await seedFixture());
        return null;
    } catch (error) {
        const failure = error as PgFailure;
        return { code: failure.code, constraint: failure.constraint };
    } finally {
        await client.query("ROLLBACK");
    }
}

/**
 * Commit `setup`, then run `body` in a new transaction that rolls back, with the deferred checks fired at its end. A trigger event of
 * the setup rows is gone by then, so the case proves one trigger alone, as the service meets it (its helper rows are committed rows).
 * The committed rows go away with `resetDatabase()`.
 */
async function afterCommit(setup: (fixture: Fixture) => Promise<unknown>, body: (fixture: Fixture) => Promise<unknown>): Promise<PgFailure | null> {
    await client.query("BEGIN");
    let fixture: Fixture;
    try {
        fixture = await seedFixture();
        await setup(fixture);
        await client.query("COMMIT");
    } catch (error) {
        await client.query("ROLLBACK");
        throw error;
    }
    await client.query("BEGIN");
    try {
        await body(fixture);
        await atCommit();
        return null;
    } catch (error) {
        const failure = error as PgFailure;
        return { code: failure.code, constraint: failure.constraint };
    } finally {
        await client.query("ROLLBACK");
        await resetDatabase();
    }
}

const check = (constraint: string): PgFailure => ({ code: "23514", constraint });
/**
 * Postgres 16 (CI) reports an ON DELETE RESTRICT refusal as 23503 (foreign_key_violation); a newer server reports
 * 23001 (restrict_violation). Accept both codes and still assert the constraint name (L065).
 */
const RESTRICT_CODES = ["23001", "23503"];
const expectRestrict = (failure: PgFailure | null, constraint: string): void => {
    expect(failure?.constraint).toBe(constraint);
    expect(RESTRICT_CODES).toContain(failure?.code ?? "no error");
};
const unique = (constraint: string): PgFailure => ({ code: "23505", constraint });
const foreignKey = (constraint: string): PgFailure => ({ code: "23503", constraint });

const labels = async (type: string): Promise<string[]> =>
    (await client.query<{ enumlabel: string }>(
        "SELECT e.enumlabel FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid WHERE t.typname = $1 ORDER BY e.enumsortorder",
        [type],
    )).rows.map((row) => row.enumlabel);

describe("ticket helpers migration (ticket_helpers)", () => {
    describe("ticket_helpers_need_pic (N8)", () => {
        it("refuses, at commit, a helper row on a ticket without a PIC", async () => {
            const failure = await inRollback(async (fixture) => {
                await addHelper(fixture, fixture.helper);
                await atCommit();
            });
            expect(failure).toEqual(check("ticket_helpers_need_pic"));
        });

        it("refuses, at commit, a helper row that equals the PIC", async () => {
            const failure = await afterCommit(
                (fixture) => assign(fixture, fixture.pic),
                (fixture) => addHelper(fixture, fixture.pic),
            );
            expect(failure).toEqual(check("ticket_helpers_need_pic"));
        });

        it("accepts a helper row on a ticket with another person as PIC", async () => {
            expect(await inRollback(async (fixture) => {
                await assign(fixture, fixture.pic);
                await addHelper(fixture, fixture.helper);
                await atCommit();
            })).toBeNull();
        });

        it("accepts, at commit, a helper row inserted and deleted in one transaction, with a PIC or without (live row, 20261218160000)", async () => {
            const withoutPic = await inRollback(async (fixture) => {
                await addHelper(fixture, fixture.helper);
                await client.query("DELETE FROM ticket_helpers WHERE ticket_number = $1 AND person_id = $2", [fixture.ticket, fixture.helper]);
                await atCommit();
            });
            // The PIC itself as the short-lived helper: without the live-row guard, the deferred check refuses it at commit
            // (multi-assignee QA Q3, CODE be r2 F1). Another person as helper would pass with or without the guard.
            const withPic = await afterCommit(
                (fixture) => assign(fixture, fixture.pic),
                async (fixture) => {
                    await addHelper(fixture, fixture.pic);
                    await client.query("DELETE FROM ticket_helpers WHERE ticket_number = $1 AND person_id = $2", [fixture.ticket, fixture.pic]);
                },
            );
            expect(withoutPic).toBeNull();
            expect(withPic).toBeNull();
        });

        it("accepts the PIC and the first helper in one transaction, in either order (deferred)", async () => {
            expect(await inRollback(async (fixture) => {
                await addHelper(fixture, fixture.helper);
                await assign(fixture, fixture.pic);
                await atCommit();
            })).toBeNull();
        });
    });

    describe("tickets_pic_not_helper (N8)", () => {
        const withHelper = async (fixture: Fixture) => {
            await assign(fixture, fixture.pic);
            await addHelper(fixture, fixture.helper);
        };

        it("refuses, at commit, an UPDATE of the PIC to a person who stays a helper row", async () => {
            const failure = await afterCommit(withHelper, (fixture) => assign(fixture, fixture.helper));
            expect(failure).toEqual(check("tickets_pic_not_helper"));
        });

        it("refuses, at commit, a PIC set to null while helper rows exist", async () => {
            const failure = await afterCommit(
                withHelper,
                (fixture) => client.query("UPDATE tickets SET assignee_id = NULL, priority = NULL, target_at = NULL WHERE number = $1", [fixture.ticket]),
            );
            expect(failure).toEqual(check("tickets_pic_not_helper"));
        });

        it("accepts, in one transaction, the delete of the helper row and the PIC change to that person", async () => {
            const failure = await afterCommit(withHelper, async (fixture) => {
                await client.query("DELETE FROM ticket_helpers WHERE ticket_number = $1 AND person_id = $2", [fixture.ticket, fixture.helper]);
                await assign(fixture, fixture.helper);
            });
            expect(failure).toBeNull();
        });

        it("accepts the same two statements in the other order (deferred)", async () => {
            const failure = await afterCommit(withHelper, async (fixture) => {
                await assign(fixture, fixture.helper);
                await client.query("DELETE FROM ticket_helpers WHERE ticket_number = $1 AND person_id = $2", [fixture.ticket, fixture.helper]);
            });
            expect(failure).toBeNull();
        });

        it("accepts the PIC change to a person who is not a helper while another helper stays", async () => {
            const failure = await afterCommit(withHelper, (fixture) => assign(fixture, fixture.other));
            expect(failure).toBeNull();
        });
    });

    describe("keys and index", () => {
        it("refuses the same person twice on one ticket (primary key)", async () => {
            const failure = await inRollback(async (fixture) => {
                await assign(fixture, fixture.pic);
                await addHelper(fixture, fixture.helper);
                await addHelper(fixture, fixture.helper);
            });
            expect(failure).toEqual(unique("ticket_helpers_pkey"));
        });

        it("refuses an unknown ticket and an unknown person (foreign keys)", async () => {
            const ticketFailure = await inRollback(async (fixture) => {
                await client.query("INSERT INTO ticket_helpers (ticket_number, person_id) VALUES (2147483000, $1)", [fixture.helper]);
            });
            expect(ticketFailure).toEqual(foreignKey("ticket_helpers_ticket_number_fkey"));
            const personFailure = await inRollback(async (fixture) => {
                await client.query("INSERT INTO ticket_helpers (ticket_number, person_id) VALUES ($1, $2)", [fixture.ticket, crypto.randomUUID()]);
            });
            expect(personFailure).toEqual(foreignKey("ticket_helpers_person_id_fkey"));
        });

        it("restricts the delete of a person who is a helper (data.md → Other decisions)", async () => {
            const failure = await inRollback(async (fixture) => {
                await assign(fixture, fixture.pic);
                await addHelper(fixture, fixture.helper);
                await client.query("DELETE FROM persons WHERE id = $1", [fixture.helper]);
            });
            expectRestrict(failure, "ticket_helpers_person_id_fkey");
        });

        it("has the index on person_id for the worklist and the counts", async () => {
            const { rows } = await client.query<{ indexname: string }>("SELECT indexname FROM pg_indexes WHERE tablename = 'ticket_helpers' ORDER BY indexname");
            expect(rows.map((row) => row.indexname)).toEqual(["ticket_helpers_person_id_idx", "ticket_helpers_pkey"]);
        });
    });

    describe("enums", () => {
        it("adds the two notification types and the helper audience at the end of the lists", async () => {
            const types = await labels("NotificationType");
            expect(types.slice(-3)).toEqual(["ticket_closed_no_response", "ticket_helper_added", "ticket_helper_removed"]);
            expect((await labels("NotificationAudience")).at(-1)).toBe("helper");
        });

        it("accepts a helper notice with a null staff_id (notifications_staff_by_type holds unchanged)", async () => {
            expect(await inRollback(async (fixture) => {
                await client.query(
                    `INSERT INTO notifications (recipient_id, ticket_number, type, audience, staff_id, dedupe_key)
                     VALUES ($1, $2, 'ticket_helper_added'::"NotificationType", 'helper'::"NotificationAudience", NULL, 'ticket_helper_added:1:v2')`,
                    [fixture.helper, fixture.ticket],
                );
            })).toBeNull();
        });
    });

    describe("resetDatabase (L144)", () => {
        it("clears ticket_helpers before tickets and persons", async () => {
            await resetDatabase();
            const fixture = await seedFixture();
            await assign(fixture, fixture.pic);
            await addHelper(fixture, fixture.helper);

            await resetDatabase();

            const { rows } = await client.query<{ total: string }>("SELECT count(*)::text AS total FROM ticket_helpers");
            expect(rows[0]!.total).toBe("0");
        });
    });
});
