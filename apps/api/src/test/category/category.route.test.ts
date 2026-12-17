import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import app from "../../app.js";
import prisma from "../../config/prisma.js";
import { PRESET_IT_ADMIN, PRESET_IT_STAFF, PRESET_REQUESTER } from "@ticketing/shared/rbac/permission-presets";
import { PERMISSIONS } from "../../lib/permissions.js";
import { ResponseCategoryItemSchema, ResponseCategoryListSchema } from "../../modules/application/category/category.schema.js";
import { ResponseTicketCategoryListSchema } from "../../modules/application/ticket/ticket.schema.js";
import { installFakeStorage, type FakeStorage } from "../helpers/fake-storage.js";
import { createSessionToken } from "../helpers/session.js";
import { cleanupTickets, createBody, createPerson, insertTicket, multipartBody, type TestPerson } from "../ticket/ticket.fixture.js";

// Fixture prefix `crt-` (subs and emails): cleanup deletes only these rows. The routes add and deactivate categories, never rename a seed row,
// so the restore below puts the five seed rows back by their names.
const PREFIX = "crt-";
const PATH = "/api/app/categories";
const SEED = ["Akun dan akses", "Aplikasi", "Jaringan", "Perangkat kerja", "Lainnya"];

type Who = "admin" | "z" | "rina" | "staff" | "eka" | "reader" | "manager";
const tokens = {} as Record<Who, string>;
const email = (who: Who) => `${PREFIX}${who}@test.local`;

let rina: TestPerson;
let admin: TestPerson;
let storage: FakeStorage;

const headers = (token?: string) => ({ ...(token ? { Authorization: `Bearer ${token}` } : {}), "Content-Type": "application/json" });
const call = (method: string, path = "", token?: string, body?: unknown) =>
    app.request(`${PATH}${path}`, { method, headers: headers(token), ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
const dataOf = async (res: Response) => (await res.json()).data;
const errorOf = async (res: Response) => res.json() as Promise<{ code: string; details?: unknown }>;
const byName = (name: string) => prisma.category.findFirstOrThrow({ where: { name } });
const logRows = (activity: "CREATE" | "UPDATE" | "DELETE") =>
    prisma.loggingActivity.findMany({ where: { email: email("admin"), activity }, orderBy: { id: "asc" } });
const failedFieldOf = async (res: Response): Promise<unknown[]> =>
    ((await res.json()).details as { path: unknown[] }[]).map((issue) => issue.path[0]);

const make = async (who: Who, sub: string, options: Omit<NonNullable<Parameters<typeof createSessionToken>[0]>, "sub" | "email">) => {
    tokens[who] = (await createSessionToken({ sub, email: email(who), ...options })).accessToken;
};

beforeAll(async () => {
    storage = installFakeStorage();
    await make("z", `${PREFIX}z-sub`, { is_system: true, permissions: [] });
    await make("staff", `${PREFIX}staff-sub`, { permissions: [...PRESET_IT_STAFF] });
    await make("eka", `${PREFIX}eka-sub`, { permissions: [...PRESET_REQUESTER, ...PRESET_IT_STAFF] });
    await make("reader", `${PREFIX}reader-sub`, { permissions: [PERMISSIONS.ticketing.categoryRead] });
    await make("manager", `${PREFIX}manager-sub`, { permissions: [PERMISSIONS.ticketing.categoryManage] });
});

// `cleanupTickets` removes the persons after each test, so the Requester and the IT Admin (rows the service reads by sub) come back here.
beforeEach(async () => {
    rina = await createPerson(PREFIX, "rina", { name: "Rina", departmentSlug: `${PREFIX}gudang` });
    admin = await createPerson(PREFIX, "admin", { name: "Admin", keys: { it_admin: true } });
    await make("rina", rina.sub, { permissions: [...PRESET_REQUESTER] });
    await make("admin", admin.sub, { permissions: [...PRESET_IT_ADMIN] });
});

afterEach(async () => {
    await cleanupTickets(PREFIX);
    await prisma.$executeRaw`DELETE FROM categories WHERE lower(name) NOT IN ('akun dan akses', 'aplikasi', 'jaringan', 'perangkat kerja', 'lainnya')`;
    for (const [index, name] of SEED.entries()) {
        await prisma.category.updateMany({ where: { name }, data: { sort_order: index + 1, is_active: true } });
    }
    await prisma.loggingActivity.deleteMany({ where: { email: { startsWith: PREFIX } } });
});
afterAll(async () => {
    storage.restore();
    await prisma.ssoSession.deleteMany({ where: { sub: { startsWith: PREFIX } } });
});

describe("the gate of the five category endpoints", () => {
    test("AC2: 401 without a session on the five routes", async () => {
        const id = (await byName("Jaringan")).id;

        expect((await call("GET")).status).toBe(401);
        expect((await call("POST", "", undefined, { name: "X" })).status).toBe(401);
        expect((await call("PATCH", `/${id}`, undefined, { name: "X" })).status).toBe(401);
        expect((await call("POST", `/${id}/deactivate`)).status).toBe(401);
        expect((await call("POST", `/${id}/activate`)).status).toBe(401);
    });

    test.each([
        ["an IT Staff", "staff"], ["a Requester", "rina"], ["Eka (Requester and IT Staff keys)", "eka"], ["a person with category:read only", "reader"],
    ] as const)(
        "AC2: 403 for %s on the five routes, nothing changes, and P1 still reads the form options",
        async (_label, who) => {
            const jaringan = await byName("Jaringan");

            expect((await call("GET", "", tokens[who])).status).toBe(403);
            expect((await call("POST", "", tokens[who], { name: "Printer" })).status).toBe(403);
            expect((await call("PATCH", `/${jaringan.id}`, tokens[who], { name: "Ganti" })).status).toBe(403);
            expect((await call("POST", `/${jaringan.id}/deactivate`, tokens[who])).status).toBe(403);
            expect((await call("POST", `/${jaringan.id}/activate`, tokens[who])).status).toBe(403);

            expect(await prisma.category.count()).toBe(5);
            expect((await byName("Jaringan")).is_active).toBe(true);
            expect(await prisma.loggingActivity.count({ where: { email: email(who) } })).toBe(0);
        },
    );

    test("AC2: a Requester still gets 200 on GET /api/app/tickets/categories", async () => {
        const res = await app.request("/api/app/tickets/categories", { headers: headers(tokens.rina) });

        expect(res.status).toBe(200);
        expect(ResponseTicketCategoryListSchema.safeParse(await dataOf(res)).success).toBe(true);
    });

    test("AC1: the IT Admin (A1), Z (is_system, no key), and a person with exactly category:manage get 200", async () => {
        expect((await call("GET", "", tokens.admin)).status).toBe(200);
        expect((await call("GET", "", tokens.z)).status).toBe(200);
        expect((await call("GET", "", tokens.manager)).status).toBe(200);
    });

    test("AB1: the key gate runs before the lookup: a Requester gets 403, not 404, for an unknown id", async () => {
        const id = crypto.randomUUID();

        expect((await call("PATCH", `/${id}`, tokens.rina, { name: "X" })).status).toBe(403);
        expect((await call("POST", `/${id}/deactivate`, tokens.rina)).status).toBe(403);
    });
});

describe("GET /api/app/categories", () => {
    test("AC18: all five rows in order 1 to 5 with Jaringan inactive, in the shared schema", async () => {
        await call("POST", `/${(await byName("Jaringan")).id}/deactivate`, tokens.admin);

        const res = await call("GET", "", tokens.admin);

        expect(res.status).toBe(200);
        const data = await dataOf(res);
        expect(ResponseCategoryListSchema.safeParse(data).success).toBe(true);
        expect(data.limit).toBe(100);
        expect(data.items.map((item: { name: string; sort_order: number; is_active: boolean }) => [item.name, item.sort_order, item.is_active])).toEqual([
            ["Akun dan akses", 1, true], ["Aplikasi", 2, true], ["Jaringan", 3, false], ["Perangkat kerja", 4, true], ["Lainnya", 5, true],
        ]);
    });
});

describe("POST /api/app/categories", () => {
    test("AC3: 201 with the item; the order number is the highest plus 1", async () => {
        const res = await call("POST", "", tokens.admin, { name: "Printer" });

        expect(res.status).toBe(201);
        const data = await dataOf(res);
        expect(ResponseCategoryItemSchema.safeParse(data).success).toBe(true);
        expect(data).toMatchObject({ name: "Printer", sort_order: 6, is_active: true });
    });

    test.each([
        ["AC5: order 0", { name: "X", sort_order: 0 }, "sort_order"],
        ["AC5: order 1000", { name: "X", sort_order: 1000 }, "sort_order"],
        ["AC5: order 2.5", { name: "X", sort_order: 2.5 }, "sort_order"],
        ["AC7: a blank name", { name: "   " }, "name"],
        ["AC7: a name of 101 characters", { name: "x".repeat(101) }, "name"],
        ["AB2: an unknown key", { name: "X", color: "red" }, "color"],
        ["AB2: is_active in the add", { name: "X", is_active: false }, "is_active"],
    ])("422: %s, and nothing is saved", async (_label, body) => {
        const res = await call("POST", "", tokens.admin, body);

        expect(res.status).toBe(422);
        expect(await prisma.category.count()).toBe(5);
        expect(await logRows("CREATE")).toHaveLength(0);
    });

    test("AC6: a name equal to another without regard to case gives 409 with details.field name", async () => {
        const res = await call("POST", "", tokens.admin, { name: "jaringan" });

        expect(res.status).toBe(409);
        const body = await errorOf(res);
        expect(body.code).toBe("CATEGORY_NAME_TAKEN");
        expect(body.details).toEqual({ field: "name" });
    });

    test("AC17: with 100 rows the add gives 409 CATEGORY_LIMIT_REACHED", async () => {
        await prisma.category.createMany({ data: Array.from({ length: 95 }, (_, index) => ({ name: `Fill ${index}`, sort_order: 10 })) });

        const res = await call("POST", "", tokens.admin, { name: "Satu terlalu banyak" });

        expect(res.status).toBe(409);
        expect((await errorOf(res)).code).toBe("CATEGORY_LIMIT_REACHED");
        expect(await prisma.category.count()).toBe(100);
    });

    test("AB5: a name with markup is stored and returned as typed", async () => {
        const res = await call("POST", "", tokens.admin, { name: "<b>Printer</b>" });

        expect(res.status).toBe(201);
        expect((await dataOf(res)).name).toBe("<b>Printer</b>");
    });

    test("S06: a body over 32 KiB gives 413", async () => {
        const res = await call("POST", "", tokens.admin, { name: "Printer", pad: "x".repeat(40_000) });

        expect(res.status).toBe(413);
        expect(await prisma.category.count()).toBe(5);
    });
});

describe("PATCH /api/app/categories/:id", () => {
    test("AC9 and AC10: a rename and a new order number give 200 with the item", async () => {
        const created = await dataOf(await call("POST", "", tokens.admin, { name: "Printer" }));

        const res = await call("PATCH", `/${created.id}`, tokens.admin, { name: "Printer dan scanner", sort_order: 99 });

        expect(res.status).toBe(200);
        const data = await dataOf(res);
        expect(ResponseCategoryItemSchema.safeParse(data).success).toBe(true);
        expect(data).toEqual({ id: created.id, name: "Printer dan scanner", sort_order: 99, is_active: true });
    });

    test("AC6: a rename to the name of another category gives 409 with details.field name", async () => {
        const created = await dataOf(await call("POST", "", tokens.admin, { name: "Printer" }));

        const res = await call("PATCH", `/${created.id}`, tokens.admin, { name: "JARINGAN" });

        expect(res.status).toBe(409);
        const body = await errorOf(res);
        expect(body.code).toBe("CATEGORY_NAME_TAKEN");
        expect(body.details).toEqual({ field: "name" });
    });

    test("AC16 and A2 of the update: the same values give 200 and write no log row", async () => {
        const jaringan = await byName("Jaringan");

        const res = await call("PATCH", `/${jaringan.id}`, tokens.admin, { name: "Jaringan", sort_order: 3 });

        expect(res.status).toBe(200);
        expect(await logRows("UPDATE")).toHaveLength(0);
    });

    test.each([
        ["AB2: an empty body", {}],
        ["AB2: is_active in the PATCH", { is_active: false }],
        ["AB2: an unknown key", { name: "X", color: "red" }],
        ["AC5: order 1000", { sort_order: 1000 }],
        ["AC7: a blank name", { name: " " }],
    ])("422: %s, and nothing changes", async (_label, body) => {
        const jaringan = await byName("Jaringan");

        const res = await call("PATCH", `/${jaringan.id}`, tokens.admin, body);

        expect(res.status).toBe(422);
        expect(await byName("Jaringan")).toMatchObject({ sort_order: 3, is_active: true });
    });

    test("AB6: an unknown id gives 404 CATEGORY_NOT_FOUND; a malformed id gives 422", async () => {
        const unknown = await call("PATCH", `/${crypto.randomUUID()}`, tokens.admin, { name: "X" });

        expect(unknown.status).toBe(404);
        expect((await errorOf(unknown)).code).toBe("CATEGORY_NOT_FOUND");
        expect((await call("PATCH", "/not-a-uuid", tokens.admin, { name: "X" })).status).toBe(422);
    });

    test("S06: a body over 32 KiB gives 413", async () => {
        const jaringan = await byName("Jaringan");

        expect((await call("PATCH", `/${jaringan.id}`, tokens.admin, { name: "X", pad: "x".repeat(40_000) })).status).toBe(413);
    });
});

describe("POST /api/app/categories/:id/deactivate and /activate", () => {
    test("AC11 and AC15: deactivate gives 200 and drops the category from the form options; activate brings it back", async () => {
        const jaringan = await byName("Jaringan");

        const off = await call("POST", `/${jaringan.id}/deactivate`, tokens.admin);
        const optionsOff = await dataOf(await app.request("/api/app/tickets/categories", { headers: headers(tokens.rina) }));
        const on = await call("POST", `/${jaringan.id}/activate`, tokens.admin);
        const optionsOn = await dataOf(await app.request("/api/app/tickets/categories", { headers: headers(tokens.rina) }));

        expect(off.status).toBe(200);
        const offData = await dataOf(off);
        const onData = await dataOf(on);
        expect(ResponseCategoryItemSchema.safeParse(offData).success).toBe(true);
        expect(offData.is_active).toBe(false);
        expect(optionsOff.items.map((item: { name: string }) => item.name)).not.toContain("Jaringan");
        expect(on.status).toBe(200);
        expect(onData.is_active).toBe(true);
        expect(optionsOn.items.map((item: { name: string }) => item.name)).toEqual(SEED);
    });

    test("AC12: with a category inactive, a Requester create and an IT Admin change-type give 422 on category_id", async () => {
        const jaringan = await byName("Jaringan");
        const open = await insertTicket(rina, await byName("Aplikasi"));
        await call("POST", `/${jaringan.id}/deactivate`, tokens.admin);

        const create = await app.request("/api/app/tickets", {
            method: "POST", headers: { Authorization: `Bearer ${tokens.rina}` }, body: multipartBody(createBody(jaringan.id)),
        });
        const change = await app.request(`/api/app/tickets/${open.number}/change-type`, {
            method: "POST", headers: headers(tokens.admin), body: JSON.stringify({ type: "service", category_id: jaringan.id, version: 1 }),
        });

        expect(create.status).toBe(422);
        expect(await failedFieldOf(create)).toContain("category_id");
        expect(change.status).toBe(422);
        expect(await failedFieldOf(change)).toContain("category_id");
    });

    test("AC13: the last active category gives 409 CATEGORY_LAST_ACTIVE", async () => {
        await prisma.category.updateMany({ where: { name: { not: "Lainnya" } }, data: { is_active: false } });

        const res = await call("POST", `/${(await byName("Lainnya")).id}/deactivate`, tokens.admin);

        expect(res.status).toBe(409);
        expect((await errorOf(res)).code).toBe("CATEGORY_LAST_ACTIVE");
        expect((await byName("Lainnya")).is_active).toBe(true);
        expect(await logRows("UPDATE")).toHaveLength(0);
    });

    test("AC16: a repeat deactivate and a repeat activate give 200 and write no log row", async () => {
        const jaringan = await byName("Jaringan");

        const activeAgain = await call("POST", `/${jaringan.id}/activate`, tokens.admin);
        await call("POST", `/${jaringan.id}/deactivate`, tokens.admin);
        const inactiveAgain = await call("POST", `/${jaringan.id}/deactivate`, tokens.admin);

        expect(activeAgain.status).toBe(200);
        expect(inactiveAgain.status).toBe(200);
        // Only the real deactivation wrote a row.
        expect(await logRows("UPDATE")).toHaveLength(1);
    });

    test("AB6: an unknown id gives 404 and a malformed id gives 422 on both actions", async () => {
        const id = crypto.randomUUID();

        expect((await call("POST", `/${id}/deactivate`, tokens.admin)).status).toBe(404);
        expect((await call("POST", `/${id}/activate`, tokens.admin)).status).toBe(404);
        expect((await call("POST", "/bad/deactivate", tokens.admin)).status).toBe(422);
        expect((await call("POST", "/bad/activate", tokens.admin)).status).toBe(422);
    });
});

describe("no delete route and the activity log", () => {
    test("AC19: DELETE /api/app/categories/:id gives 404 and the row stays", async () => {
        const jaringan = await byName("Jaringan");

        const res = await call("DELETE", `/${jaringan.id}`, tokens.admin);

        expect(res.status).toBe(404);
        expect(await prisma.category.count()).toBe(5);
    });

    test("AC20: five activity log rows: add, update, deactivate, activate, and the second update", async () => {
        const created = await dataOf(await call("POST", "", tokens.admin, { name: "Printer" }));

        await call("PATCH", `/${created.id}`, tokens.admin, { name: "Printer baru" });
        await call("POST", `/${created.id}/deactivate`, tokens.admin);
        await call("POST", `/${created.id}/activate`, tokens.admin);
        await call("PATCH", `/${created.id}`, tokens.admin, { sort_order: 50 });

        expect(await logRows("CREATE")).toHaveLength(1);
        const updates = await logRows("UPDATE");
        expect(updates).toHaveLength(4);
        expect((await logRows("CREATE"))[0]!.description).toBe("Tambah kategori Printer (urutan 6)");
        expect(updates.map((row) => row.description)).toEqual([
            "Ubah kategori Printer (urutan 6) menjadi Printer baru (urutan 6)",
            "Nonaktifkan kategori Printer baru",
            "Aktifkan kategori Printer baru",
            "Ubah kategori Printer baru (urutan 6) menjadi Printer baru (urutan 50)",
        ]);
    });

    // S26, L139, E04: a control character in a name is refused with 422, so no log line can be forged and a NUL byte never reaches Postgres (it gave a 500).
    test.each([["a newline", "Print\ner"], ["a NUL byte", "Prin\u0000ter"], ["a tab", "Print\ter"], ["DEL", "Printer\u007f"]])(
        "S26: %s in the name gives 422 on name for the add and the update, and writes no row and no log",
        async (_label, name) => {
            const jaringan = await byName("Jaringan");

            const add = await call("POST", "", tokens.admin, { name });
            const update = await call("PATCH", `/${jaringan.id}`, tokens.admin, { name });

            expect(add.status).toBe(422);
            expect(await failedFieldOf(add)).toEqual(["name"]);
            expect(update.status).toBe(422);
            expect(await failedFieldOf(update)).toEqual(["name"]);
            expect(await prisma.category.count()).toBe(5);
            expect((await byName("Jaringan")).name).toBe("Jaringan");
            expect(await prisma.loggingActivity.count({ where: { email: email("admin") } })).toBe(0);
        },
    );

    test("a refused request writes no log row", async () => {
        await call("POST", "", tokens.admin, { name: "jaringan" });
        await call("PATCH", `/${crypto.randomUUID()}`, tokens.admin, { name: "X" });

        expect(await prisma.loggingActivity.count({ where: { email: email("admin") } })).toBe(0);
    });
});
