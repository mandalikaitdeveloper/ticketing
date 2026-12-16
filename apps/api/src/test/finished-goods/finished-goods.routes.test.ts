import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "bun:test";

const app = (await import("../../app.js")).default;
const { env } = await import("../../config/env.js");
const { createSessionToken } = await import("../helpers/session.js");
const { catalogLimits } = await import("../../modules/application/finished-goods/finished-goods.service.js");
const { ResponseFinishedGoodsListSchema, ResponseFinishedGoodsFilterOptionsSchema } = await import(
    "../../modules/application/finished-goods/finished-goods.schema.js"
);

// The ERP side is a local HTTP stand-in. No live ERP and no real key (plan T5).
const API_KEY = "erp-key-STANDIN-0123456789abcdef";
const UPSTREAM_SECRET = "UPSTREAM-INTERNAL-DETAIL-10.0.0.7";
const LIST_URL = "/api/app/finished-goods";
const OPTIONS_URL = "/api/app/finished-goods/filter-options";
const PAGE_PATH = "/api/integration/v1/catalog/finished-goods/page";
const OPTIONS_PATH = "/api/integration/v1/catalog/finished-goods/filter-options";

let erpRequests: { path: string; search: string; authorization: string | null }[] = [];
let respond: (req: Request) => Response | Promise<Response>;
let server: ReturnType<typeof Bun.serve>;

const row = (over: Record<string, unknown> = {}) => ({
    slug: "fg-001", code: "FG-001", name: "Product Alpha", size: 100, unit: "ML", gender: "UNISEX",
    is_others: false, status: "ACTIVE", category: "Parfum", deleted_at: null, ...over,
});
const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const pageBody = (items: unknown[], total: number, page: number, take: number) => ({ status: "success", data: { items, total, page, take } });
const okOptions = () => json({ status: "success", data: { categories: [{ slug: "parfum", name: "Parfum" }], sizes: [30, 100] } });

// Echoes the requested page and take, so a route test only states the total it wants.
const echoPage = (total: number) => (req: Request) => {
    const params = new URL(req.url).searchParams;
    const page = Number(params.get("page"));
    const take = Number(params.get("take"));
    const count = Math.max(0, Math.min(take, total - (page - 1) * take));
    const items = Array.from({ length: count }, (_, i) => row({ slug: `fg-${(page - 1) * take + i}`, code: `FG-${i}` }));
    return json(pageBody(items, total, page, take));
};
const defaultRespond = (req: Request) => (new URL(req.url).pathname === OPTIONS_PATH ? okOptions() : echoPage(63)(req));

const saved = { base: env.ERP_INTEGRATION_BASE_URL, key: env.ERP_INTEGRATION_API_KEY, timeout: catalogLimits.timeoutMs };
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
    readerToken = (await createSessionToken({ permissions: ["ticketing:finished-goods:read"], email: "fg-reader@test.local" })).accessToken;
    noPermToken = (await createSessionToken({ permissions: ["ticketing:activity-log:read"], email: "fg-none@test.local" })).accessToken;
    systemToken = (await createSessionToken({ is_system: true, permissions: [], email: "fg-system@test.local" })).accessToken;
});
afterAll(() => { server.stop(true); });
beforeEach(() => {
    erpRequests = [];
    respond = defaultRespond;
    env.ERP_INTEGRATION_BASE_URL = `http://127.0.0.1:${server.port}`;
    env.ERP_INTEGRATION_API_KEY = API_KEY;
    catalogLimits.timeoutMs = saved.timeout;
});
afterEach(() => {
    env.ERP_INTEGRATION_BASE_URL = saved.base;
    env.ERP_INTEGRATION_API_KEY = saved.key;
    catalogLimits.timeoutMs = saved.timeout;
});

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
const get = (path: string, token?: string) => app.request(path, { headers: token ? auth(token) : {} });

describe.each([LIST_URL, OPTIONS_URL])("GET %s access", (url) => {
    test("401 without a token, and no ERP request", async () => {
        const res = await get(url);
        expect(res.status).toBe(401);
        expect(erpRequests).toHaveLength(0);
    });

    test("401 for a bearer value that is not a DRP access token, and no ERP request", async () => {
        const res = await get(url, API_KEY);
        expect(res.status).toBe(401);
        expect(erpRequests).toHaveLength(0);
    });

    test("403 without drp:finished-goods:read, and no ERP request", async () => {
        const res = await get(url, noPermToken);
        expect(res.status).toBe(403);
        expect(erpRequests).toHaveLength(0);
        const text = JSON.stringify(await res.json());
        expect(text).not.toContain("items");
        expect(text).not.toContain("categories");
    });

    test.each(["POST", "PUT", "PATCH", "DELETE"])("%s is rejected and never reaches ERP (AC2)", async (method) => {
        const res = await app.request(url, {
            method, headers: { ...auth(systemToken), "content-type": "application/json" }, body: JSON.stringify({ slug: "fg-009", name: "Injected" }),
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

    test("the ERP key and the ERP origin never reach the browser (AB2)", async () => {
        const res = await get(url, readerToken);
        const text = JSON.stringify([...res.headers.entries()]) + (await res.text());
        expect(text).not.toContain(API_KEY);
        expect(text).not.toContain("127.0.0.1");
    });

    test("503 ERP_CATALOG_UNAVAILABLE when the integration config is missing, and no ERP request", async () => {
        env.ERP_INTEGRATION_API_KEY = "";
        const res = await get(url, readerToken);
        expect(res.status).toBe(503);
        expect(((await res.json()) as { code: string }).code).toBe("ERP_CATALOG_UNAVAILABLE");
        expect(erpRequests).toHaveLength(0);
    });

    test("a missing-permission read does not spend an ERP call even when the read is repeated", async () => {
        await get(url, noPermToken);
        await get(url, noPermToken);
        expect(erpRequests).toHaveLength(0);
    });
});

describe(`GET ${LIST_URL} query validation`, () => {
    test.each([
        ["take above 500", "?take=501"],
        ["take below 1", "?take=0"],
        ["a take that is not a number", "?take=abc"],
        ["a fractional take", "?take=1.5"],
        ["page 0", "?page=0"],
        ["a negative page", "?page=-1"],
        ["a page that is not a number", "?page=abc"],
        ["a fractional page", "?page=1.5"],
        ["a page over int32", "?page=2147483648"],
        ["an offset over int32", "?page=2147483647&take=500"],
        ["a repeated page", "?page=1&page=2"],
        ["a repeated take", "?take=10&take=20"],
        ["the retired cursor", "?cursor=YWJj"],
        ["an unknown key", "?foo=bar"],
        ["the ERP trash key", "?trash=true"],
        ["a search over 100 characters", `?search=${"a".repeat(101)}`],
        ["an empty category_slug", "?category_slug="],
        ["a category_slug over 100 characters", `?category_slug=${"a".repeat(101)}`],
        ["a size that is not a number", "?size=big"],
        ["a zero size", "?size=0"],
        ["a fractional size", "?size=1.5"],
        ["a size over int32", "?size=2147483648"],
        ["an unknown status", "?status=BOGUS"],
        ["a lowercase status", "?status=active"],
        ["an unknown gender", "?gender=OTHER"],
    ])("422 on %s, and no ERP request (AB3)", async (_name, qs) => {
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

describe(`GET ${LIST_URL}`, () => {
    test("200 returns items, total, page, take, and query in the success envelope", async () => {
        const res = await get(LIST_URL, readerToken);

        expect(res.status).toBe(200);
        const body = (await res.json()) as { status: string; data: Record<string, unknown> };
        expect(body.status).toBe("success");
        expect(Object.keys(body.data).sort()).toEqual(["items", "page", "query", "take", "total"]);
        const list = ResponseFinishedGoodsListSchema.safeParse(body.data);
        expect(list.success).toBe(true);
        expect(list.data?.total).toBe(63);
        expect(list.data?.page).toBe(1);
        expect(list.data?.take).toBe(25);
        expect(list.data?.items).toHaveLength(25);
        expect(body.data.query).toEqual({ page: 1, take: 25 });
        expect(JSON.stringify(body)).not.toContain("deleted_at");
        expect(JSON.stringify(body)).not.toContain("next_cursor");
        expect(erpRequests.map((r) => r.path)).toEqual([PAGE_PATH]);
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

    test("forwards page, take, search, category_slug, size, status, and gender with only the backend key (AC5, AC8)", async () => {
        const res = await get(`${LIST_URL}?search=%20Alpha%20&page=2&take=10&category_slug=parfum&size=100&status=DISCONTINUE&gender=WOMEN`, readerToken);

        expect(res.status).toBe(200);
        expect(erpRequests).toHaveLength(1);
        expect(erpRequests[0]?.path).toBe(PAGE_PATH);
        expect(Object.fromEntries(new URLSearchParams(erpRequests[0]?.search))).toEqual({
            search: "Alpha", page: "2", take: "10", category_slug: "parfum", size: "100", status: "DISCONTINUE", gender: "WOMEN",
        });
        expect(erpRequests[0]?.authorization).toBe(`Bearer ${API_KEY}`);
        const data = ((await res.json()) as { data: { query: unknown } }).data;
        expect(data.query).toEqual({ search: "Alpha", page: 2, take: 10, category_slug: "parfum", size: 100, status: "DISCONTINUE", gender: "WOMEN" });
    });

    test("defaults page to 1 and take to 25, and treats a blank search as absent", async () => {
        await get(`${LIST_URL}?search=%20%20`, readerToken);
        expect(Object.fromEntries(new URLSearchParams(erpRequests[0]?.search))).toEqual({ page: "1", take: "25" });
    });

    test("an empty ERP result is 200 with an empty list and total 0 (AC12)", async () => {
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

describe(`GET ${LIST_URL} ERP failures`, () => {
    const failureBody = async (res: Response) => {
        const text = await res.text();
        expect(text).not.toContain(API_KEY);
        expect(text).not.toContain(UPSTREAM_SECRET);
        expect(text).not.toContain("127.0.0.1");
        return JSON.parse(text) as { success: boolean; code: string };
    };

    test("502 ERP_CATALOG_BAD_RESPONSE when the key has no catalog scope (AC6)", async () => {
        respond = () => json({ success: false, code: "FORBIDDEN", message: UPSTREAM_SECRET }, 403);
        const res = await get(LIST_URL, readerToken);
        expect(res.status).toBe(502);
        expect((await failureBody(res)).code).toBe("ERP_CATALOG_BAD_RESPONSE");
    });

    test("502 when ERP returns an invalid list", async () => {
        respond = () => json({ status: "success", data: { items: [{ slug: "x" }], total: 1, page: 1, take: 25 } });
        const res = await get(LIST_URL, readerToken);
        expect(res.status).toBe(502);
        expect((await failureBody(res)).code).toBe("ERP_CATALOG_BAD_RESPONSE");
    });

    test("502 when the ERP count does not match its total", async () => {
        respond = (req) => {
            const params = new URL(req.url).searchParams;
            return json(pageBody([row()], 63, Number(params.get("page")), Number(params.get("take"))));
        };
        const res = await get(LIST_URL, readerToken);
        expect(res.status).toBe(502);
        expect((await failureBody(res)).code).toBe("ERP_CATALOG_BAD_RESPONSE");
    });

    test("502 when ERP returns a deleted row, and the row is not filtered out", async () => {
        respond = (req) => {
            const params = new URL(req.url).searchParams;
            return json(pageBody([row(), row({ slug: "fg-2", deleted_at: "2026-11-01T00:00:00.000Z" })], 2, Number(params.get("page")), Number(params.get("take"))));
        };
        const res = await get(LIST_URL, readerToken);
        expect(res.status).toBe(502);
        expect((await failureBody(res)).code).toBe("ERP_CATALOG_BAD_RESPONSE");
    });

    test("502, not 422, when ERP rejects a query that DRP already validated", async () => {
        respond = () => json({ success: false, code: "VALIDATION_ERROR", message: UPSTREAM_SECRET, details: [{ path: ["page"], message: UPSTREAM_SECRET }] }, 422);
        const res = await get(`${LIST_URL}?page=2`, readerToken);
        expect(res.status).toBe(502);
        expect((await failureBody(res)).code).toBe("ERP_CATALOG_BAD_RESPONSE");
    });

    test("503 when ERP limits the request", async () => {
        respond = () => json({ message: UPSTREAM_SECRET }, 429);
        const res = await get(LIST_URL, readerToken);
        expect(res.status).toBe(503);
        expect((await failureBody(res)).code).toBe("ERP_CATALOG_UNAVAILABLE");
    });

    test("503 on an ERP timeout, then the same request succeeds on retry (AC11)", async () => {
        catalogLimits.timeoutMs = 250;
        respond = async () => { await Bun.sleep(1500); return defaultRespond(new Request(`http://x${PAGE_PATH}?page=1&take=25`)); };
        const slow = await get(LIST_URL, readerToken);
        expect(slow.status).toBe(503);
        expect((await failureBody(slow)).code).toBe("ERP_CATALOG_UNAVAILABLE");

        respond = defaultRespond;
        expect((await get(LIST_URL, readerToken)).status).toBe(200);
    });

    test("a failing list read leaves the filter options read working", async () => {
        respond = (req) => (new URL(req.url).pathname === OPTIONS_PATH ? okOptions() : json({ message: UPSTREAM_SECRET }, 500));
        expect((await get(LIST_URL, readerToken)).status).toBe(503);
        expect((await get(OPTIONS_URL, readerToken)).status).toBe(200);
    });
});

describe(`GET ${OPTIONS_URL}`, () => {
    test("200 returns categories and sizes in the success envelope", async () => {
        const res = await get(OPTIONS_URL, readerToken);

        expect(res.status).toBe(200);
        const body = (await res.json()) as { status: string; data: unknown };
        expect(body.status).toBe("success");
        expect(ResponseFinishedGoodsFilterOptionsSchema.safeParse(body.data).success).toBe(true);
        expect(body.data).toEqual({ categories: [{ slug: "parfum", name: "Parfum" }], sizes: [30, 100] });
    });

    test("calls the fixed ERP options path with the backend key and no query string", async () => {
        await get(`${OPTIONS_URL}?search=x&status=ACTIVE`, readerToken);
        expect(erpRequests).toHaveLength(1);
        expect(erpRequests[0]?.path).toBe(OPTIONS_PATH);
        expect(erpRequests[0]?.search).toBe("");
        expect(erpRequests[0]?.authorization).toBe(`Bearer ${API_KEY}`);
    });

    test("is not captured by the list route, and the list route is not captured by it", async () => {
        await get(OPTIONS_URL, readerToken);
        await get(LIST_URL, readerToken);
        expect(erpRequests.map((r) => r.path)).toEqual([OPTIONS_PATH, PAGE_PATH]);
    });

    test("the same request twice gives the same options (repeatable)", async () => {
        const first = await (await get(OPTIONS_URL, readerToken)).text();
        const second = await (await get(OPTIONS_URL, readerToken)).text();
        expect(second).toBe(first);
    });

    const failureBody = async (res: Response) => {
        const text = await res.text();
        expect(text).not.toContain(API_KEY);
        expect(text).not.toContain(UPSTREAM_SECRET);
        expect(text).not.toContain("127.0.0.1");
        return JSON.parse(text) as { code: string };
    };

    test("502 when the key has no catalog scope", async () => {
        respond = () => json({ success: false, code: "FORBIDDEN", message: UPSTREAM_SECRET }, 403);
        const res = await get(OPTIONS_URL, readerToken);
        expect(res.status).toBe(502);
        expect((await failureBody(res)).code).toBe("ERP_CATALOG_BAD_RESPONSE");
    });

    test("502 when ERP returns malformed options", async () => {
        respond = () => json({ status: "success", data: { categories: [{ slug: "p" }], sizes: [] } });
        const res = await get(OPTIONS_URL, readerToken);
        expect(res.status).toBe(502);
        expect((await failureBody(res)).code).toBe("ERP_CATALOG_BAD_RESPONSE");
    });

    test("503 when ERP is unavailable", async () => {
        respond = () => json({ message: UPSTREAM_SECRET }, 503);
        const res = await get(OPTIONS_URL, readerToken);
        expect(res.status).toBe(503);
        expect((await failureBody(res)).code).toBe("ERP_CATALOG_UNAVAILABLE");
    });

    test("503 on an ERP timeout, then the same request succeeds on retry", async () => {
        catalogLimits.timeoutMs = 250;
        respond = async () => { await Bun.sleep(1500); return okOptions(); };
        const slow = await get(OPTIONS_URL, readerToken);
        expect(slow.status).toBe(503);
        expect((await failureBody(slow)).code).toBe("ERP_CATALOG_UNAVAILABLE");

        respond = defaultRespond;
        expect((await get(OPTIONS_URL, readerToken)).status).toBe(200);
    });

    test("a failing options read leaves the list read working", async () => {
        respond = (req) => (new URL(req.url).pathname === OPTIONS_PATH ? json({ message: UPSTREAM_SECRET }, 500) : echoPage(63)(req));
        expect((await get(OPTIONS_URL, readerToken)).status).toBe(503);
        expect((await get(LIST_URL, readerToken)).status).toBe(200);
    });
});
