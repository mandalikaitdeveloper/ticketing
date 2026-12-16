import { afterAll, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import app from "../../../app.js";
import prisma from "../../../config/prisma.js";
import { PERMISSIONS } from "../../../lib/permissions.js";
import { ResponsePersonListSchema } from "../../../modules/application/department/person/person.schema.js";
import { createSessionToken } from "../../helpers/session.js";

// Fixture prefix `prt-`: cleanup deletes only these rows.
const BASE = "/api/app/persons";
const get = (qs: string, token?: string) => app.request(`${BASE}${qs}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
const tokens = {} as Record<"admin" | "staff" | "requester" | "norole" | "systemNoKey" | "systemKeys", string>;

const clean = async () => {
    await prisma.person.deleteMany({ where: { sub: { startsWith: "prt-sub-" } } });
    await prisma.department.deleteMany({ where: { slug: { startsWith: "prt-" } } });
};

beforeAll(async () => {
    const make = (email: string, options: Parameters<typeof createSessionToken>[0]) =>
        createSessionToken({ email: `prt-${email}@test.local`, ...options }).then((result) => result.accessToken);
    tokens.admin = await make("admin", { permissions: [PERMISSIONS.ticketing.roleItAdmin] });
    tokens.staff = await make("staff", { permissions: [PERMISSIONS.ticketing.roleItStaff] });
    tokens.requester = await make("requester", { permissions: [PERMISSIONS.ticketing.roleRequester] });
    tokens.norole = await make("norole", { permissions: [] });
    tokens.systemNoKey = await make("sys", { is_system: true, permissions: [] });
    tokens.systemKeys = await make("sys-keys", { is_system: true, permissions: [PERMISSIONS.ticketing.roleRequester] });
});

beforeEach(async () => {
    await clean();
    const department = await prisma.department.create({ data: { slug: "prt-gudang", display_name: "Gudang" } });
    const base = { is_system: false, last_login_at: new Date("2026-12-01T08:00:00.000Z"), holds_requester_key: false, holds_it_admin_key: false };
    await prisma.person.createMany({
        data: [
            { ...base, sub: "prt-sub-1", email: "prt-1@test.local", name: "prt-one", department_id: department.id, holds_it_staff_key: true },
            { ...base, sub: "prt-sub-2", email: "prt-2@test.local", name: "prt-two", holds_it_staff_key: false, holds_requester_key: true },
        ],
    });
});
afterAll(clean);

describe("GET /api/app/persons", () => {
    test("401 without a token", async () => {
        expect((await get("")).status).toBe(401);
    });

    test.each([["a Requester (AB3)", "requester"], ["an IT Staff", "staff"], ["a person with no role key", "norole"]] as const)(
        "403 for %s with no person data in the answer", async (_label, who) => {
            const res = await get("?search=prt-", tokens[who]);

            expect(res.status).toBe(403);
            expect(JSON.stringify(await res.json())).not.toContain("prt-one");
        },
    );

    test("200 for the IT Admin: the list parses with the shared schema and names no sub", async () => {
        const res = await get("?search=prt-", tokens.admin);

        expect(res.status).toBe(200);
        const body = await res.json();
        const data = ResponsePersonListSchema.parse(body.data);
        expect(data.items.map((item) => item.name)).toEqual(["prt-one", "prt-two"]);
        expect(JSON.stringify(body)).not.toContain("prt-sub-");
        expect(data.items[0]?.department).toEqual({ slug: "prt-gudang", display_name: "Gudang" });
    });

    test("it_staff=true gives only the IT Staff list, and department filters by slug", async () => {
        const staff = ResponsePersonListSchema.parse((await (await get("?search=prt-&it_staff=true", tokens.admin)).json()).data);
        const dept = ResponsePersonListSchema.parse((await (await get("?search=prt-&department=prt-gudang", tokens.admin)).json()).data);

        expect(staff.items.map((item) => item.name)).toEqual(["prt-one"]);
        expect(dept.items.map((item) => item.name)).toEqual(["prt-one"]);
    });

    test.each([["without a key", "systemNoKey"], ["with a key", "systemKeys"]] as const)("200 for an is_system account %s (N3)", async (_label, who) => {
        expect((await get("?search=prt-", tokens[who])).status).toBe(200);
    });

    test.each(["?unknown=1", "?it_staff=maybe", "?page=0", "?take=101", "?department="])("422 for the query %s (AB1)", async (qs) => {
        expect((await get(qs, tokens.admin)).status).toBe(422);
    });
});
