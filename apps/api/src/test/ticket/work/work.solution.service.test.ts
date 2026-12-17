import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import prisma from "../../../config/prisma.js";
import { fileStart } from "../../helpers/scope.js";
const FILE_START = fileStart();
import {
    closeTicket, closeWithoutResponse, reopenTicket, requestInfo, resolveTicket, type WorkSession,
} from "../../../modules/application/ticket/work/work.service.js";
import { installFakeStorage, type FakeStorage } from "../../helpers/fake-storage.js";
import { REQUESTER_SESSION, STAFF_SESSION, cleanupTickets, createPerson, insertTicket, seedCategory, type TestPerson } from "../ticket.fixture.js";

// C4 (work BR16, AC39, A4): the solution block belongs to the current resolution. Prefix `tws-`. Explicit numbers start at 861000.
// A ticket that closes without a response after a refused solution shows no solution. A resolved or normally closed ticket shows it.
const PREFIX = "tws-";
const BASE_NUMBER = 861_000;
const DAY = 86_400_000;

let rina: TestPerson;
let s1: TestPerson;
let category: Awaited<ReturnType<typeof seedCategory>>;
let fake: FakeStorage;

const STAFF: WorkSession = STAFF_SESSION;
const REQUESTER: WorkSession = REQUESTER_SESSION;

beforeEach(async () => {
    fake = installFakeStorage();
    rina = await createPerson(PREFIX, "rina", { name: "Rina", departmentSlug: `${PREFIX}gudang` });
    s1 = await createPerson(PREFIX, "s1", { name: "S1", keys: { it_staff: true } });
    category = await seedCategory();
});
afterEach(async () => {
    fake.restore();
    await prisma.holiday.deleteMany({ where: { name: { startsWith: PREFIX } } });
    await prisma.storageCleanup.deleteMany({ where: { created_at: { gte: FILE_START } } });
    await cleanupTickets(PREFIX);
    await prisma.notification.deleteMany({ where: { ticket_number: { gte: BASE_NUMBER, lt: BASE_NUMBER + 10_000 } } });
    await prisma.ticket.deleteMany({ where: { number: { gte: BASE_NUMBER, lt: BASE_NUMBER + 10_000 } } });
});

const text = (version: number, body: string) => ({ body, version, idempotency_key: crypto.randomUUID() });
const versionOf = async (number: number) => (await prisma.ticket.findUniqueOrThrow({ where: { number } })).version;
const inProgress = (offset: number) =>
    insertTicket(rina, category, { number: BASE_NUMBER + offset, status: "in_progress", assignee_id: s1.person.id, priority: "high", version: 2 });

const resolve = async (number: number, body: string) => resolveTicket(s1.sub, number, text(await versionOf(number), body), [], STAFF);
const reopen = async (number: number) => reopenTicket(rina.sub, number, text(await versionOf(number), "Masih bermasalah"), [], REQUESTER);
const ask = async (number: number) => requestInfo(s1.sub, number, text(await versionOf(number), "Mohon info tambahan"), [], STAFF);

describe("C4: the solution block of the detail", () => {
    test("resolve, reopen, request info, close without response: the stale solution is gone", async () => {
        const ticket = await inProgress(1);
        const resolved = await resolve(ticket.number, "Solusi pertama");
        expect(resolved.solution?.body).toBe("Solusi pertama");
        expect((await reopen(ticket.number)).solution).toBeNull();
        expect((await ask(ticket.number)).solution).toBeNull();

        const closed = await closeWithoutResponse(
            s1.sub, ticket.number, { reason: "Tidak ada jawaban", version: await versionOf(ticket.number) }, STAFF, new Date(Date.now() + 60 * DAY),
        );

        expect(closed.status).toBe("closed");
        expect(closed.solution).toBeNull();
        expect(closed.close_reason).toBe("Tidak ada jawaban");
    });

    test("a resolved ticket shows its solution", async () => {
        const ticket = await inProgress(2);

        const resolved = await resolve(ticket.number, "Solusi tunggal");

        expect(resolved.status).toBe("resolved");
        expect(resolved.solution).toMatchObject({ body: "Solusi tunggal", sender: { name: "S1" } });
    });

    test("a ticket that closes after its grace period still shows the solution (BR16)", async () => {
        const ticket = await inProgress(3);
        await resolve(ticket.number, "Solusi diterima");

        const closed = await closeTicket(s1.sub, ticket.number, { version: await versionOf(ticket.number) }, STAFF, new Date(Date.now() + 30 * DAY));

        expect(closed.status).toBe("closed");
        expect(closed.solution?.body).toBe("Solusi diterima");
    });

    test("resolve, reopen, resolve again: the block shows the newest solution", async () => {
        const ticket = await inProgress(4);
        await resolve(ticket.number, "Solusi pertama");
        await reopen(ticket.number);

        const again = await resolve(ticket.number, "Solusi kedua");

        expect(again.solution?.body).toBe("Solusi kedua");
    });
});
