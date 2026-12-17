import { afterEach, describe, expect, test } from "bun:test";
import { Prisma } from "@prisma/client";
import prisma from "../../config/prisma.js";
import { holdersOf, holdsKeySql, personIdsHolding } from "../../lib/persons-holding.js";

// Fixture prefix `ph-`: cleanup deletes only these rows.
const SUB = "ph-sub";
const WORK = "ticketing:ticket:work";
const ASSIGN = "ticketing:ticket:assign";

const person = (name: string, keys: string[]) =>
    prisma.person.create({
        data: {
            sub: `${SUB}-${name}`, email: `${name}@test.local`, name, is_system: false, last_login_at: new Date(),
            permissions: { create: keys.map((permission_key) => ({ permission_key })) },
        },
    });

afterEach(async () => {
    await prisma.person.deleteMany({ where: { sub: { startsWith: SUB } } });
});

describe("persons-holding", () => {
    test("BR10: holdersOf matches only the persons that hold the key (ORM where)", async () => {
        const s1 = await person("s1", [WORK]);
        await person("s3", []);
        const a1 = await person("a1", [ASSIGN]);

        const rows = await prisma.person.findMany({ where: { sub: { startsWith: SUB }, ...holdersOf(WORK) }, select: { id: true } });
        expect(rows.map((row) => row.id)).toEqual([s1.id]);
        const admins = await prisma.person.findMany({ where: { sub: { startsWith: SUB }, ...holdersOf(ASSIGN) }, select: { id: true } });
        expect(admins.map((row) => row.id)).toEqual([a1.id]);
    });

    test("holdsKeySql is an EXISTS condition for a raw query", async () => {
        const s1 = await person("s1", [WORK]);
        await person("s2", [ASSIGN]);

        const rows = await prisma.$queryRaw<{ id: string }[]>(
            Prisma.sql`SELECT p.id FROM persons p WHERE p.sub LIKE ${`${SUB}%`} AND ${holdsKeySql(WORK, Prisma.sql`p.id`)}`,
        );
        expect(rows.map((row) => row.id)).toEqual([s1.id]);
    });

    test("personIdsHolding returns the ids inside a transaction", async () => {
        const a1 = await person("a1", [ASSIGN, WORK]);
        const a2 = await person("a2", [ASSIGN]);
        await person("s1", [WORK]);

        const ids = await prisma.$transaction((tx) => personIdsHolding(tx, ASSIGN));
        expect(ids.filter((id) => [a1.id, a2.id].includes(id)).sort()).toEqual([a1.id, a2.id].sort());
        expect(ids.length).toBe(2);
    });

    test("a person with no key row is never a holder (deny by default)", async () => {
        await person("z", []);
        expect(await prisma.person.count({ where: { sub: { startsWith: SUB }, ...holdersOf(WORK) } })).toBe(0);
    });
});
