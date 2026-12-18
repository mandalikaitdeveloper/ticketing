import type { NotificationTypeDTO } from "@ticketing/shared";
import prisma from "../../../config/prisma.js";
import { PERMISSIONS } from "../../../lib/permissions.js";
import { createSessionToken } from "../../helpers/session.js";
import { cleanupTickets, createPerson, presetKeys, type TestPerson } from "../ticket.fixture.js";

/** Delete the rows of one test file: the notifications of its persons and tickets first (RESTRICT FKs, L144), then the ticket fixtures. */
export async function cleanupNotifications(prefix: string): Promise<void> {
    await clearNotificationRows(prefix);
    await cleanupTickets(prefix);
}

/** The rows that restrict a ticket or a person, for a test that keeps its persons between cases. */
export async function clearNotificationRows(prefix: string): Promise<void> {
    const persons = await prisma.person.findMany({ where: { sub: { startsWith: prefix } }, select: { id: true } });
    const ids = persons.map((person) => person.id);
    await prisma.notification.deleteMany({
        where: { OR: [{ recipient_id: { in: ids } }, { staff_id: { in: ids } }, { ticket: { requester_id: { in: ids } } }] },
    });
}

/** Delete the tickets of a prefix and what restricts them, but keep the persons and the sessions (between the cases of a route test). */
export async function clearTicketsOnly(prefix: string): Promise<void> {
    await clearNotificationRows(prefix);
    const ofPrefix = { ticket: { requester: { sub: { startsWith: prefix } } } };
    await prisma.loggingActivity.deleteMany({ where: { email: { startsWith: prefix } } });
    await prisma.ticketAttachmentLink.deleteMany({ where: { attachment: ofPrefix } });
    await prisma.ticketAttachment.deleteMany({ where: ofPrefix });
    await prisma.ticketReply.deleteMany({ where: ofPrefix });
    await prisma.ticketChange.deleteMany({ where: ofPrefix });
    await prisma.ticketHelper.deleteMany({ where: ofPrefix });
    await prisma.ticket.deleteMany({ where: { requester: { sub: { startsWith: prefix } } } });
}

/**
 * The cast of the notification tests (README → ASSUMPTION rows, plan N11): Rina and Dani (Requester), A1 and A2 (IT Admin),
 * S1 and S2 (IT Staff), A3 (IT Admin and IT Staff), Z (`is_system`, no key), Nia (no key and no login token), Oki (no ticket key).
 * The IT Admin recipients are the holders of `ticketing:ticket:assign` (rbac BR12): A1, A2, and A3.
 * Every person has a person row; every login account has a session token.
 */
export type NotificationWorld = {
    rina: TestPerson; dani: TestPerson; a1: TestPerson; a2: TestPerson; a3: TestPerson; s1: TestPerson; s2: TestPerson;
    z: TestPerson; nia: TestPerson; oki: TestPerson;
    tokens: { rina: string; dani: string; a1: string; a2: string; a3: string; s1: string; s2: string; z: string; oki: string; ghost: string };
};

export async function createNotificationWorld(prefix: string): Promise<NotificationWorld> {
    const token = async (person: TestPerson, permissions: string[], isSystem = false) =>
        (await createSessionToken({ sub: person.sub, email: person.person.email, name: person.person.name, permissions, is_system: isSystem })).accessToken;
    const rina = await createPerson(prefix, "rina", { name: "Rina", departmentSlug: `${prefix}gudang` });
    const dani = await createPerson(prefix, "dani", { name: "Dani", departmentSlug: `${prefix}gudang` });
    const a1 = await createPerson(prefix, "a1", { name: "Admin Satu", keys: { it_admin: true } });
    const a2 = await createPerson(prefix, "a2", { name: "Admin Dua", keys: { it_admin: true } });
    const a3 = await createPerson(prefix, "a3", { name: "Admin Tiga", keys: { it_admin: true, it_staff: true } });
    const s1 = await createPerson(prefix, "s1", { name: "Staf Satu", keys: { it_staff: true } });
    const s2 = await createPerson(prefix, "s2", { name: "Staf Dua", keys: { it_staff: true } });
    const z = await createPerson(prefix, "z", { name: "Z", isSystem: true, keys: {} });
    // Nia never logs in, so her person row holds no key (AC22: the IT Admin set reads the holders of `ticketing:ticket:assign`).
    const nia = await createPerson(prefix, "nia", { name: "Nia", keys: {} });
    const oki = await createPerson(prefix, "oki", { name: "Oki", keys: {} });
    const ghostSub = `${prefix}ghost-sub`;
    return {
        rina, dani, a1, a2, a3, s1, s2, z, nia, oki,
        tokens: {
            rina: await token(rina, presetKeys({ requester: true })),
            dani: await token(dani, presetKeys({ requester: true })),
            a1: await token(a1, presetKeys({ it_admin: true })),
            a2: await token(a2, presetKeys({ it_admin: true })),
            a3: await token(a3, presetKeys({ it_admin: true, it_staff: true })),
            s1: await token(s1, presetKeys({ it_staff: true })),
            s2: await token(s2, presetKeys({ it_staff: true })),
            z: await token(z, [], true),
            oki: await token(oki, [PERMISSIONS.ticketing.activityLogRead]),
            // The Requester keys with no person row.
            ghost: (await createSessionToken({ sub: ghostSub, email: `${ghostSub}@test.local`, permissions: presetKeys({ requester: true }) })).accessToken,
        },
    };
}

/**
 * Force a failure of every `notifications` insert while `run` works (plan N6, T04: no Prisma mock). A temporary BEFORE INSERT
 * trigger raises an exception. The tests run serial and on the `_test` database only. The `finally` drops it.
 */
export async function withFailingNotificationInsert<T>(run: () => Promise<T>): Promise<T> {
    await prisma.$executeRaw`
        CREATE OR REPLACE FUNCTION notification_test_fail_insert() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN RAISE EXCEPTION 'forced notifications failure'; END $$`;
    await prisma.$executeRaw`
        CREATE TRIGGER notification_test_fail_insert BEFORE INSERT ON notifications
        FOR EACH ROW EXECUTE FUNCTION notification_test_fail_insert()`;
    try {
        return await run();
    } finally {
        await prisma.$executeRaw`DROP TRIGGER IF EXISTS notification_test_fail_insert ON notifications`;
        await prisma.$executeRaw`DROP FUNCTION IF EXISTS notification_test_fail_insert()`;
    }
}

/** `recipient label → audience` of the rows of one ticket and type, in a readable form for `toEqual`. */
export async function recipientsOf(number: number, type: NotificationTypeDTO, world: NotificationWorld): Promise<Record<string, string>> {
    const names = new Map<string, string>();
    const { tokens: _tokens, ...people } = world;
    for (const [label, person] of Object.entries(people)) names.set(person.person.id, label);
    const rows = await prisma.notification.findMany({ where: { ticket_number: number, type }, orderBy: { id: "asc" } });
    return Object.fromEntries(rows.map((row) => [names.get(row.recipient_id) ?? row.recipient_id, row.audience]));
}
