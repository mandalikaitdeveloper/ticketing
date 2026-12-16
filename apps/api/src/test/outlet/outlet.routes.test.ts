import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "bun:test";

const app = (await import("../../app.js")).default;
const { env } = await import("../../config/env.js");
const { createSessionToken } = await import("../helpers/session.js");
const { outletLimits } = await import("../../modules/application/outlet/outlet.service.js");
const { ResponseOutletListSchema, ResponseOutletDetailSchema } = await import(
    "../../modules/application/outlet/outlet.schema.js"
);

// The ERP side is a local HTTP stand-in. No live ERP and no real key (plan T9, T10).
const API_KEY = "erp-key-STANDIN-0123456789abcdef";
const UPSTREAM_SECRET = "UPSTREAM-INTERNAL-DETAIL-10.0.0.7";
const LIST_URL = "/api/app/outlets";
const DETAIL_URL = "/api/app/outlets/OUT-A";
const ERP_LIST_PATH = "/api/integration/v1/outlets";

let erpRequests: { path: string; search: string; authorization: string | null }[] = [];
let respond: (req: Request) => Response | Promise<Response>;
let server: ReturnType<typeof Bun.serve>;

const row = (over: Record<string, unknown> = {}) => ({
    slug: "outlet-a", code: "OUT-A", name: "Outlet A", type: "RETAIL", phone: "021-555", updated_at: "2026-11-01T03:04:05.000Z",
    suppliers: [{ slug: "gudang-a", name: "Gudang A", priority: 1 }], ...over,
});
const detail = (over: Record<string, unknown> = {}) => ({
    slug: "outlet-a", code: "OUT-A", name: "Outlet A", type: "RETAIL", phone: null, address: "Jl. Mawar 1", latitude: -6.2, longitude: 106.8,
    created_at: "2026-10-01T00:00:00.000Z", updated_at: "2026-11-01T03:04:05.000Z",
    suppliers: [{ slug: "gudang-a", name: "Gudang A", priority: 1 }], ...over,
});
const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const pageBody = (items: unknown[], total: number, page: number, take: number) => ({ status: "success", data: { items, total, page, take } });

// Echoes the requested page and take, so a route test only states the total it wants.
const echoPage = (total: number) => (req: Request) => {
    const params = new URL(req.url).searchParams;
    const page = Number(params.get("page"));
    const take = Number(params.get("take"));
    const count = Math.max(0, Math.min(take, total - (page - 1) * take));
    const items = Array.from({ length: count }, (_, i) => row({ slug: `outlet-${(page - 1) * take + i}`, code: `C-${(page - 1) * take + i}` }));
    return json(pageBody(items, total, page, take));
};
// The detail echoes the code it is asked for, decoded from the path.
const defaultRespond = (req: Request) => {
    const path = new URL(req.url).pathname;
    if (path === ERP_LIST_PATH) return echoPage(63)(req);
    return json({ status: "success", data: detail({ code: decodeURIComponent(path.slice(ERP_LIST_PATH.length + 1)) }) });
};

const saved = { base: env.ERP_INTEGRATION_BASE_URL, key: env.ERP_INTEGRATION_API_KEY, timeout: outletLimits.timeoutMs };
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
    readerToken = (await createSessionToken({ permissions: ["ticketing:outlet:read"], email: "ol-reader@test.local" })).accessToken;
    noPermToken = (await createSessionToken({ permissions: ["ticketing:warehouse:read"], email: "ol-none@test.local" })).accessToken;
    systemToken = (await createSessionToken({ is_system: true, permissions: [], email: "ol-system@test.local" })).accessToken;
});
afterAll(() => { server.stop(true); });
beforeEach(() => {
    erpRequests = [];
    respond = defaultRespond;
    env.ERP_INTEGRATION_BASE_URL = `http://127.0.0.1:${server.port}`;
    env.ERP_INTEGRATION_API_KEY = API_KEY;
    outletLimits.timeoutMs = saved.timeout;
});
afterEach(() => {
    env.ERP_INTEGRATION_BASE_URL = saved.base;
    env.ERP_INTEGRATION_API_KEY = saved.key;
    outletLimits.timeoutMs = saved.timeout;
});

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
const get = (path: string, token?: string) => app.request(path, { headers: token ? auth(token) : {} });

describe.each([LIST_URL, DETAIL_URL])("GET %s access", (url) => {
    test("401 without a token, and no ERP request (AB1)", async () => {
        const res = await get(url);
        expect(res.status).toBe(401);
        expect(erpRequests).toHaveLength(0);
    });

    test("401 for a bearer value that is not a DRP access token, and no ERP request", async () => {
        const res = await get(url, API_KEY);
        expect(res.status).toBe(401);
        expect(erpRequests).toHaveLength(0);
    });

    test("403 without drp:outlet:read, and no ERP request (AC4)", async () => {
        const res = await get(url, noPermToken);
        expect(res.status).toBe(403);
        expect(erpRequests).toHaveLength(0);
        const text = JSON.stringify(await res.json());
        expect(text).not.toContain("items");
        expect(text).not.toContain("suppliers");
    });

    test.each(["POST", "PUT", "PATCH", "DELETE"])("%s is rejected and never reaches ERP (AC2)", async (method) => {
        const res = await app.request(url, {
            method, headers: { ...auth(systemToken), "content-type": "application/json" }, body: JSON.stringify({ code: "OUT-Z", name: "Injected" }),
        });
        expect(res.status).toBe(404);
        expect(erpRequests).toHaveLength(0);
    });

    test("200 carries Cache-Control: private, no-store", async () => {
        const res = await get(url, readerToken);
        expect(res.status).toBe(200);
        expect(res.headers.get("cache-control")).toBe("private, no-store");
    });

    test("a system session reads without the permission key in its list", async () => {
        expect((await get(url, systemToken)).status).toBe(200);
    });

    test("the ERP key and the ERP origin never reach the browser", async () => {
        const res = await get(url, readerToken);
        const text = JSON.stringify([...res.headers.entries()]) + (await res.text());
        expect(text).not.toContain(API_KEY);
        expect(text).not.toContain("127.0.0.1");
    });

    test("503 ERP_OUTLET_UNAVAILABLE when the integration config is missing, and no ERP request", async () => {
        env.ERP_INTEGRATION_API_KEY = "";
        const res = await get(url, readerToken);
        expect(res.status).toBe(503);
        expect(((await res.json()) as { code: string }).code).toBe("ERP_OUTLET_UNAVAILABLE");
        expect(erpRequests).toHaveLength(0);
    });

    test("a missing-permission read does not spend an ERP call even when it is repeated", async () => {
        await get(url, noPermToken);
        await get(url, noPermToken);
        expect(erpRequests).toHaveLength(0);
    });
});

describe(`GET ${LIST_URL} query validation`, () => {
    test.each([
        ["take above 500 (AC14)", "?take=501"],
        ["take below 1", "?take=0"],
        ["a take that is not a number", "?take=abc"],
        ["a fractional take", "?take=1.5"],
        ["page 0 (AC14)", "?page=0"],
        ["a negative page", "?page=-1"],
        ["a page that is not a number", "?page=abc"],
        ["a fractional page", "?page=1.5"],
        ["a page over int32", "?page=2147483648"],
        ["an offset over int32", "?page=2147483647&take=500"],
        ["a repeated page", "?page=1&page=2"],
        ["a repeated take", "?take=10&take=20"],
        ["sortBy=created_at (AC12)", "?sortBy=created_at"],
        ["sortBy=slug (AB3)", "?sortBy=slug"],
        ["sortBy=id", "?sortBy=id"],
        ["a sortOrder that is not asc or desc", "?sortOrder=up"],
        ["a type that is not an ERP type", "?type=KIOSK"],
        ["a lowercase type", "?type=retail"],
        ["the ERP trash key", "?trash=true"],
        ["the updated_since key", "?updated_since=2026-01-01"],
        ["an unknown key (AB3)", "?foo=bar"],
        ["a search over 100 characters", `?search=${"a".repeat(101)}`],
    ])("422 on %s, and no ERP request", async (_name, qs) => {
        const res = await get(`${LIST_URL}${qs}`, readerToken);
        expect(res.status).toBe(422);
        const body = (await res.json()) as { success: boolean; code: string };
        expect(body.success).toBe(false);
        expect(body.code).toBe("VALIDATION_ERROR");
        expect(erpRequests).toHaveLength(0);
    });

    test("400 INVALID_INPUT when the global sanitizer rejects a null byte, and no ERP request", async () => {
        const res = await get(`${LIST_URL}?search=a%00b`, readerToken);
        expect(res.status).toBe(400);
        expect(((await res.json()) as { code: string }).code).toBe("INVALID_INPUT");
        expect(erpRequests).toHaveLength(0);
    });

    test("an invalid query by a reader without permission is 403, not 422", async () => {
        expect((await get(`${LIST_URL}?take=0`, noPermToken)).status).toBe(403);
        expect(erpRequests).toHaveLength(0);
    });
});

describe("GET /api/app/outlets/:code code validation (AB4)", () => {
    test.each([
        ["an encoded space", "A%20B"],
        ["an encoded tab", "A%09B"],
        ["a code over 50 characters", "A".repeat(51)],
    ])("422 on %s, and no ERP request", async (_name, code) => {
        const res = await get(`${LIST_URL}/${code}`, readerToken);
        expect(res.status).toBe(422);
        expect(((await res.json()) as { code: string }).code).toBe("VALIDATION_ERROR");
        expect(erpRequests).toHaveLength(0);
    });

    test("a code of exactly 50 characters reaches ERP", async () => {
        const code = "A".repeat(50);
        const res = await get(`${LIST_URL}/${code}`, readerToken);
        expect(res.status).toBe(200);
        expect(erpRequests[0]?.path).toBe(`${ERP_LIST_PATH}/${code}`);
    });

    // The URL parser makes these paths a different route (a segment pair, or a parent path), so no code reaches
    // the validator. The result is a 404 and no ERP request. The service tests cover 422 for "." and "..".
    // A single dot collapses to `/api/app/outlets/`, which no route serves (Hono is strict about the trailing slash).
    test.each([
        ["a raw slash", `${LIST_URL}/A/B`],
        ["a raw dot as the code", `${LIST_URL}/.`],
        ["an encoded dot as the code", `${LIST_URL}/%2e`],
        ["a raw dot dot", `${LIST_URL}/../x`],
        ["a raw dot dot as the code", `${LIST_URL}/..`],
        ["an encoded dot dot", `${LIST_URL}/%2E%2E`],
        ["an encoded dot dot and slash", `${LIST_URL}/%2E%2E/x`],
    ])("%s never reaches ERP", async (_name, url) => {
        const res = await get(url, readerToken);
        expect(res.status).toBe(404);
        expect(erpRequests).toHaveLength(0);
    });

    test("an encoded slash is part of the code and reaches ERP as one segment", async () => {
        const res = await get(`${LIST_URL}/A%2FB`, readerToken);
        expect(res.status).toBe(200);
        expect(erpRequests).toHaveLength(1);
        expect(erpRequests[0]?.path).toBe(`${ERP_LIST_PATH}/A%2FB`);
        expect(((await res.json()) as { data: { code: string } }).data.code).toBe("A/B");
    });

    test("a percent sign is encoded as one segment", async () => {
        const res = await get(`${LIST_URL}/A%25B`, readerToken);
        expect(res.status).toBe(200);
        expect(erpRequests[0]?.path).toBe(`${ERP_LIST_PATH}/A%25B`);
    });

    test("a raw question mark starts the query, so the code is the part before it", async () => {
        const res = await get(`${DETAIL_URL}?x=1`, readerToken);
        expect(res.status).toBe(200);
        expect(erpRequests[0]?.path).toBe(`${ERP_LIST_PATH}/OUT-A`);
        expect(erpRequests[0]?.search).toBe("");
    });

    test("an invalid code by a reader without permission is 403, not 422", async () => {
        expect((await get(`${LIST_URL}/${"A".repeat(51)}`, noPermToken)).status).toBe(403);
        expect(erpRequests).toHaveLength(0);
    });
});

describe(`GET ${LIST_URL}`, () => {
    test("200 returns items, total, page, take, and query in the success envelope", async () => {
        const res = await get(LIST_URL, readerToken);

        expect(res.status).toBe(200);
        const body = (await res.json()) as { status: string; data: Record<string, unknown> };
        expect(body.status).toBe("success");
        expect(Object.keys(body.data).sort()).toEqual(["items", "page", "query", "take", "total"]);
        const list = ResponseOutletListSchema.safeParse(body.data);
        expect(list.success).toBe(true);
        expect(list.data?.total).toBe(63);
        expect(list.data?.page).toBe(1);
        expect(list.data?.take).toBe(25);
        expect(list.data?.items).toHaveLength(25);
        expect(body.data.query).toEqual({ page: 1, take: 25, sortBy: "updated_at", sortOrder: "desc" });
        expect(JSON.stringify(body)).not.toContain("updated_by");
        expect(JSON.stringify(body)).not.toContain("deleted_at");
        expect(erpRequests.map((r) => r.path)).toEqual([ERP_LIST_PATH]);
    });

    test.each([
        ["the first page", "?page=1&take=25", 25],
        ["the second page", "?page=2&take=25", 25],
        ["the last partial page", "?page=3&take=25", 13],
        ["an out-of-range page", "?page=9&take=25", 0],
        ["take 500", "?take=500", 63],
    ])("%s returns exact offset metadata", async (_name, qs, count) => {
        const res = await get(`${LIST_URL}${qs}`, readerToken);
        expect(res.status).toBe(200);
        const data = ((await res.json()) as { data: { items: unknown[]; total: number; page: number; take: number } }).data;
        const params = new URLSearchParams(qs);
        expect(data.items).toHaveLength(count);
        expect(data.total).toBe(63);
        expect(data.page).toBe(Number(params.get("page") ?? 1));
        expect(data.take).toBe(Number(params.get("take") ?? 25));
    });

    test("forwards page, take, search, type, sortBy, and sortOrder with only the backend key", async () => {
        const res = await get(`${LIST_URL}?search=%20Outlet%20&page=2&take=10&type=POPUP&sortBy=code&sortOrder=asc`, readerToken);

        expect(res.status).toBe(200);
        expect(erpRequests).toHaveLength(1);
        expect(erpRequests[0]?.path).toBe(ERP_LIST_PATH);
        expect(Object.fromEntries(new URLSearchParams(erpRequests[0]?.search))).toEqual({
            search: "Outlet", page: "2", take: "10", type: "POPUP", sortBy: "code", sortOrder: "asc",
        });
        expect(erpRequests[0]?.authorization).toBe(`Bearer ${API_KEY}`);
        const data = ((await res.json()) as { data: { query: unknown } }).data;
        expect(data.query).toEqual({ search: "Outlet", page: 2, take: 10, type: "POPUP", sortBy: "code", sortOrder: "asc" });
    });

    test("treats a blank search as absent", async () => {
        await get(`${LIST_URL}?search=%20%20`, readerToken);
        expect(Object.fromEntries(new URLSearchParams(erpRequests[0]?.search))).toEqual({ page: "1", take: "25", sortBy: "updated_at", sortOrder: "desc" });
    });

    test("an empty ERP result is 200 with an empty list and total 0", async () => {
        respond = echoPage(0);
        const res = await get(`${LIST_URL}?search=nomatch`, readerToken);
        expect(res.status).toBe(200);
        const data = ((await res.json()) as { data: { items: unknown[]; total: number } }).data;
        expect(data.items).toEqual([]);
        expect(data.total).toBe(0);
    });

    test("the same request twice gives the same list (repeatable)", async () => {
        const first = await (await get(`${LIST_URL}?page=2`, readerToken)).text();
        const second = await (await get(`${LIST_URL}?page=2`, readerToken)).text();
        expect(second).toBe(first);
        expect(erpRequests).toHaveLength(2);
    });
});

describe(`GET ${DETAIL_URL}`, () => {
    test("200 returns the outlet and its suppliers in the success envelope", async () => {
        const res = await get(DETAIL_URL, readerToken);

        expect(res.status).toBe(200);
        const body = (await res.json()) as { status: string; data: unknown };
        expect(body.status).toBe("success");
        const parsed = ResponseOutletDetailSchema.safeParse(body.data);
        expect(parsed.success).toBe(true);
        expect(parsed.data?.code).toBe("OUT-A");
        expect(parsed.data?.suppliers).toHaveLength(1);
        expect(JSON.stringify(body)).not.toContain("updated_by");
        expect(JSON.stringify(body)).not.toContain("deleted_at");
    });

    test("calls the fixed ERP detail path with the backend key and no query string", async () => {
        await get(`${DETAIL_URL}?search=x&trash=true`, readerToken);
        expect(erpRequests).toHaveLength(1);
        expect(erpRequests[0]?.path).toBe(`${ERP_LIST_PATH}/OUT-A`);
        expect(erpRequests[0]?.search).toBe("");
        expect(erpRequests[0]?.authorization).toBe(`Bearer ${API_KEY}`);
    });

    test("the detail route is not captured by the list route, and the list route is not captured by it", async () => {
        await get(DETAIL_URL, readerToken);
        await get(LIST_URL, readerToken);
        expect(erpRequests.map((r) => r.path)).toEqual([`${ERP_LIST_PATH}/OUT-A`, ERP_LIST_PATH]);
    });

    test("404 OUTLET_NOT_FOUND when ERP has no outlet with the code (AC17)", async () => {
        respond = () => json({ success: false, code: "NOT_FOUND", message: UPSTREAM_SECRET }, 404);
        const res = await get(`${LIST_URL}/MISSING`, readerToken);
        expect(res.status).toBe(404);
        const text = await res.text();
        expect(JSON.parse(text)).toMatchObject({ success: false, code: "OUTLET_NOT_FOUND", message: "Outlet tidak ditemukan" });
        expect(text).not.toContain(UPSTREAM_SECRET);
        expect(text).not.toContain(API_KEY);
    });

    test("502, not 200, when ERP answers for another code", async () => {
        respond = () => json({ status: "success", data: detail({ code: "OUT-Z" }) });
        const res = await get(DETAIL_URL, readerToken);
        expect(res.status).toBe(502);
        expect(((await res.json()) as { code: string }).code).toBe("ERP_OUTLET_BAD_RESPONSE");
    });
});

describe.each([
    ["list", LIST_URL],
    ["detail", DETAIL_URL],
])("GET %s ERP failures", (_name, url) => {
    const failureBody = async (res: Response) => {
        const text = await res.text();
        expect(text).not.toContain(API_KEY);
        expect(text).not.toContain(UPSTREAM_SECRET);
        expect(text).not.toContain("127.0.0.1");
        return JSON.parse(text) as { success: boolean; code: string };
    };

    test("502 ERP_OUTLET_BAD_RESPONSE when the key has no outlet scope (AC6)", async () => {
        respond = () => json({ success: false, code: "FORBIDDEN", message: UPSTREAM_SECRET }, 403);
        const res = await get(url, readerToken);
        expect(res.status).toBe(502);
        expect((await failureBody(res)).code).toBe("ERP_OUTLET_BAD_RESPONSE");
    });

    test("502 when ERP returns a row with updated_by (AC20)", async () => {
        respond = (req) => {
            const isList = new URL(req.url).pathname === ERP_LIST_PATH;
            return json(isList
                ? pageBody([row({ updated_by: UPSTREAM_SECRET })], 1, 1, 25)
                : { status: "success", data: detail({ updated_by: UPSTREAM_SECRET }) });
        };
        const res = await get(url, readerToken);
        expect(res.status).toBe(502);
        expect((await failureBody(res)).code).toBe("ERP_OUTLET_BAD_RESPONSE");
    });

    test("502 when ERP returns more than 100 suppliers (AB6)", async () => {
        const suppliers = Array.from({ length: 101 }, (_, i) => ({ slug: `g-${i}`, name: `G ${i}`, priority: i }));
        respond = (req) => {
            const isList = new URL(req.url).pathname === ERP_LIST_PATH;
            return json(isList
                ? pageBody([row({ suppliers })], 1, 1, 25)
                : { status: "success", data: detail({ suppliers }) });
        };
        const res = await get(url, readerToken);
        expect(res.status).toBe(502);
        expect((await failureBody(res)).code).toBe("ERP_OUTLET_BAD_RESPONSE");
    });

    test("502, not 422, when ERP rejects an input that DRP already validated", async () => {
        respond = () => json({ success: false, code: "VALIDATION_ERROR", message: UPSTREAM_SECRET, details: [{ path: ["page"], message: UPSTREAM_SECRET }] }, 422);
        const res = await get(url, readerToken);
        expect(res.status).toBe(502);
        expect((await failureBody(res)).code).toBe("ERP_OUTLET_BAD_RESPONSE");
    });

    test("503 when ERP limits the request", async () => {
        respond = () => json({ message: UPSTREAM_SECRET }, 429);
        const res = await get(url, readerToken);
        expect(res.status).toBe(503);
        expect((await failureBody(res)).code).toBe("ERP_OUTLET_UNAVAILABLE");
    });

    test("503 on an ERP timeout, then the same request succeeds on retry (AC21, AC22)", async () => {
        outletLimits.timeoutMs = 250;
        respond = async (req) => { await Bun.sleep(1500); return defaultRespond(req); };
        const slow = await get(url, readerToken);
        expect(slow.status).toBe(503);
        expect((await failureBody(slow)).code).toBe("ERP_OUTLET_UNAVAILABLE");

        respond = defaultRespond;
        expect((await get(url, readerToken)).status).toBe(200);
    });
});

describe("GET /api/app/outlets ERP list consistency", () => {
    test("502 when the ERP count does not match its total", async () => {
        respond = (req) => {
            const params = new URL(req.url).searchParams;
            return json(pageBody([row()], 63, Number(params.get("page")), Number(params.get("take"))));
        };
        const res = await get(LIST_URL, readerToken);
        expect(res.status).toBe(502);
        expect(((await res.json()) as { code: string }).code).toBe("ERP_OUTLET_BAD_RESPONSE");
    });

    test("502 when ERP returns an invalid list", async () => {
        respond = () => json({ status: "success", data: { items: [{ slug: "x" }], total: 1, page: 1, take: 25 } });
        const res = await get(LIST_URL, readerToken);
        expect(res.status).toBe(502);
        expect(((await res.json()) as { code: string }).code).toBe("ERP_OUTLET_BAD_RESPONSE");
    });
});
