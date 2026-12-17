import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import prisma from "../../../config/prisma.js";
import { PERMISSIONS } from "../../../lib/permissions.js";
import { notifyTicketEvent } from "../../../modules/application/ticket/notification/notification.service.js";
import type { TicketEvent } from "../../../modules/application/ticket/notification/notification.schema.js";
import { cleanupTickets, createPerson, insertTicket, seedCategory, type TestPerson } from "../ticket.fixture.js";
import { cleanupNotifications } from "./notification.fixture.js";

const P = "ntf-writer-";
let rina: TestPerson, a1: TestPerson, a2: TestPerson, staff: TestPerson, z: TestPerson, nia: TestPerson;
let number: number;

const event = (overrides: Partial<TicketEvent> & Pick<TicketEvent, "type">): TicketEvent => ({
    ticket_number: number, version: 2, actor_id: staff.person.id, actor_role: "it_staff", requester_id: rina.person.id,
    assignee_id: staff.person.id, previous_assignee_id: null, ...overrides,
});
const run = (input: TicketEvent) => prisma.$transaction((tx) => notifyTicketEvent(tx, input));
const rows = () => prisma.notification.findMany({ where: { ticket_number: number }, orderBy: { id: "asc" } });

beforeAll(async () => {
    await cleanupNotifications(P);
    rina = await createPerson(P, "Rina");
    a1 = await createPerson(P, "A1", { keys: { it_admin: true } });
    a2 = await createPerson(P, "A2", { keys: { it_admin: true } });
    staff = await createPerson(P, "S1", { keys: { it_staff: true } });
    // Z is is_system without the key, Nia holds no key row (BR4, AC22). The IT Admin set is the holders of `ticket:assign`.
    z = await createPerson(P, "Z", { isSystem: true, keys: {} });
    nia = await createPerson(P, "Nia", { keys: {} });
    number = (await insertTicket(rina, await seedCategory())).number;
});
afterAll(async () => {
    await cleanupNotifications(P);
});

describe("notifyTicketEvent", () => {
    it("writes one row for each IT Admin on ticket_created and none for persons without the key (BR4, AC22)", async () => {
        await run(event({ type: "ticket_created", version: 1, actor_id: rina.person.id, actor_role: "requester", assignee_id: null }));
        const list = await rows();
        expect(list.map((row) => row.recipient_id).sort()).toEqual([a1.person.id, a2.person.id].sort());
        expect(list.every((row) => row.audience === "it_admin" && row.type === "ticket_created" && row.staff_id === null)).toBe(true);
        expect(list.some((row) => [z.person.id, nia.person.id, rina.person.id, staff.person.id].includes(row.recipient_id))).toBe(false);
    });

    it("refuses priority_dropped and writes no row: that notice needs a priority and only the waiting job writes it (BR23, WB8)", async () => {
        const before = (await rows()).length;
        await expect(run(event({ type: "priority_dropped", version: 9, actor_id: null, actor_role: null }))).rejects.toThrow("priority_dropped");
        expect((await rows()).length).toBe(before);
    });

    it("writes nothing new on a second call with the same event (BR7)", async () => {
        const before = (await rows()).length;
        await run(event({ type: "ticket_created", version: 1, actor_id: rina.person.id, actor_role: "requester", assignee_id: null }));
        expect((await rows()).length).toBe(before);
    });

    it("sets staff_id only for assigned and reassigned, and builds the dedupe key <type>:<number>:v<version>", async () => {
        await run(event({ type: "ticket_assigned", version: 3, actor_id: a1.person.id, actor_role: "it_admin" }));
        const assigned = (await rows()).filter((row) => row.type === "ticket_assigned");
        expect(assigned.map((row) => row.recipient_id).sort()).toEqual([rina.person.id, staff.person.id].sort());
        expect(assigned.every((row) => row.staff_id === staff.person.id && row.dedupe_key === `ticket_assigned:${number}:v3`)).toBe(true);
        await run(event({ type: "work_started", version: 4 }));
        const started = (await rows()).filter((row) => row.type === "work_started");
        expect(started).toHaveLength(1);
        expect(started[0]!.staff_id).toBeNull();
        expect(started[0]!.dedupe_key).toBe(`work_started:${number}:v4`);
    });

    it("runs at most two statements and reads the IT Admin set only for the events that need it (D09)", async () => {
        // A counting facade over the real transaction client: every call still runs against the real database.
        const count = async (input: TicketEvent) => {
            const calls = { person: 0, notification: 0 };
            await prisma.$transaction((tx) => {
                const facade = {
                    person: { findMany: (args: Parameters<typeof tx.person.findMany>[0]) => { calls.person += 1; return tx.person.findMany(args); } },
                    notification: { createMany: (args: Parameters<typeof tx.notification.createMany>[0]) => { calls.notification += 1; return tx.notification.createMany(args); } },
                } as unknown as Parameters<typeof notifyTicketEvent>[0];
                return notifyTicketEvent(facade, input);
            });
            return calls;
        };
        expect(await count(event({ type: "it_replied", version: 6, actor_role: "it_staff" }))).toEqual({ person: 0, notification: 1 });
        expect(await count(event({ type: "ticket_cancelled", version: 7, actor_role: "requester", actor_id: rina.person.id, assignee_id: null }))).toEqual({ person: 1, notification: 1 });
        expect(await count(event({ type: "requester_replied", version: 9, actor_role: "requester", actor_id: rina.person.id }))).toEqual({ person: 0, notification: 1 });
        expect(await count(event({ type: "requester_replied", version: 10, actor_role: "requester", actor_id: rina.person.id, assignee_id: null }))).toEqual({ person: 1, notification: 1 });
    });

    it("AC23 and BR5: the old notifications of an IT Admin stay after ERP removes the key at the next login", async () => {
        await run(event({ type: "ticket_created", version: 20, actor_id: rina.person.id, actor_role: "requester", assignee_id: null }));
        const before = await prisma.notification.count({ where: { recipient_id: a2.person.id } });
        expect(before).toBeGreaterThan(0);
        const assignKey = { person_id: a2.person.id, permission_key: PERMISSIONS.ticketing.ticketAssign };
        await prisma.personPermission.delete({ where: { person_id_permission_key: assignKey } });
        try {
            expect(await prisma.notification.count({ where: { recipient_id: a2.person.id } })).toBe(before);
            await run(event({ type: "ticket_created", version: 21, actor_id: rina.person.id, actor_role: "requester", assignee_id: null }));
            expect(await prisma.notification.count({ where: { recipient_id: a2.person.id } })).toBe(before);
        } finally {
            await prisma.personPermission.create({ data: assignKey });
        }
    });

    it("writes nothing and runs no insert when the actor is the only recipient", async () => {
        const before = (await rows()).length;
        await run(event({ type: "ticket_resolved", version: 11, actor_id: rina.person.id, actor_role: "requester" }));
        expect((await rows()).length).toBe(before);
    });

    it("rolls the caller's transaction back when the insert fails, because it uses the caller's tx (A05)", async () => {
        const before = (await rows()).length;
        await expect(prisma.$transaction(async (tx) => {
            await notifyTicketEvent(tx, event({ type: "work_started", version: 8 }));
            throw new Error("abort");
        })).rejects.toThrow("abort");
        expect((await rows()).length).toBe(before);
    });
});
