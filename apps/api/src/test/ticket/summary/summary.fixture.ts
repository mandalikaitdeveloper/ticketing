import { spyOn } from "bun:test";
import type { Category, Ticket } from "@prisma/client";
import { Client as PgClient } from "pg";
import { deriveRole } from "@ticketing/shared/rbac/roles";
import prisma from "../../../config/prisma.js";
import type { SessionActor } from "../../../modules/application/ticket/ticket.utils.js";
import { createCategory, createPerson, insertTicket, type TestPerson } from "../ticket.fixture.js";

/**
 * Fixture C of the S7 README (AC1 to AC23). The counts are global, so the tests of this slice call `resetDatabase()` before each case:
 * the fixture does not depend on a prefix. "Now" is Monday 18 Jan 2027 10:00 Asia/Jakarta, which is 03:00 UTC.
 */
export const NOW_C = new Date(Date.UTC(2027, 0, 18, 3, 0, 0));

/** A Jakarta wall-clock time of January 2027 as a UTC date (Asia/Jakarta is UTC+7, no summer time). */
export const jakarta = (day: number, hour: number, minute = 0): Date => new Date(Date.UTC(2027, 0, day, hour - 7, minute, 0));

export type FixtureC = {
    people: { rina: TestPerson; dani: TestPerson; s1: TestPerson; s2: TestPerson; a1: TestPerson; a2: TestPerson; z: TestPerson; eka: TestPerson };
    categories: Record<"akun" | "aplikasi" | "jaringan" | "perangkat" | "lainnya" | "email" | "printerLama" | "faks", Category>;
    /** The tickets by their label in the README: `tickets["TKT-6"]`. */
    tickets: Record<string, Ticket>;
};

/** The session snapshot of a person as the controller reads it: the derived role and the real IT Staff key (never the `is_system` bypass). */
export const sessionOf = (who: TestPerson): SessionActor => ({
    role: deriveRole({
        is_system: who.person.is_system,
        holds_requester_key: who.person.holds_requester_key,
        holds_it_staff_key: who.person.holds_it_staff_key,
        holds_it_admin_key: who.person.holds_it_admin_key,
    }),
    holdsItStaffKey: who.person.holds_it_staff_key,
});

/**
 * The "query log" of the plan (D09): the text of every statement that reaches the database while `run` works. The Prisma adapter sends each
 * statement through `pg` `Client.prototype.query`, so one spy sees them all (`spyOn(prisma, ...)` sees none of them).
 * Only the statements that read `tickets` are returned; the person lookup and the transaction commands are not counted.
 */
export async function ticketStatementsOf<T>(run: () => Promise<T>): Promise<{ result: T; statements: string[] }> {
    const spy = spyOn(PgClient.prototype, "query");
    try {
        const result = await run();
        const statements = spy.mock.calls
            .map((call) => {
                const first = call[0] as unknown;
                return typeof first === "string" ? first : ((first as { text?: string } | undefined)?.text ?? "");
            })
            .filter((text) => /(FROM|JOIN)\s+("public"\.)?"?tickets"?\b/i.test(text));
        return { result, statements };
    } finally {
        spy.mockRestore();
    }
}

export async function seedFixtureC(prefix: string): Promise<FixtureC> {
    const people = {
        rina: await createPerson(prefix, "rina", { name: "Rina" }),
        dani: await createPerson(prefix, "dani", { name: "Dani" }),
        s1: await createPerson(prefix, "s1", { name: "Staf S1", keys: { it_staff: true } }),
        s2: await createPerson(prefix, "s2", { name: "Staf S2", keys: { it_staff: true } }),
        a1: await createPerson(prefix, "a1", { name: "A1", keys: { it_admin: true } }),
        a2: await createPerson(prefix, "a2", { name: "A2", keys: { it_admin: true, it_staff: true } }),
        z: await createPerson(prefix, "z", { name: "Z", isSystem: true, keys: {} }),
        eka: await createPerson(prefix, "eka", { name: "Eka", keys: { requester: true, it_staff: true } }),
    };
    const byName = async (name: string): Promise<Category> => prisma.category.findFirstOrThrow({ where: { name } });
    const categories = {
        akun: await byName("Akun dan akses"),
        aplikasi: await byName("Aplikasi"),
        jaringan: await byName("Jaringan"),
        perangkat: await byName("Perangkat kerja"),
        lainnya: await byName("Lainnya"),
        email: await createCategory("Email"),
        printerLama: await createCategory("Printer lama", false),
        faks: await createCategory("Faks", false),
    };

    const { rina, dani, s1, s2, a2 } = people;
    const resolvedBefore = jakarta(8, 10);
    const tickets: Record<string, Ticket> = {};
    const add = async (label: string, owner: TestPerson, category: Category, overrides: Parameters<typeof insertTicket>[2]) => {
        tickets[label] = await insertTicket(owner, category, { title: label, ...overrides });
    };
    await add("TKT-1", rina, categories.jaringan, { status: "new" });
    await add("TKT-2", dani, categories.aplikasi, { status: "new" });
    await add("TKT-3", rina, categories.jaringan, { status: "new", assignee_id: s1.person.id, priority: "high" });
    await add("TKT-4", rina, categories.aplikasi, { status: "in_progress", assignee_id: s1.person.id, priority: "medium" });
    await add("TKT-5", rina, categories.perangkat, { status: "waiting_requester", assignee_id: s1.person.id, priority: "low" });
    await add("TKT-6", rina, categories.jaringan, {
        status: "resolved", assignee_id: s1.person.id, priority: "high", resolved_at: resolvedBefore, close_allowed_at: jakarta(15, 10),
    });
    await add("TKT-7", dani, categories.aplikasi, {
        status: "resolved", assignee_id: s1.person.id, priority: "medium", resolved_at: jakarta(18, 9), close_allowed_at: jakarta(25, 10),
    });
    await add("TKT-8", rina, categories.akun, {
        status: "closed", assignee_id: s1.person.id, priority: "low", resolved_at: jakarta(4, 10), close_allowed_at: jakarta(11, 10),
    });
    await add("TKT-9", dani, categories.aplikasi, { status: "in_progress", assignee_id: s2.person.id, priority: "high" });
    await add("TKT-10", rina, categories.lainnya, { status: "cancelled" });
    await add("TKT-11", dani, categories.jaringan, { status: "rejected" });
    await add("TKT-12", dani, categories.printerLama, { status: "in_progress", assignee_id: a2.person.id, priority: "medium" });
    return { people, categories, tickets };
}
