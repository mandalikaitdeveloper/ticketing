import { afterEach, describe, expect, test } from "bun:test";
import prisma from "../../config/prisma.js";
import { PERMISSIONS, getAllPermissionKeys } from "../../lib/permissions.js";
import { lockLoginOfSub, recordLogin } from "../../lib/person-directory.js";
import { personIdsHolding } from "../../lib/persons-holding.js";
import { lockWaiters, waitUntil } from "../ticket/ticket.fixture.js";
import { listPersons } from "../../modules/application/department/person/person.service.js";
import { startSession, type SessionIdentity } from "../../modules/auth/auth.service.js";

// Fixture prefix `ss-`: cleanup deletes only these rows.
const DEVICE = { ip: "127.0.0.1", userAgent: "bun-test" };

const identity = (overrides: Partial<SessionIdentity> = {}): SessionIdentity => ({
    sub: "ss-sub",
    sid: `ss-sid-${crypto.randomUUID()}`,
    email: "ss@test.local",
    name: "Session Person",
    is_system: false,
    division: "ss-gudang",
    position: "staff",
    permissions: [PERMISSIONS.ticketing.ticketCreate],
    id_token: "test-id-token",
    ...overrides,
});

afterEach(async () => {
    await prisma.ssoSession.deleteMany({ where: { sub: { startsWith: "ss-" } } });
    await prisma.person.deleteMany({ where: { sub: { startsWith: "ss-" } } });
    await prisma.department.deleteMany({ where: { slug: { startsWith: "ss-" } } });
});

const person = (sub: string) => prisma.person.findUnique({ where: { sub }, include: { department: true } });
const keysOf = async (sub: string) =>
    (await prisma.personPermission.findMany({ where: { person: { sub } }, select: { permission_key: true } }))
        .map((row) => row.permission_key)
        .sort();

describe("startSession and the person directory", () => {
    test("a login with a ticket key writes the person, the department, the session, and the first refresh token", async () => {
        const result = await startSession(identity({ sub: "ss-req", permissions: [PERMISSIONS.ticketing.ticketCreate] }), DEVICE);

        expect(result.session.sub).toBe("ss-req");
        expect(await prisma.refreshToken.count({ where: { session_id: result.session.id } })).toBe(1);
        const row = await person("ss-req");
        expect(row).toMatchObject({
            email: "ss@test.local", name: "Session Person", is_system: false, position: "staff",
        });
        expect(row?.department?.slug).toBe("ss-gudang");
        // last_login_at is the start of the session.
        expect(row?.last_login_at.toISOString()).toBe(result.session.started_at.toISOString());
        expect(await keysOf("ss-req")).toEqual([PERMISSIONS.ticketing.ticketCreate]);
    });

    test("BR10: the person keeps one key row for each key of the session", async () => {
        const keys = [PERMISSIONS.ticketing.ticketWork, PERMISSIONS.ticketing.ticketReadAssigned, PERMISSIONS.ticketing.ticketAssign];
        await startSession(identity({ sub: "ss-all", permissions: keys }), DEVICE);

        expect(await keysOf("ss-all")).toEqual([...keys].sort());
    });

    test("AC32: a non-system login without any key gets a session, no person, and no department", async () => {
        const result = await startSession(identity({ sub: "ss-none", permissions: [], division: "ss-stray" }), DEVICE);

        expect(result.session.sub).toBe("ss-none");
        expect(await person("ss-none")).toBeNull();
        expect(await prisma.department.count({ where: { slug: "ss-stray" } })).toBe(0);
    });

    test("AC22: an is_system login without a key gets one person row and no key rows", async () => {
        await startSession(identity({ sub: "ss-sys", is_system: true, permissions: [] }), DEVICE);

        expect(await prisma.person.count({ where: { sub: "ss-sys" } })).toBe(1);
        expect(await person("ss-sys")).toMatchObject({ is_system: true });
        expect(await keysOf("ss-sys")).toEqual([]);
    });

    test("a foundation key still gets a person row with its key row", async () => {
        await startSession(identity({ sub: "ss-log", permissions: [PERMISSIONS.ticketing.activityLogRead] }), DEVICE);

        expect(await person("ss-log")).not.toBeNull();
        expect(await keysOf("ss-log")).toEqual([PERMISSIONS.ticketing.activityLogRead]);
    });

    test("AC13: a later login without the work key deletes its row, so the person is no longer assignable (BR4)", async () => {
        await startSession(identity({ sub: "ss-lose", permissions: [PERMISSIONS.ticketing.ticketWork] }), DEVICE);

        await startSession(identity({ sub: "ss-lose", permissions: [PERMISSIONS.ticketing.activityLogRead] }), DEVICE);

        expect(await keysOf("ss-lose")).toEqual([PERMISSIONS.ticketing.activityLogRead]);
    });

    describe("Q2: a login without a key of an existing person (department BR4)", () => {
        const STAFF = [PERMISSIONS.ticketing.ticketWork, PERMISSIONS.ticketing.ticketReadAssigned];

        test("replaces the key snapshot with the empty set and updates name, email, division, and position", async () => {
            await startSession(identity({ sub: "ss-q2", permissions: STAFF }), DEVICE);

            await startSession(
                identity({ sub: "ss-q2", permissions: [], name: "Renamed", email: "q2new@test.local", division: "ss-other", position: "lead" }),
                DEVICE,
            );

            expect(await keysOf("ss-q2")).toEqual([]);
            const row = await person("ss-q2");
            expect(row).toMatchObject({ name: "Renamed", email: "q2new@test.local", position: "lead" });
            expect(row?.department?.slug).toBe("ss-other");
        });

        test("the person leaves the IT staff list and the holder query (the assign refusal is in ticket.assign.service.test.ts)", async () => {
            await startSession(identity({ sub: "ss-q2b", permissions: STAFF }), DEVICE);
            const id = (await person("ss-q2b"))?.id ?? "";
            await prisma.$transaction(async (tx) => {
                expect(await personIdsHolding(tx, PERMISSIONS.ticketing.ticketWork)).toContain(id);
            });
            expect((await listPersons({ page: 1, take: 20, it_staff: true, search: "Session Person" })).items.map((p) => p.id)).toContain(id);

            await startSession(identity({ sub: "ss-q2b", permissions: [] }), DEVICE);

            await prisma.$transaction(async (tx) => {
                expect(await personIdsHolding(tx, PERMISSIONS.ticketing.ticketWork)).not.toContain(id);
            });
            expect((await listPersons({ page: 1, take: 20, it_staff: true, search: "Session Person" })).items.map((p) => p.id)).not.toContain(id);
        });

        test("a keyless login waits for the held login lock of its sub, sees the row of the keyed first login, and empties its keys", async () => {
            let release!: () => void;
            const released = new Promise<void>((resolve) => { release = resolve; });
            let taken!: () => void;
            const lockTaken = new Promise<void>((resolve) => { taken = resolve; });
            // The keyed first login: it holds the login lock, inserts the person, and has not committed yet.
            const holder = prisma.$transaction(async (tx) => {
                await lockLoginOfSub(tx, "ss-q2race");
                await recordLogin(tx, {
                    sub: "ss-q2race", email: "ss@test.local", name: "Session Person", is_system: false, division: null, position: null,
                    keys: STAFF, started_at: new Date(Date.now() - 1000),
                });
                taken();
                await released;
            }, { timeout: 20_000 });
            await lockTaken;

            const keyless = startSession(identity({ sub: "ss-q2race", permissions: [] }), DEVICE);
            await waitUntil(async () => (await lockWaiters()) >= 1);
            release();
            await holder;
            await keyless;

            expect(await person("ss-q2race")).not.toBeNull();
            expect(await keysOf("ss-q2race")).toEqual([]);
        });

        test("a first login without a key still writes no row (AC32)", async () => {
            await startSession(identity({ sub: "ss-q2c", permissions: [], division: "ss-q2c-div" }), DEVICE);

            expect(await person("ss-q2c")).toBeNull();
            expect(await prisma.department.count({ where: { slug: "ss-q2c-div" } })).toBe(0);
        });
    });

    test("N4: a session with all 32 registry keys makes an access token under 4 KB", async () => {
        const all = getAllPermissionKeys();
        expect(all.length).toBe(32);

        const result = await startSession(identity({ sub: "ss-big", permissions: all }), DEVICE);

        expect(Buffer.byteLength(result.accessToken)).toBeLessThan(4096);
        expect(await keysOf("ss-big")).toEqual([...all].sort());
    });

    test("a null division gives a person without a department and creates no department", async () => {
        const before = await prisma.department.count();

        await startSession(identity({ sub: "ss-nodiv", division: null }), DEVICE);

        expect((await person("ss-nodiv"))?.department_id).toBeNull();
        expect(await prisma.department.count()).toBe(before);
    });

    test("a failing person write rolls back the department, the session, and the refresh token", async () => {
        // The CHECK persons_name_not_blank refuses the name, after the department upsert ran in the same transaction.
        await expect(startSession(identity({ sub: "ss-fail", name: "   ", division: "ss-rollback" }), DEVICE)).rejects.toThrow();

        expect(await prisma.department.count({ where: { slug: "ss-rollback" } })).toBe(0);
        expect(await prisma.person.count({ where: { sub: "ss-fail" } })).toBe(0);
        expect(await prisma.ssoSession.count({ where: { sub: "ss-fail" } })).toBe(0);
        expect(await prisma.refreshToken.count({ where: { session: { sub: "ss-fail" } } })).toBe(0);
    });
});
