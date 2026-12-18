import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import { Client as PgClient } from "pg";
import prisma from "../../../config/prisma.js";
import { PERMISSIONS } from "../../../lib/permissions.js";
import { startSession } from "../../../modules/auth/auth.service.js";
import { endSessionsByLogoutToken } from "../../../modules/auth/sso/sso.service.js";
import { listPersons } from "../../../modules/application/department/person/person.service.js";
import { ResponsePersonSchema } from "../../../modules/application/department/person/person.schema.js";
import { useFakeProvider } from "../../auth/sso/helpers.js";

// Fixture prefix `psv-`: cleanup deletes only these rows. Every query filters on `search: "psv-"` (names and emails carry it).
type Query = Parameters<typeof listPersons>[0];
const query = (overrides: Partial<Query> = {}): Query => ({ page: 1, take: 20, it_staff: false, search: "psv-", ...overrides });

// `staff` holds the work key (BR7 of rbac BR10); `admin` holds the assign key; `requester` holds the create key.
type Flags = { requester?: boolean; staff?: boolean; admin?: boolean };
const keysOfFlags = (flags: Flags = {}): string[] => [
    ...(flags.requester ? [PERMISSIONS.ticketing.ticketCreate] : []),
    ...(flags.staff ? [PERMISSIONS.ticketing.ticketWork] : []),
    ...(flags.admin ? [PERMISSIONS.ticketing.ticketAssign] : []),
];
const makePerson = (key: string, options: { department?: string | null; flags?: Flags; is_system?: boolean; lastLogin?: string; name?: string } = {}) =>
    prisma.person.create({
        data: {
            sub: `psv-sub-${key}`,
            email: `psv-${key}@test.local`,
            name: options.name ?? `psv-${key}`,
            is_system: options.is_system ?? false,
            department_id: options.department ?? null,
            position: "staff",
            last_login_at: new Date(options.lastLogin ?? "2026-12-01T08:00:00.000Z"),
            permissions: { create: keysOfFlags(options.flags).map((permission_key) => ({ permission_key })) },
        },
    });

let deptGudang: string;
let deptFinance: string;

beforeEach(async () => {
    deptGudang = (await prisma.department.create({ data: { slug: "psv-gudang", display_name: "Gudang" } })).id;
    deptFinance = (await prisma.department.create({ data: { slug: "psv-finance" } })).id;
});

afterEach(async () => {
    await prisma.ticketHelper.deleteMany({ where: { ticket: { requester: { sub: { startsWith: "psv-sub-" } } } } });
    await prisma.ticket.deleteMany({ where: { requester: { sub: { startsWith: "psv-sub-" } } } });
    await prisma.ssoSession.deleteMany({ where: { sub: { startsWith: "psv-sub-" } } });
    await prisma.person.deleteMany({ where: { sub: { startsWith: "psv-sub-" } } });
    await prisma.department.deleteMany({ where: { slug: { startsWith: "psv-" } } });
});

const names = (result: Awaited<ReturnType<typeof listPersons>>) => result.items.map((item) => item.name);

describe("listPersons", () => {
    test("AC10: a person that never logged in is not listed; after the first login with the work key the person is", async () => {
        expect(names(await listPersons(query({ it_staff: true })))).toEqual([]);

        await startSession({
            sub: "psv-sub-s3", sid: `psv-sid-${crypto.randomUUID()}`, email: "psv-s3@test.local", name: "psv-s3", is_system: false,
            division: "psv-gudang", position: "staff", permissions: [PERMISSIONS.ticketing.ticketWork], id_token: "t",
        }, { ip: "127.0.0.1", userAgent: "bun-test" });

        expect(names(await listPersons(query({ it_staff: true })))).toEqual(["psv-s3"]);
    });

    test("AC11: a person that lost the work key is not in the IT Staff list but stays in the full list", async () => {
        await makePerson("s1", { flags: { requester: true, staff: false } });
        await makePerson("s2", { flags: { staff: true } });

        expect(names(await listPersons(query({ it_staff: true })))).toEqual(["psv-s2"]);
        expect(names(await listPersons(query()))).toEqual(["psv-s1", "psv-s2"]);
    });

    test("A1: an IT Admin that also holds the work key is listed in the IT Staff list", async () => {
        await makePerson("a1", { flags: { admin: true, staff: true } });
        await makePerson("a2", { flags: { admin: true } });

        const result = await listPersons(query({ it_staff: true }));

        expect(names(result)).toEqual(["psv-a1"]);
    });

    test("an is_system account with no key row is not in the IT Staff list (the bypass is not a key)", async () => {
        await makePerson("z", { is_system: true });

        expect(names(await listPersons(query({ it_staff: true })))).toEqual([]);
        expect(names(await listPersons(query()))).toEqual(["psv-z"]);
    });

    test("AC15: the item names the department by slug and display name", async () => {
        await makePerson("dewi", { department: deptFinance, flags: { requester: true } });
        await makePerson("rina", { department: deptGudang, flags: { requester: true } });

        const result = await listPersons(query());

        expect(result.items.find((item) => item.name === "psv-dewi")?.department).toEqual({ slug: "psv-finance", display_name: null });
        expect(result.items.find((item) => item.name === "psv-rina")?.department).toEqual({ slug: "psv-gudang", display_name: "Gudang" });
    });

    test("AC16: a person without a division has no department", async () => {
        await makePerson("gita", { department: null, flags: { requester: true } });

        expect((await listPersons(query())).items[0]?.department).toBeNull();
    });

    test("filters by the department slug", async () => {
        await makePerson("g1", { department: deptGudang });
        await makePerson("f1", { department: deptFinance });

        expect(names(await listPersons(query({ department: "psv-gudang" })))).toEqual(["psv-g1"]);
        expect(names(await listPersons(query({ department: "psv-unknown" })))).toEqual([]);
    });

    test("search matches the name and the email, without regard to case", async () => {
        await makePerson("budi", { name: "psv-Budi Santoso" });
        await makePerson("citra");

        expect(names(await listPersons(query({ search: "PSV-BUDI SAN" })))).toEqual(["psv-Budi Santoso"]);
        expect(names(await listPersons(query({ search: "psv-citra@test" })))).toEqual(["psv-citra"]);
    });

    test("an item has no sub, no role, and no permission list (H04, rbac BR1)", async () => {
        await makePerson("p1", { department: deptGudang, flags: { staff: true } });

        const [item] = (await listPersons(query())).items;

        expect(Object.keys(item!).sort()).toEqual(["department", "email", "id", "last_login_at", "name", "open_tickets", "position"]);
        expect(ResponsePersonSchema.safeParse(item).success).toBe(true);
    });

    test("AC21: each row shows its own date of last login", async () => {
        await makePerson("early", { flags: { staff: true }, lastLogin: "2026-12-01T08:00:00.000Z" });
        await makePerson("late", { flags: { staff: true }, lastLogin: "2026-12-10T08:00:00.000Z" });

        const items = (await listPersons(query({ it_staff: true }))).items;

        expect(items.map((item) => [item.name, item.last_login_at.toISOString()])).toEqual([
            ["psv-early", "2026-12-01T08:00:00.000Z"],
            ["psv-late", "2026-12-10T08:00:00.000Z"],
        ]);
    });

    test("orders by name, then id, and pages the fixed order with the right total", async () => {
        for (const key of ["d", "a", "c", "b"]) await makePerson(key);

        const second = await listPersons(query({ page: 2, take: 3 }));

        expect(names(await listPersons(query()))).toEqual(["psv-a", "psv-b", "psv-c", "psv-d"]);
        expect(names(second)).toEqual(["psv-d"]);
        expect(second).toMatchObject({ total: 4, page: 2, take: 3 });
    });

    test("AC19: a back-channel logout leaves the person row unchanged", async () => {
        const provider = await useFakeProvider();
        const sid = `psv-sid-${crypto.randomUUID()}`;
        await startSession({
            sub: "psv-sub-bc", sid, email: "psv-bc@test.local", name: "psv-bc", is_system: false,
            division: "psv-gudang", position: "staff", permissions: [PERMISSIONS.ticketing.ticketWork], id_token: "t",
        }, { ip: "127.0.0.1", userAgent: "bun-test" });
        const before = await prisma.person.findUniqueOrThrow({ where: { sub: "psv-sub-bc" } });

        const token = await provider.sign({
            jti: crypto.randomUUID(), sub: "psv-sub-bc", sid, events: { "http://schemas.openid.net/event/backchannel-logout": {} },
        });
        await endSessionsByLogoutToken(token);

        expect(await prisma.person.findUniqueOrThrow({ where: { sub: "psv-sub-bc" } })).toEqual(before);
        expect(names(await listPersons(query({ it_staff: true })))).toEqual(["psv-bc"]);
    });

    test("12 rows cost a fixed number of SQL statements: list, count, and one grouped ticket count (no N+1)", async () => {
        for (let i = 0; i < 12; i++) await makePerson(`m${i}`, { department: deptGudang, flags: { staff: true } });
        const statements: string[] = [];
        const original = PgClient.prototype.query;
        const spy = spyOn(PgClient.prototype, "query").mockImplementation(function (this: PgClient, ...args: unknown[]) {
            const first = args[0];
            statements.push(typeof first === "string" ? first : String((first as { text?: string }).text));
            return (original as (...a: unknown[]) => unknown).apply(this, args);
        } as never);

        try {
            const result = await listPersons(query({ it_staff: true }));

            expect(result.items).toHaveLength(12);
            expect(statements.filter((sql) => /FROM "public"\."persons"/.test(sql))).toHaveLength(2); // findMany + count
            // One statement counts the PIC pairs and the helper pairs of the page (ADR 0025): it names both tables, once.
            expect(statements.filter((sql) => /FROM tickets t[\s\S]*FROM ticket_helpers h JOIN tickets t/.test(sql))).toHaveLength(1);
            // The department comes with the page, by a join or by one batched query, never one query per row.
            expect(statements.filter((sql) => /FROM "public"\."departments"/.test(sql)).length).toBeLessThanOrEqual(1);
            expect(statements).toHaveLength(4); // persons, count, departments (batched), grouped tickets
        } finally {
            spy.mockRestore();
        }
    });
});

describe("listPersons open_tickets (A7)", () => {
    test("counts the tickets of the assignee in an open status, and no other", async () => {
        const requester = await makePerson("req", { flags: { requester: true } });
        const staff = await makePerson("staff", { flags: { staff: true } });
        await makePerson("idle", { flags: { staff: true } });
        const category = await prisma.category.findFirstOrThrow({ orderBy: { sort_order: "asc" } });
        const base = {
            requester_id: requester.id, category_id: category.id, type: "incident" as const, title: "psv ticket", description: "psv description",
            request_hash: "a".repeat(64),
        };
        const assigned = { assignee_id: staff.id, priority: "high" as const, target_at: new Date("2026-12-31T00:00:00.000Z") };
        const statuses = ["new", "in_progress", "waiting_requester"] as const;
        for (const status of statuses) {
            await prisma.ticket.create({ data: { ...base, ...assigned, status, idempotency_key: crypto.randomUUID(), ...(status === "waiting_requester" ? { waiting_since: new Date(), wait_priority_dropped: false } : {}) } });
        }
        await prisma.ticket.create({
            data: { ...base, ...assigned, status: "resolved", resolved_at: new Date(), close_allowed_at: new Date(Date.now() + 86_400_000), idempotency_key: crypto.randomUUID() },
        });
        await prisma.ticket.create({ data: { ...base, status: "new", idempotency_key: crypto.randomUUID() } });

        const result = await listPersons(query());

        const counts = Object.fromEntries(result.items.map((item) => [item.name, item.open_tickets]));
        expect(counts).toEqual({ "psv-req": 0, "psv-staff": 3, "psv-idle": 0 });
    });

    test("AC104: counts the open tickets of a PIC and of a helper, each ticket once, and not the closed ones", async () => {
        const requester = await makePerson("req", { flags: { requester: true } });
        const pic = await makePerson("pic", { flags: { staff: true } });
        const helper = await makePerson("helper", { flags: { staff: true } });
        const former = await makePerson("former", { flags: { requester: true } });
        const category = await prisma.category.findFirstOrThrow({ orderBy: { sort_order: "asc" } });
        const base = {
            requester_id: requester.id, category_id: category.id, type: "incident" as const, title: "psv ticket", description: "psv description",
            request_hash: "a".repeat(64), assignee_id: pic.id, priority: "high" as const, target_at: new Date("2026-12-31T00:00:00.000Z"),
        };
        const make = (status: "new" | "in_progress" | "waiting_requester" | "closed", extra: object = {}) =>
            prisma.ticket.create({
                data: {
                    ...base, status, idempotency_key: crypto.randomUUID(),
                    ...(status === "waiting_requester" ? { waiting_since: new Date() } : {}),
                    ...(status === "closed" ? { resolved_at: new Date(), close_allowed_at: new Date(Date.now() + 86_400_000) } : {}),
                    ...extra,
                },
            });
        const open = await make("in_progress");
        const waiting = await make("waiting_requester");
        const closed = await make("closed");
        await prisma.ticketHelper.createMany({ data: [
            { ticket_number: open.number, person_id: helper.id },
            { ticket_number: waiting.number, person_id: helper.id },
            { ticket_number: closed.number, person_id: helper.id },
            { ticket_number: open.number, person_id: former.id },
        ] });

        const result = await listPersons(query());

        const counts = Object.fromEntries(result.items.map((item) => [item.name, item.open_tickets]));
        expect(counts).toEqual({ "psv-req": 0, "psv-pic": 2, "psv-helper": 2, "psv-former": 1 });
    });

    test("is 0 for a person with no ticket", async () => {
        await makePerson("none", { flags: { staff: true } });

        const result = await listPersons(query({ it_staff: true }));

        expect(result.items.map((item) => item.open_tickets)).toEqual([0]);
    });

    test("AC70: an is_system account with no IT Staff key is not in the list it_staff=true", async () => {
        await makePerson("z", { is_system: true });
        await makePerson("s1", { flags: { staff: true } });

        const result = await listPersons(query({ it_staff: true }));

        expect(names(result)).toEqual(["psv-s1"]);
    });
});
