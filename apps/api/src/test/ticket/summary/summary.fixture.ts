import { spyOn } from "bun:test";
import type { Category, Ticket } from "@prisma/client";
import { Client as PgClient } from "pg";
import prisma from "../../../config/prisma.js";
import type { SessionActor } from "../../../modules/application/ticket/ticket.utils.js";
import { createCategory, createPerson, insertTicket, presetKeys, sessionOf, type TestPerson } from "../ticket.fixture.js";

/**
 * Fixture C of the S7 README (AC1 to AC23). The counts are global, so the tests of this slice call `resetDatabase()` before each case:
 * the fixture does not depend on a prefix. "Now" is Monday 18 Jan 2027 10:00 Asia/Jakarta, which is 03:00 UTC.
 */
export const NOW_C = new Date(Date.UTC(2027, 0, 18, 3, 0, 0));

/** A Jakarta wall-clock time of January 2027 as a UTC date (Asia/Jakarta is UTC+7, no summer time). */
export const jakarta = (day: number, hour: number, minute = 0): Date => new Date(Date.UTC(2027, 0, day, hour - 7, minute, 0));

/** Fixture R (resolution time): "now" is Wednesday 10 Feb 2027 10:00 Asia/Jakarta. */
export const NOW_R = new Date(Date.UTC(2027, 1, 10, 3, 0, 0));

/** A Jakarta wall-clock time of any month of 2027 (month 1 to 12) as a UTC date. */
export const jakartaAt = (month: number, day: number, hour: number, minute = 0): Date => new Date(Date.UTC(2027, month - 1, day, hour - 7, minute, 0));

/** One history step after the `created` row: the type and the time of the row. Versions run 2, 3, ... in the order given. */
export type HistoryStep = { type: "assigned" | "reassigned" | "info_requested" | "answered" | "resolved" | "reopened" | "closed"; at: Date };

type ResolvedTicketOptions = {
    priority: "high" | "medium" | "low";
    /** The status of the row. Default `resolved`. */
    status?: "resolved" | "closed" | "in_progress";
    /** `resolved_at` of the row. A `closed` row may carry it too (S6). `null` leaves it empty. */
    resolvedAt: Date | null;
    steps: readonly HistoryStep[];
};

/**
 * A ticket with its S6 history, written straight through Prisma so each row carries the time the case needs. `assigned` is the first
 * assignment (S12 ADR 0020 decision 5). A `resolved` or `closed` row needs `resolved_at` and `close_allowed_at` together (CHECK).
 */
export async function insertResolvedTicket(
    owner: TestPerson, staff: TestPerson, category: Category, options: ResolvedTicketOptions,
): Promise<Ticket> {
    const status = options.status ?? "resolved";
    const hasPair = options.resolvedAt !== null;
    const ticket = await insertTicket(owner, category, {
        status,
        assignee_id: staff.person.id,
        priority: options.priority,
        resolved_at: options.resolvedAt ?? undefined,
        close_allowed_at: hasPair && options.resolvedAt ? new Date(options.resolvedAt.getTime() + 5 * 86_400_000) : undefined,
    });
    let version = 1;
    for (const step of options.steps) {
        version += 1;
        await prisma.ticketChange.create({
            data: { ticket_number: ticket.number, type: step.type, version, actor_id: staff.person.id, after: { step: step.type }, created_at: step.at },
        });
    }
    return ticket;
}

export type FixtureC = {
    people: { rina: TestPerson; dani: TestPerson; s1: TestPerson; s2: TestPerson; a1: TestPerson; a2: TestPerson; z: TestPerson; eka: TestPerson };
    categories: Record<"akun" | "aplikasi" | "jaringan" | "perangkat" | "lainnya" | "email" | "printerLama" | "faks", Category>;
    /** The tickets by their label in the README: `tickets["TKT-6"]`. */
    tickets: Record<string, Ticket>;
};

/** The presets each person of fixture C holds. Eka holds the Requester and the IT Staff presets (a union of keys, no derived role). */
export const PRESETS_C: Record<keyof FixtureC["people"], { keys: { requester?: boolean; it_staff?: boolean; it_admin?: boolean }; isSystem: boolean }> = {
    rina: { keys: { requester: true }, isSystem: false },
    dani: { keys: { requester: true }, isSystem: false },
    s1: { keys: { it_staff: true }, isSystem: false },
    s2: { keys: { it_staff: true }, isSystem: false },
    a1: { keys: { it_admin: true }, isSystem: false },
    a2: { keys: { it_admin: true, it_staff: true }, isSystem: false },
    z: { keys: {}, isSystem: true },
    eka: { keys: { requester: true, it_staff: true }, isSystem: false },
};

/** The keys that the token of a person of fixture C carries (the preset keys, never the `is_system` bypass). */
export const keysOfC = (who: keyof FixtureC["people"]): string[] => presetKeys(PRESETS_C[who].keys);

/** The session snapshot of a person of fixture C as the controller reads it: the effective keys (the `is_system` bypass adds the non-actor keys). */
export const sessionOfC = (who: keyof FixtureC["people"]): SessionActor => sessionOf(keysOfC(who), PRESETS_C[who].isSystem);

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
    const make = (label: keyof FixtureC["people"], name: string) =>
        createPerson(prefix, label, { name, keys: PRESETS_C[label].keys, isSystem: PRESETS_C[label].isSystem });
    const people = {
        rina: await make("rina", "Rina"),
        dani: await make("dani", "Dani"),
        s1: await make("s1", "Staf S1"),
        s2: await make("s2", "Staf S2"),
        a1: await make("a1", "A1"),
        a2: await make("a2", "A2"),
        z: await make("z", "Z"),
        eka: await make("eka", "Eka"),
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
