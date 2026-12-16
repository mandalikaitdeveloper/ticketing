import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "bun:test";

const app = (await import("../../app.js")).default;
const { env } = await import("../../config/env.js");
const { createSessionToken } = await import("../helpers/session.js");
const { fgGroupingLimits } = await import("../../modules/application/fg-grouping/fg-grouping.service.js");
const { ResponseFgGroupingListSchema } = await import("../../modules/application/fg-grouping/fg-grouping.schema.js");

// The ERP side is a local HTTP stand-in. No live ERP and no real key (plan T9).
const API_KEY = "erp-key-STANDIN-0123456789abcdef";
const UPSTREAM_SECRET = "UPSTREAM-INTERNAL-DETAIL-10.0.0.7";
const URL_LIST = "/api/app/fg-grouping";
const ERP_PATH = "/api/integration/v1/forecast-groups";

let erpRequests: { path: string; search: string; authorization: string | null }[] = [];
let respond: (req: Request) => Response | Promise<Response>;
let server: ReturnType<typeof Bun.serve>;

const member = (over: Record<string, unknown> = {}) => ({
    slug: "fg-a", code: "FG-A", name: "Rose 100 ml", role: "MAIN_BOTTLE", status: "ACTIVE", ...over,
});
const section = (index: number, over: Record<string, unknown> = {}) => ({
    kind: "GROUP", id: `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`, name: `Group ${index}`,
    member_count: 1, members: [member({ slug: `fg-${index}`, code: `FG-${index}` })], ...over,
});
const ungrouped = () => ({
    kind: "UNGROUPED", id: null, name: null, member_count: 1, members: [member({ slug: "fg-u", code: "FG-U", role: null })],
});
const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

// Total sections include UNGROUPED, which is always the last section. The stand-in echoes page and take.
const echoPage = (groups: number, withUngrouped = true) => (req: Request) => {
    const params = new URL(req.url).searchParams;
    const page = Number(params.get("page"));
    const take = Number(params.get("take"));
    const total = groups + (withUngrouped ? 1 : 0);
    const offset = (page - 1) * take;
    const count = Math.max(0, Math.min(take, total - offset));
    const items = Array.from({ length: count }, (_, i) => {
        const at = offset + i;
        return at < groups ? section(at) : ungrouped();
    });
    return json({ status: "success", data: { items, total, page, take } });
};

const saved = { base: env.ERP_INTEGRATION_BASE_URL, key: env.ERP_INTEGRATION_API_KEY, timeout: fgGroupingLimits.timeoutMs };
let readerToken: string;
let noPermToken: string;
let systemToken: string;

beforeAll(async () => {
    server = Bun.serve({
        hostname: "127.0.0.1", port: 0,
        fetch: async (req) => {
            const url = new URL(req.url);
            erpRequests.push({ path: url.pathname, search: url.search, authorization: req.headers.get("authorization") });
            return respond(req);
        },
    });
    readerToken = (await createSessionToken({ permissions: ["ticketing:fg-grouping:read"], email: "fgg-reader@test.local" })).accessToken;
    noPermToken = (await createSessionToken({ permissions: ["ticketing:finished-goods:read"], email: "fgg-none@test.local" })).accessToken;
    systemToken = (await createSessionToken({ is_system: true, permissions: [], email: "fgg-system@test.local" })).accessToken;
});
afterAll(() => { server.stop(true); });
beforeEach(() => {
    erpRequests = [];
    respond = echoPage(40);
    env.ERP_INTEGRATION_BASE_URL = `http://127.0.0.1:${server.port}`;
    env.ERP_INTEGRATION_API_KEY = API_KEY;
    fgGroupingLimits.timeoutMs = saved.timeout;
});
afterEach(() => {
    env.ERP_INTEGRATION_BASE_URL = saved.base;
    env.ERP_INTEGRATION_API_KEY = saved.key;
    fgGroupingLimits.timeoutMs = saved.timeout;
});

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
const get = (path: string, token?: string) => app.request(path, { headers: token ? auth(token) : {} });

describe(`GET ${URL_LIST} access`, () => {
    test("401 without a token, and no ERP request (AC3)", async () => {
        const res = await get(URL_LIST);
        expect(res.status).toBe(401);
        expect(erpRequests).toHaveLength(0);
    });

    test("401 for a bearer value that is not a DRP access token, and no ERP request", async () => {
        const res = await get(URL_LIST, API_KEY);
        expect(res.status).toBe(401);
        expect(erpRequests).toHaveLength(0);
    });

    test("403 without drp:fg-grouping:read, and no ERP request (AC3, AB1)", async () => {
        const res = await get(URL_LIST, noPermToken);
        expect(res.status).toBe(403);
        expect(erpRequests).toHaveLength(0);
        const text = JSON.stringify(await res.json());
        expect(text).not.toContain("items");
        expect(text).not.toContain("members");
    });

    test("a missing-permission read does not spend an ERP call even when it is repeated", async () => {
        await get(URL_LIST, noPermToken);
        await get(URL_LIST, noPermToken);
        expect(erpRequests).toHaveLength(0);
    });

    test.each(["POST", "PUT", "PATCH", "DELETE"])("%s is rejected and never reaches ERP (AC2)", async (method) => {
        const res = await app.request(URL_LIST, {
            method, headers: { ...auth(systemToken), "content-type": "application/json" }, body: JSON.stringify({ name: "Injected" }),
        });
        expect([404, 405]).toContain(res.status);
        expect(erpRequests).toHaveLength(0);
    });

    test("200 carries Cache-Control: private, no-store", async () => {
        const res = await get(URL_LIST, readerToken);
        expect(res.status).toBe(200);
        expect(res.headers.get("cache-control")).toBe("private, no-store");
    });

    test("a system session reads without the permission key in its list", async () => {
        expect((await get(URL_LIST, systemToken)).status).toBe(200);
    });

    test("the ERP key and the ERP origin never reach the browser", async () => {
        const res = await get(URL_LIST, readerToken);
        const text = JSON.stringify([...res.headers.entries()]) + (await res.text());
        expect(text).not.toContain(API_KEY);
        expect(text).not.toContain("127.0.0.1");
    });
});

describe(`GET ${URL_LIST} query validation`, () => {
    test.each([
        ["take above 100 (AB3)", "?take=101"],
        ["take below 1", "?take=0"],
        ["a take that is not a number", "?take=abc"],
        ["a fractional take", "?take=1.5"],
        ["page 0", "?page=0"],
        ["a negative page", "?page=-1"],
        ["a page that is not a number", "?page=abc"],
        ["a fractional page", "?page=1.5"],
        ["a page over int32", "?page=2147483648"],
        ["an offset over int32 (AB3)", "?page=2147483647&take=100"],
        ["a repeated page", "?page=1&page=2"],
        ["a repeated take", "?take=10&take=20"],
        ["an unknown key", "?foo=bar"],
        ["the sortBy key", "?sortBy=name"],
        ["the trash key", "?trash=true"],
        ["a search over 100 characters", `?search=${"a".repeat(101)}`],
    ])("422 on %s, and no ERP request", async (_name, qs) => {
        const res = await get(`${URL_LIST}${qs}`, readerToken);
        expect(res.status).toBe(422);
        const body = (await res.json()) as { success: boolean; code: string };
        expect(body.success).toBe(false);
        expect(body.code).toBe("VALIDATION_ERROR");
        expect(erpRequests).toHaveLength(0);
    });

    test("400 INVALID_INPUT when the global sanitizer rejects a null byte, and no ERP request", async () => {
        const res = await get(`${URL_LIST}?search=a%00b`, readerToken);
        expect(res.status).toBe(400);
        expect(((await res.json()) as { code: string }).code).toBe("INVALID_INPUT");
        expect(erpRequests).toHaveLength(0);
    });

    test("an invalid query by a reader without permission is 403, not 422", async () => {
        expect((await get(`${URL_LIST}?take=101`, noPermToken)).status).toBe(403);
        expect(erpRequests).toHaveLength(0);
    });
});

describe(`GET ${URL_LIST}`, () => {
    test("200 returns items, total, page, take, and query in the success envelope", async () => {
        const res = await get(URL_LIST, readerToken);

        expect(res.status).toBe(200);
        const body = (await res.json()) as { status: string; data: Record<string, unknown> };
        expect(body.status).toBe("success");
        expect(Object.keys(body.data).sort()).toEqual(["items", "page", "query", "take", "total"]);
        const list = ResponseFgGroupingListSchema.safeParse(body.data);
        expect(list.success).toBe(true);
        expect(list.data?.total).toBe(41);
        expect(list.data?.items).toHaveLength(25);
        expect(body.data.query).toEqual({ page: 1, take: 25 });
        expect(JSON.stringify(body)).not.toContain("issuance");
        expect(JSON.stringify(body)).not.toContain("deleted_at");
        expect(erpRequests.map((r) => r.path)).toEqual([ERP_PATH]);
    });

    // AC16 (API part): 40 groups plus UNGROUPED, 25 per page. Page 2 holds sections 26–41 of 41.
    test("40 groups plus UNGROUPED at 25 per page: page 2 holds 16 sections and total 41 (AC16)", async () => {
        const res = await get(`${URL_LIST}?page=2&take=25`, readerToken);

        expect(res.status).toBe(200);
        const data = ((await res.json()) as { data: { items: { kind: string }[]; total: number; page: number; take: number; query: unknown } }).data;
        expect(data.total).toBe(41);
        expect(data.page).toBe(2);
        expect(data.take).toBe(25);
        expect(data.items).toHaveLength(16);
        expect(data.items.at(-1)?.kind).toBe("UNGROUPED");
        expect(data.query).toEqual({ page: 2, take: 25 });
    });

    test("page 2 with a search keeps the search in the echoed query (AC16)", async () => {
        const res = await get(`${URL_LIST}?page=2&take=25&search=rose`, readerToken);
        expect(res.status).toBe(200);
        const data = ((await res.json()) as { data: { query: unknown } }).data;
        expect(data.query).toEqual({ page: 2, take: 25, search: "rose" });
    });

    test("an out-of-range page is 200 with no sections and the real total (BR15)", async () => {
        const res = await get(`${URL_LIST}?page=9&take=25`, readerToken);
        expect(res.status).toBe(200);
        const data = ((await res.json()) as { data: { items: unknown[]; total: number; page: number } }).data;
        expect(data.items).toEqual([]);
        expect(data.total).toBe(41);
        expect(data.page).toBe(9);
    });

    test("forwards page, take, and search with only the backend key", async () => {
        const res = await get(`${URL_LIST}?search=%20rose%20&page=2&take=10`, readerToken);

        expect(res.status).toBe(200);
        expect(erpRequests).toHaveLength(1);
        expect(erpRequests[0]?.path).toBe(ERP_PATH);
        expect(Object.fromEntries(new URLSearchParams(erpRequests[0]?.search))).toEqual({ search: "rose", page: "2", take: "10" });
        expect(erpRequests[0]?.authorization).toBe(`Bearer ${API_KEY}`);
    });

    test("treats a blank search as absent", async () => {
        await get(`${URL_LIST}?search=%20%20`, readerToken);
        expect(Object.fromEntries(new URLSearchParams(erpRequests[0]?.search))).toEqual({ page: "1", take: "25" });
    });

    test("an empty ERP result is 200 with an empty list and total 0", async () => {
        respond = echoPage(0, false);
        const res = await get(`${URL_LIST}?search=nomatch`, readerToken);
        expect(res.status).toBe(200);
        const data = ((await res.json()) as { data: { items: unknown[]; total: number } }).data;
        expect(data.items).toEqual([]);
        expect(data.total).toBe(0);
    });

    test("the same request twice gives the same list (repeatable)", async () => {
        const first = await (await get(`${URL_LIST}?page=2`, readerToken)).text();
        const second = await (await get(`${URL_LIST}?page=2`, readerToken)).text();
        expect(second).toBe(first);
        expect(erpRequests).toHaveLength(2);
    });
});

describe(`GET ${URL_LIST} ERP failures`, () => {
    test("503 ERP_FG_GROUPING_UNAVAILABLE when the integration config is missing, and no ERP request", async () => {
        env.ERP_INTEGRATION_API_KEY = "";
        const res = await get(URL_LIST, readerToken);
        expect(res.status).toBe(503);
        expect(((await res.json()) as { code: string }).code).toBe("ERP_FG_GROUPING_UNAVAILABLE");
        expect(erpRequests).toHaveLength(0);
    });

    test("503 ERP_FG_GROUPING_UNAVAILABLE on an ERP timeout, and the body holds no ERP detail (AC17)", async () => {
        fgGroupingLimits.timeoutMs = 100;
        respond = () => new Promise<Response>(() => undefined);
        const res = await get(URL_LIST, readerToken);
        expect(res.status).toBe(503);
        const text = await res.text();
        expect(JSON.parse(text).code).toBe("ERP_FG_GROUPING_UNAVAILABLE");
        expect(text).not.toContain(API_KEY);
        expect(text).not.toContain("127.0.0.1");
    });

    test("503 on an ERP 500, and the upstream body never reaches the browser", async () => {
        respond = () => json({ message: UPSTREAM_SECRET, key: API_KEY }, 500);
        const res = await get(URL_LIST, readerToken);
        expect(res.status).toBe(503);
        const text = await res.text();
        expect(JSON.parse(text).code).toBe("ERP_FG_GROUPING_UNAVAILABLE");
        expect(text).not.toContain(UPSTREAM_SECRET);
        expect(text).not.toContain(API_KEY);
    });

    test("502 ERP_FG_GROUPING_BAD_RESPONSE on an ERP body with an extra field (AC7)", async () => {
        respond = () => json({ status: "success", data: { items: [section(0, { issuance_qty: 5 })], total: 1, page: 1, take: 25 } });
        const res = await get(URL_LIST, readerToken);
        expect(res.status).toBe(502);
        const text = await res.text();
        expect(JSON.parse(text).code).toBe("ERP_FG_GROUPING_BAD_RESPONSE");
        expect(text).not.toContain("issuance");
    });

    test("502 on an ERP 403, and the upstream body never reaches the browser", async () => {
        respond = () => json({ message: UPSTREAM_SECRET }, 403);
        const res = await get(URL_LIST, readerToken);
        expect(res.status).toBe(502);
        expect(await res.text()).not.toContain(UPSTREAM_SECRET);
    });
});
