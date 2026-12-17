import { afterEach, describe, expect, test } from "bun:test";
import prisma from "../../config/prisma.js";
import { recordLogin, type PersonLoginValues } from "../../lib/person-directory.js";

// Fixture prefix `dir-`: cleanup deletes only these rows.
const SUB = "dir-sub";

const values = (overrides: Partial<PersonLoginValues> = {}): PersonLoginValues => ({
    sub: `${SUB}-a`,
    email: "a@test.local",
    name: "Person A",
    is_system: false,
    division: "dir-gudang",
    position: "staff",
    keys: ["ticketing:ticket:create", "ticketing:ticket:read-own"],
    started_at: new Date("2026-12-01T08:00:00.000Z"),
    ...overrides,
});

const keysOf = async (sub: string) =>
    (await prisma.personPermission.findMany({ where: { person: { sub } }, select: { permission_key: true } }))
        .map((row) => row.permission_key)
        .sort();

const login = (input: PersonLoginValues) => prisma.$transaction((tx) => recordLogin(tx, input));

afterEach(async () => {
    await prisma.person.deleteMany({ where: { sub: { startsWith: SUB } } });
    await prisma.department.deleteMany({ where: { slug: { startsWith: "dir-" } } });
});

const findPerson = (sub: string) => prisma.person.findUnique({ where: { sub }, include: { department: true } });

describe("recordLogin", () => {
    test("AC8: the same sub keeps one row and follows the new division", async () => {
        await login(values({ sub: `${SUB}-dewi`, division: "dir-gudang" }));
        await login(values({ sub: `${SUB}-dewi`, division: "dir-finance", started_at: new Date("2026-12-10T08:00:00.000Z") }));

        expect(await prisma.person.count({ where: { sub: `${SUB}-dewi` } })).toBe(1);
        expect((await findPerson(`${SUB}-dewi`))?.department?.slug).toBe("dir-finance");
    });

    test("AC9: the same sub keeps one row and takes the new email", async () => {
        await login(values({ email: "a@x.id" }));
        await login(values({ email: "b@x.id", started_at: new Date("2026-12-02T08:00:00.000Z") }));

        expect(await prisma.person.count({ where: { sub: `${SUB}-a` } })).toBe(1);
        expect((await findPerson(`${SUB}-a`))?.email).toBe("b@x.id");
    });

    test("AC11: a later login without the work key deletes its row and updates the name and position", async () => {
        await login(values({ keys: ["ticketing:ticket:create", "ticketing:ticket:work"] }));
        await login(values({ name: "Renamed", position: "lead", keys: ["ticketing:ticket:create"], started_at: new Date("2026-12-05T08:00:00.000Z") }));

        const person = await findPerson(`${SUB}-a`);
        expect(person).toMatchObject({ name: "Renamed", position: "lead" });
        expect(await keysOf(`${SUB}-a`)).toEqual(["ticketing:ticket:create"]);
        expect(person?.last_login_at.toISOString()).toBe("2026-12-05T08:00:00.000Z");
    });

    test("BR10: the login writes one row for each registry key", async () => {
        await login(values({ keys: ["ticketing:ticket:work", "ticketing:ticket:assign", "ticketing:ticket:work"] }));

        expect(await keysOf(`${SUB}-a`)).toEqual(["ticketing:ticket:assign", "ticketing:ticket:work"]);
    });

    test("AB6: a key that the registry lacks is not stored (an old role key, a typo)", async () => {
        await login(values({ keys: ["ticketing:role:it-admin", "ticketing:ticket:mystery", "ticketing:ticket:create"] }));

        expect(await keysOf(`${SUB}-a`)).toEqual(["ticketing:ticket:create"]);
    });

    test("AB5: an older login does not replace the keys of a newer login", async () => {
        await login(values({ keys: ["ticketing:ticket:assign"], started_at: new Date("2026-12-10T08:00:00.000Z") }));

        await login(values({ keys: ["ticketing:ticket:work"], started_at: new Date("2026-12-01T08:00:00.000Z") }));

        expect(await keysOf(`${SUB}-a`)).toEqual(["ticketing:ticket:assign"]);
    });

    test("parallel logins of one sub leave one consistent key set and no error", async () => {
        const results = await Promise.allSettled([
            login(values({ keys: ["ticketing:ticket:work"] })),
            login(values({ keys: ["ticketing:ticket:work"] })),
            login(values({ keys: ["ticketing:ticket:work"] })),
        ]);

        expect(results.map((result) => result.status)).toEqual(["fulfilled", "fulfilled", "fulfilled"]);
        expect(await keysOf(`${SUB}-a`)).toEqual(["ticketing:ticket:work"]);
    });

    test("AC12: three persons in two divisions make two departments", async () => {
        await login(values({ sub: `${SUB}-rina`, division: "dir-gudang" }));
        await login(values({ sub: `${SUB}-dani`, division: "dir-gudang" }));
        await login(values({ sub: `${SUB}-tono`, division: "dir-finance" }));

        const departments = await prisma.department.findMany({ where: { slug: { startsWith: "dir-" } }, orderBy: { slug: "asc" } });
        expect(departments.map((department) => department.slug)).toEqual(["dir-finance", "dir-gudang"]);
        expect(departments.every((department) => department.display_name === null)).toBe(true);
    });

    test("AC12: a later login keeps the display name that the IT Admin set", async () => {
        await login(values());
        await prisma.department.update({ where: { slug: "dir-gudang" }, data: { display_name: "Gudang" } });

        await login(values({ started_at: new Date("2026-12-03T08:00:00.000Z") }));

        expect((await prisma.department.findUnique({ where: { slug: "dir-gudang" } }))?.display_name).toBe("Gudang");
    });

    test("AC15: the person belongs to the department of the last login", async () => {
        await login(values({ division: "dir-finance" }));

        expect((await findPerson(`${SUB}-a`))?.department?.slug).toBe("dir-finance");
    });

    test("AC16 and null division: no department row and no department link", async () => {
        const before = await prisma.department.count();

        await login(values({ sub: `${SUB}-gita`, division: null }));

        expect((await findPerson(`${SUB}-gita`))?.department_id).toBeNull();
        expect(await prisma.department.count()).toBe(before);
    });

    test("a person that moves to no division loses the department link (BR10)", async () => {
        await login(values({ division: "dir-gudang" }));
        await login(values({ division: null, started_at: new Date("2026-12-04T08:00:00.000Z") }));

        expect((await findPerson(`${SUB}-a`))?.department_id).toBeNull();
    });

    test("AC22: an is_system account without a key gets one row and no key rows", async () => {
        await login(values({ sub: `${SUB}-z`, is_system: true, keys: [] }));

        expect(await prisma.person.count({ where: { sub: `${SUB}-z` } })).toBe(1);
        expect(await findPerson(`${SUB}-z`)).toMatchObject({ is_system: true });
        expect(await keysOf(`${SUB}-z`)).toEqual([]);
    });

    test("AB4: two parallel first logins of one sub make one row and no error", async () => {
        const results = await Promise.allSettled([
            login(values({ sub: `${SUB}-race`, division: "dir-race" })),
            login(values({ sub: `${SUB}-race`, division: "dir-race" })),
            login(values({ sub: `${SUB}-race`, division: "dir-race" })),
        ]);

        expect(results.map((result) => result.status)).toEqual(["fulfilled", "fulfilled", "fulfilled"]);
        expect(await prisma.person.count({ where: { sub: `${SUB}-race` } })).toBe(1);
    });

    test("AB5: an older login that ends later does not overwrite the newer claims", async () => {
        await login(values({ email: "new@x.id", name: "Newer", started_at: new Date("2026-12-10T08:00:00.000Z") }));

        await login(values({ email: "old@x.id", name: "Older", division: "dir-other", started_at: new Date("2026-12-01T08:00:00.000Z") }));

        const person = await findPerson(`${SUB}-a`);
        expect(person).toMatchObject({ email: "new@x.id", name: "Newer" });
        expect(person?.department?.slug).toBe("dir-gudang");
        expect(person?.last_login_at.toISOString()).toBe("2026-12-10T08:00:00.000Z");
    });

    test("AB6: parallel first logins of different persons with one new slug make one department", async () => {
        const results = await Promise.allSettled(
            ["p1", "p2", "p3", "p4"].map((id) => login(values({ sub: `${SUB}-${id}`, division: "dir-shared" }))),
        );

        expect(results.every((result) => result.status === "fulfilled")).toBe(true);
        expect(await prisma.department.count({ where: { slug: "dir-shared" } })).toBe(1);
        expect(await prisma.person.count({ where: { sub: { startsWith: `${SUB}-p` }, department: { slug: "dir-shared" } } })).toBe(4);
    });

    test("an equal started_at still applies the update (the same login twice)", async () => {
        await login(values({ name: "First" }));
        await login(values({ name: "Second" }));

        expect((await findPerson(`${SUB}-a`))?.name).toBe("Second");
    });

    test("a failed person write rolls back the department of the same transaction", async () => {
        await expect(
            prisma.$transaction(async (tx) => {
                await recordLogin(tx, values({ sub: `${SUB}-rollback`, division: "dir-rollback" }));
                throw new Error("abort");
            }),
        ).rejects.toThrow("abort");

        expect(await prisma.department.count({ where: { slug: "dir-rollback" } })).toBe(0);
        expect(await prisma.person.count({ where: { sub: `${SUB}-rollback` } })).toBe(0);
    });
});
