import { afterAll, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import app from "../../app.js";
import prisma from "../../config/prisma.js";
import { PRESET_IT_ADMIN, PRESET_IT_STAFF, PRESET_REQUESTER } from "@ticketing/shared/rbac/permission-presets";
import { PERMISSIONS } from "../../lib/permissions.js";
import { ResponseDepartmentListSchema, ResponseDepartmentSchema } from "../../modules/application/department/department.schema.js";
import { createSessionToken } from "../helpers/session.js";

// Fixture prefix `drt-` (slugs and emails): cleanup deletes only these rows.
const BASE = "/api/app/departments";
const json = (token?: string) => ({ ...(token ? { Authorization: `Bearer ${token}` } : {}), "Content-Type": "application/json" });
const get = (path: string, token?: string) => app.request(`${BASE}${path}`, { headers: json(token) });
const patch = (slug: string, token: string | undefined, body: unknown) =>
    app.request(`${BASE}/${slug}`, { method: "PATCH", headers: json(token), body: JSON.stringify(body) });

const tokens = {} as Record<"admin" | "staff" | "requester" | "norole" | "reader" | "manager" | "systemNoKey" | "systemKeys", string>;

beforeAll(async () => {
    const make = (email: string, options: Parameters<typeof createSessionToken>[0]) =>
        createSessionToken({ email: `drt-${email}@test.local`, ...options }).then((result) => result.accessToken);
    tokens.admin = await make("admin", { permissions: [...PRESET_IT_ADMIN] });
    tokens.staff = await make("staff", { permissions: [...PRESET_IT_STAFF] });
    tokens.requester = await make("requester", { permissions: [...PRESET_REQUESTER] });
    tokens.norole = await make("norole", { permissions: [PERMISSIONS.ticketing.activityLogRead] });
    tokens.reader = await make("reader", { permissions: [PERMISSIONS.ticketing.departmentRead] });
    tokens.manager = await make("manager", { permissions: [PERMISSIONS.ticketing.departmentManage] });
    tokens.systemNoKey = await make("sys-nokey", { is_system: true, permissions: [] });
    tokens.systemKeys = await make("sys-keys", { is_system: true, permissions: [...PRESET_REQUESTER] });
});

beforeEach(async () => {
    await prisma.loggingActivity.deleteMany({ where: { email: { startsWith: "drt-" } } });
    await prisma.department.deleteMany({ where: { slug: { startsWith: "drt-" } } });
    await prisma.department.createMany({ data: [{ slug: "drt-gudang" }, { slug: "drt-finance", display_name: "Keuangan" }] });
});
afterAll(async () => {
    await prisma.department.deleteMany({ where: { slug: { startsWith: "drt-" } } });
    await prisma.loggingActivity.deleteMany({ where: { email: { startsWith: "drt-" } } });
});

describe("GET /api/app/departments", () => {
    test("401 without a token", async () => {
        expect((await get("")).status).toBe(401);
    });

    test.each([
        ["a Requester", "requester"], ["an IT Staff", "staff"], ["a person with no department key", "norole"], ["a person with department:manage only", "manager"],
    ] as const)(
        "403 for %s (AC6, AC25, AC30)", async (_label, who) => {
            expect((await get("", tokens[who])).status).toBe(403);
        },
    );

    test("200 for a person with exactly department:read", async () => {
        expect((await get("?search=drt-", tokens.reader)).status).toBe(200);
    });

    test("200 for the IT Admin, in the shared list schema, with search and paging", async () => {
        const res = await get("?search=drt-&take=1&page=2", tokens.admin);

        expect(res.status).toBe(200);
        const data = ResponseDepartmentListSchema.parse((await res.json()).data);
        expect(data).toMatchObject({ total: 2, page: 2, take: 1 });
        expect(data.items.map((item) => item.slug)).toEqual(["drt-gudang"]);
    });

    test.each([["without a key", "systemNoKey"], ["with a key", "systemKeys"]] as const)("200 for an is_system account %s (N3)", async (_label, who) => {
        expect((await get("?search=drt-", tokens[who])).status).toBe(200);
    });

    test.each(["?unknown=1", "?page=0", "?take=101", "?take=abc", `?search=${"x".repeat(101)}`])("422 for the query %s (AB1)", async (qs) => {
        expect((await get(qs, tokens.admin)).status).toBe(422);
    });
});

describe("PATCH /api/app/departments/:slug", () => {
    test("401 without a token", async () => {
        expect((await patch("drt-gudang", undefined, { display_name: "Gudang" })).status).toBe(401);
    });

    test.each([
        ["a Requester", "requester"], ["an IT Staff", "staff"], ["a person with no department key", "norole"], ["a person with department:read only", "reader"],
    ] as const)(
        "403 for %s and the name does not change (AB2)", async (_label, who) => {
            expect((await patch("drt-gudang", tokens[who], { display_name: "Hacked" })).status).toBe(403);
            expect((await prisma.department.findUniqueOrThrow({ where: { slug: "drt-gudang" } })).display_name).toBeNull();
        },
    );

    test("200 for a person with exactly department:manage", async () => {
        expect((await patch("drt-gudang", tokens.manager, { display_name: "Gudang" })).status).toBe(200);
    });

    test("AC13: 200 sets the name, parses with the shared schema, and leaves the other rows", async () => {
        const res = await patch("drt-gudang", tokens.admin, { display_name: "  Gudang  " });

        expect(res.status).toBe(200);
        expect(ResponseDepartmentSchema.parse((await res.json()).data)).toMatchObject({ slug: "drt-gudang", display_name: "Gudang" });
        expect((await prisma.department.findUniqueOrThrow({ where: { slug: "drt-finance" } })).display_name).toBe("Keuangan");
    });

    test("writes one UPDATE activity row with the session email", async () => {
        await patch("drt-gudang", tokens.admin, { display_name: "Gudang" });

        const rows = await prisma.loggingActivity.findMany({ where: { email: "drt-admin@test.local", activity: "UPDATE" } });
        expect(rows).toHaveLength(1);
        expect(rows[0]?.description).toContain("drt-gudang");
    });

    test.each([["without a key", "systemNoKey"], ["with a key", "systemKeys"]] as const)("200 for an is_system account %s (N3)", async (_label, who) => {
        expect((await patch("drt-gudang", tokens[who], { display_name: "System" })).status).toBe(200);
    });

    test("404 for an unknown slug and no activity row", async () => {
        const res = await patch("drt-unknown", tokens.admin, { display_name: "X" });

        expect(res.status).toBe(404);
        expect(await prisma.loggingActivity.count({ where: { email: "drt-admin@test.local", activity: "UPDATE" } })).toBe(0);
    });

    test.each([
        ["AC14: an empty name", { display_name: "" }],
        ["a blank name", { display_name: "   " }],
        ["a name over 200 characters", { display_name: "x".repeat(201) }],
        ["a missing name", {}],
        ["AB1: an unknown body key (role)", { display_name: "Ok", role: "it_admin" }],
        ["AB1: a division key", { display_name: "Ok", division: "it" }],
        ["a slug in the body", { display_name: "Ok", slug: "other" }],
    ])("422 for %s and the name does not change", async (_label, body) => {
        expect((await patch("drt-gudang", tokens.admin, body)).status).toBe(422);
        expect((await prisma.department.findUniqueOrThrow({ where: { slug: "drt-gudang" } })).display_name).toBeNull();
    });

    test("422 for a blank slug in the path", async () => {
        expect((await patch("%20", tokens.admin, { display_name: "Ok" })).status).toBe(422);
    });
});
