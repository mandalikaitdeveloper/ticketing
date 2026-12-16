import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, spyOn, test } from "bun:test";
import { env } from "../../config/env.js";
import { logger } from "../../lib/logger.js";
import { AppError } from "../../lib/errors.js";
import {
    ResponseFinishedGoodsFilterOptionsSchema,
    ResponseFinishedGoodsListSchema,
} from "../../modules/application/finished-goods/finished-goods.schema.js";
import {
    catalogLimits,
    listFinishedGoods,
    listFinishedGoodsFilterOptions,
} from "../../modules/application/finished-goods/finished-goods.service.js";

// Local HTTP stand-in for the ERP catalog (plan T5). No live ERP, no real key.
const API_KEY = "erp-key-STANDIN-0123456789abcdef";
const UPSTREAM_SECRET = "UPSTREAM-INTERNAL-DETAIL-10.0.0.7";
const PAGE_PATH = "/api/integration/v1/catalog/finished-goods/page";
const OPTIONS_PATH = "/api/integration/v1/catalog/finished-goods/filter-options";

type Seen = { method: string; path: string; search: string; authorization: string | null; accept: string | null };
let seen: Seen[] = [];
let respond: (req: Request) => Response | Promise<Response>;
let server: ReturnType<typeof Bun.serve>;
let origin: string;

const row = (over: Record<string, unknown> = {}) => ({
    slug: "fg-001", code: "FG-001", name: "Product Alpha", size: 100, unit: "ML", gender: "UNISEX",
    is_others: false, status: "ACTIVE", category: "Parfum", deleted_at: null, ...over,
});
const pageBody = (items: unknown[], total = items.length, pageNo = 1, take = 25) => ({
    status: "success", data: { items, total, page: pageNo, take },
});
const optionsData = () => ({ categories: [{ slug: "parfum", name: "Parfum" }, { slug: "body-mist", name: "Body Mist" }], sizes: [30, 100] });
const optionsBody = (data: unknown = optionsData()) => ({ status: "success", data });
const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
    new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });

const saved = { base: env.ERP_INTEGRATION_BASE_URL, key: env.ERP_INTEGRATION_API_KEY, prod: env.isProduction, timeout: catalogLimits.timeoutMs, bytes: catalogLimits.maxBodyBytes, pageBytes: catalogLimits.maxPageBodyBytes };

beforeAll(() => {
    server = Bun.serve({
        hostname: "127.0.0.1", port: 0,
        fetch: async (req) => {
            const url = new URL(req.url);
            seen.push({ method: req.method, path: url.pathname, search: url.search, authorization: req.headers.get("authorization"), accept: req.headers.get("accept") });
            return respond(req);
        },
    });
    origin = `http://127.0.0.1:${server.port}`;
});
afterAll(() => { server.stop(true); });

// Every logger call of a test lands here, so the suite stays quiet and the isolation tests can inspect it.
let logged: unknown[] = [];
let loggerSpies: { mockRestore: () => void }[] = [];

const defaultRespond = (req: Request) =>
    new URL(req.url).pathname === OPTIONS_PATH ? json(optionsBody()) : json(pageBody([row()]));

beforeEach(() => {
    logged = [];
    loggerSpies = (["warn", "error", "info", "debug", "http"] as const).map((level) =>
        spyOn(logger, level).mockImplementation(((...args: unknown[]) => { logged.push(args); return logger; }) as never));
    seen = [];
    respond = defaultRespond;
    env.ERP_INTEGRATION_BASE_URL = origin;
    env.ERP_INTEGRATION_API_KEY = API_KEY;
    env.isProduction = false;
    catalogLimits.timeoutMs = saved.timeout;
    catalogLimits.maxBodyBytes = saved.bytes;
    catalogLimits.maxPageBodyBytes = saved.pageBytes;
});
afterEach(() => {
    loggerSpies.forEach((spy) => spy.mockRestore());
    env.ERP_INTEGRATION_BASE_URL = saved.base;
    env.ERP_INTEGRATION_API_KEY = saved.key;
    env.isProduction = saved.prod;
    catalogLimits.timeoutMs = saved.timeout;
    catalogLimits.maxBodyBytes = saved.bytes;
    catalogLimits.maxPageBodyBytes = saved.pageBytes;
});

type ListQuery = Parameters<typeof listFinishedGoods>[0];
const query = (over: Record<string, unknown> = {}) => ({ page: 1, take: 25, ...over }) as ListQuery;

// Both reads share one outbound path, so the transport cases run once for each read.
type Read = { name: string; path: string; cap: "maxBodyBytes" | "maxPageBodyBytes"; call: () => Promise<unknown>; ok: () => Response };
const reads: Read[] = [
    { name: "page", path: PAGE_PATH, cap: "maxPageBodyBytes", call: () => listFinishedGoods(query()), ok: () => json(pageBody([row()])) },
    { name: "filter options", path: OPTIONS_PATH, cap: "maxBodyBytes", call: () => listFinishedGoodsFilterOptions(), ok: () => json(optionsBody()) },
];

const failureOf = async (call: () => Promise<unknown>) => {
    try { await call(); } catch (e) { return e as AppError; }
    throw new Error("expected the read to reject");
};
const expectCode = async (call: () => Promise<unknown>, status: number, code: string) => {
    const err = await failureOf(call);
    expect(err).toBeInstanceOf(AppError);
    expect(err.statusCode).toBe(status);
    expect(err.code).toBe(code);
    return err;
};

describe("limits", () => {
    test("the default budget is five seconds and the body cap is bounded", () => {
        expect(saved.timeout).toBe(5000);
        expect(saved.bytes).toBe(1024 * 1024);
        expect(saved.pageBytes).toBe(2 * 1024 * 1024);
    });
});

describe.each(reads)("$name read: configuration is checked at call time", ({ path, call, ok }) => {
    test("a missing base URL is 503 and sends no request", async () => {
        env.ERP_INTEGRATION_BASE_URL = "";
        await expectCode(call, 503, "ERP_CATALOG_UNAVAILABLE");
        expect(seen).toHaveLength(0);
    });

    test("a missing key is 503 and sends no request", async () => {
        env.ERP_INTEGRATION_API_KEY = "";
        await expectCode(call, 503, "ERP_CATALOG_UNAVAILABLE");
        expect(seen).toHaveLength(0);
    });

    test.each([
        ["not a url", "not a url"],
        ["a scheme other than http and https", "ftp://127.0.0.1:21"],
        ["http on a public host", "http://erp.example.com"],
        ["credentials in the origin", "http://user:pass@127.0.0.1:3000"],
        ["an API path", "http://127.0.0.1:3000/api/integration/v1"],
        ["a query", "http://127.0.0.1:3000/?a=1"],
        ["a fragment", "http://127.0.0.1:3000/#x"],
    ])("an invalid base URL (%s) is 503 and sends no request", async (_name, value) => {
        env.ERP_INTEGRATION_BASE_URL = value;
        await expectCode(call, 503, "ERP_CATALOG_UNAVAILABLE");
        expect(seen).toHaveLength(0);
    });

    test("a key with whitespace or control characters is 503 and sends no request", async () => {
        env.ERP_INTEGRATION_API_KEY = "bad key\r\nX-Injected: 1";
        await expectCode(call, 503, "ERP_CATALOG_UNAVAILABLE");
        expect(seen).toHaveLength(0);
    });

    test("production accepts HTTPS only, even on loopback", async () => {
        env.isProduction = true;
        await expectCode(call, 503, "ERP_CATALOG_UNAVAILABLE");
        expect(seen).toHaveLength(0);
    });

    test.each([
        ["localhost", "http://localhost:4010", "localhost:4010"],
        ["the IPv6 loopback", "http://[::1]:4010", "[::1]:4010"],
    ])("http on %s is admitted outside production", async (_name, base, host) => {
        const fetchSpy = spyOn(globalThis, "fetch").mockImplementation((async () => ok()) as never);
        try {
            env.ERP_INTEGRATION_BASE_URL = base;
            await call();
            expect(fetchSpy).toHaveBeenCalledTimes(1);
            const called = new URL(String(fetchSpy.mock.calls[0]?.[0]));
            expect(called.host).toBe(host);
            expect(called.pathname).toBe(path);
        } finally { fetchSpy.mockRestore(); }
    });

    test("http on a non-loopback IPv6 address is 503 and sends no request", async () => {
        const fetchSpy = spyOn(globalThis, "fetch").mockImplementation((async () => ok()) as never);
        try {
            env.ERP_INTEGRATION_BASE_URL = "http://[2001:db8::1]:4010";
            await expectCode(call, 503, "ERP_CATALOG_UNAVAILABLE");
            expect(fetchSpy).not.toHaveBeenCalled();
        } finally { fetchSpy.mockRestore(); }
    });

    test("a trailing slash on the origin is accepted and the path stays fixed", async () => {
        env.ERP_INTEGRATION_BASE_URL = `${origin}/`;
        await call();
        expect(seen[0]?.path).toBe(path);
    });

    test("sends one GET with the bearer key and JSON accept, and never retries", async () => {
        await call();
        expect(seen).toHaveLength(1);
        expect(seen[0]?.method).toBe("GET");
        expect(seen[0]?.path).toBe(path);
        expect(seen[0]?.authorization).toBe(`Bearer ${API_KEY}`);
        expect(seen[0]?.accept).toContain("application/json");
    });
});

describe.each(reads)("$name read: ERP status, size, time, and isolation", ({ call, cap }) => {
    test.each([429, 500, 502, 503, 504])("ERP %i is 503 ERP_CATALOG_UNAVAILABLE", async (status) => {
        respond = () => json({ message: UPSTREAM_SECRET }, status);
        await expectCode(call, 503, "ERP_CATALOG_UNAVAILABLE");
    });

    test.each([400, 401, 403, 404, 409, 418])("ERP %i is 502 ERP_CATALOG_BAD_RESPONSE", async (status) => {
        respond = () => json({ message: UPSTREAM_SECRET }, status);
        await expectCode(call, 502, "ERP_CATALOG_BAD_RESPONSE");
    });

    test("an unexpected ERP 422 is 502, never a DRP validation error", async () => {
        respond = () => json({ success: false, code: "VALIDATION_ERROR", message: UPSTREAM_SECRET, details: [{ path: ["page"], message: UPSTREAM_SECRET }] }, 422);
        const err = await expectCode(call, 502, "ERP_CATALOG_BAD_RESPONSE");
        expect(JSON.stringify({ m: err.message, e: err })).not.toContain(UPSTREAM_SECRET);
    });

    test("an ERP 422 that blames the cursor is still 502", async () => {
        respond = () => json({ code: "VALIDATION_ERROR", details: [{ path: ["cursor"] }] }, 422);
        await expectCode(call, 502, "ERP_CATALOG_BAD_RESPONSE");
    });

    test.each([301, 302, 307, 308])("a %i redirect is refused and never followed", async (status) => {
        let followed = 0;
        const target = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: () => { followed += 1; return json(pageBody([row()])); } });
        try {
            respond = () => new Response(null, { status, headers: { location: `http://127.0.0.1:${target.port}/x` } });
            await expectCode(call, 502, "ERP_CATALOG_BAD_RESPONSE");
            expect(followed).toBe(0);
        } finally { target.stop(true); }
    });

    test("a success status other than 200 is 502", async () => {
        respond = () => new Response(null, { status: 204 });
        await expectCode(call, 502, "ERP_CATALOG_BAD_RESPONSE");
    });

    test("an unreachable ERP is 503", async () => {
        const closed = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: () => json({}) });
        env.ERP_INTEGRATION_BASE_URL = `http://127.0.0.1:${closed.port}`;
        closed.stop(true);
        await expectCode(call, 503, "ERP_CATALOG_UNAVAILABLE");
    });

    test.each([
        ["a body that is not JSON", () => new Response("not json", { status: 200 })],
        ["a JSON array", () => json([])],
        ["status other than success", () => json({ status: "error", data: {} })],
        ["a missing data object", () => json({ status: "success" })],
    ])("%s is 502", async (_name, build) => {
        respond = build;
        await expectCode(call, 502, "ERP_CATALOG_BAD_RESPONSE");
    });

    test("a declared Content-Length over the cap is 502", async () => {
        catalogLimits[cap] = 1024;
        respond = () => new Response("{}", { status: 200, headers: { "content-type": "application/json", "content-length": "5000" } });
        await expectCode(call, 502, "ERP_CATALOG_BAD_RESPONSE");
    });

    test("an endless streamed body over the cap is 502 at the cap, not 503 at the budget", async () => {
        catalogLimits[cap] = 4096;
        const chunk = new Uint8Array(1024).fill(32);
        respond = () => new Response(new ReadableStream<Uint8Array>({
            async pull(controller) { await Bun.sleep(5); controller.enqueue(chunk); },
        }), { status: 200, headers: { "content-type": "application/json" } });
        const started = performance.now();
        await expectCode(call, 502, "ERP_CATALOG_BAD_RESPONSE");
        expect(performance.now() - started).toBeLessThan(2000);
    });

    test("a slow ERP that has not sent headers is 503 at the budget", async () => {
        catalogLimits.timeoutMs = 250;
        respond = async () => { await Bun.sleep(1500); return json(pageBody([row()])); };
        const started = performance.now();
        await expectCode(call, 503, "ERP_CATALOG_UNAVAILABLE");
        expect(performance.now() - started).toBeLessThan(1200);
    });

    test("an ERP that sends headers and then stalls the body is 503 at the budget", async () => {
        catalogLimits.timeoutMs = 250;
        respond = () => new Response(new ReadableStream<Uint8Array>({
            start(controller) { controller.enqueue(new TextEncoder().encode('{"status":"succ')); },
            pull() { return new Promise(() => undefined); },
        }), { status: 200, headers: { "content-type": "application/json" } });
        const started = performance.now();
        await expectCode(call, 503, "ERP_CATALOG_UNAVAILABLE");
        expect(performance.now() - started).toBeLessThan(1200);
    });

    test("an ERP that drips the body past the budget is 503", async () => {
        catalogLimits.timeoutMs = 300;
        respond = () => new Response(new ReadableStream<Uint8Array>({
            async pull(controller) { await Bun.sleep(100); controller.enqueue(new TextEncoder().encode(" ")); },
        }), { status: 200, headers: { "content-type": "application/json" } });
        const started = performance.now();
        await expectCode(call, 503, "ERP_CATALOG_UNAVAILABLE");
        expect(performance.now() - started).toBeLessThan(1500);
    });

    test.each([
        ["an ERP 500", () => json({ message: UPSTREAM_SECRET, key: API_KEY }, 500), 503, "ERP_CATALOG_UNAVAILABLE"],
        ["an ERP 403", () => json({ message: UPSTREAM_SECRET, key: API_KEY }, 403), 502, "ERP_CATALOG_BAD_RESPONSE"],
        ["an ERP 422", () => json({ message: UPSTREAM_SECRET, key: API_KEY }, 422), 502, "ERP_CATALOG_BAD_RESPONSE"],
        ["an invalid payload", () => new Response(`${UPSTREAM_SECRET} ${API_KEY}`, { status: 200 }), 502, "ERP_CATALOG_BAD_RESPONSE"],
    ] as const)("%s leaks neither the key, the origin, nor the upstream body to the caller or the logs", async (_name, build, status, code) => {
        respond = build;
        const err = await expectCode(call, status, code);
        const visible = JSON.stringify({ message: err.message, code: err.code, own: Object.getOwnPropertyNames(err).map((k) => (err as unknown as Record<string, unknown>)[k]) });
        expect(logged.length).toBeGreaterThan(0);
        for (const secret of [API_KEY, UPSTREAM_SECRET, origin, "127.0.0.1"]) {
            expect(visible).not.toContain(secret);
            expect(JSON.stringify(logged)).not.toContain(secret);
        }
    });

    test("an invalid config never echoes the configured value", async () => {
        env.ERP_INTEGRATION_BASE_URL = `http://user:${API_KEY}@127.0.0.1:3000`;
        const err = await expectCode(call, 503, "ERP_CATALOG_UNAVAILABLE");
        expect(JSON.stringify({ m: err.message, e: err })).not.toContain(API_KEY);
    });
});

describe("page read: the forwarded request", () => {
    test("forwards exactly page, take, search, category_slug, size, status, and gender", async () => {
        // Page 2 of 1 matching row is out of range: an empty page with the real total.
        respond = () => json(pageBody([], 1, 2, 10));
        await listFinishedGoods(query({ page: 2, take: 10, search: "Alpha", category_slug: "parfum", size: 100, status: "DISCONTINUE", gender: "WOMEN" }));

        expect(seen).toHaveLength(1);
        expect(seen[0]?.path).toBe(PAGE_PATH);
        const params = new URLSearchParams(seen[0]?.search);
        expect([...params.keys()].sort()).toEqual(["category_slug", "gender", "page", "search", "size", "status", "take"]);
        expect(Object.fromEntries(params)).toEqual({
            page: "2", take: "10", search: "Alpha", category_slug: "parfum", size: "100", status: "DISCONTINUE", gender: "WOMEN",
        });
    });

    test("omits the absent optional filters and sends page and take", async () => {
        await listFinishedGoods(query());
        expect(Object.fromEntries(new URLSearchParams(seen[0]?.search))).toEqual({ page: "1", take: "25" });
    });

    test("never forwards a key outside the allow-list, even if the caller object holds one", async () => {
        await listFinishedGoods(query({ cursor: "YWJj", trash: "true", id: 7 }));
        expect([...new URLSearchParams(seen[0]?.search).keys()].sort()).toEqual(["page", "take"]);
    });

    test("encodes search and slug characters instead of building the URL by hand", async () => {
        await listFinishedGoods(query({ search: "a&take=100#x y%", category_slug: "a&page=9" }));
        const params = new URLSearchParams(seen[0]?.search);
        expect(params.get("search")).toBe("a&take=100#x y%");
        expect(params.get("category_slug")).toBe("a&page=9");
        expect(params.get("take")).toBe("25");
        expect(params.get("page")).toBe("1");
    });

    test("a search by code or name is forwarded as supplied (AC8)", async () => {
        await listFinishedGoods(query({ search: "FG-001" }));
        await listFinishedGoods(query({ search: "Product Alpha" }));
        expect(seen.map((s) => new URLSearchParams(s.search).get("search"))).toEqual(["FG-001", "Product Alpha"]);
    });

    test("does not call the filter options path", async () => {
        await listFinishedGoods(query());
        expect(seen.map((s) => s.path)).toEqual([PAGE_PATH]);
    });
});

describe("page read: the mapped list", () => {
    test("returns items, total, page, take, and the validated query, with contract fields only", async () => {
        respond = () => json(pageBody([
            row({ slug: "fg-002", code: "FG-002", status: "DISCONTINUE", size: null, unit: null, category: null }),
            row({ slug: "fg-001", gender: "MEN", is_others: true }),
        ], 63, 1, 2));
        const input = query({ take: 2, search: "Alpha", status: "DISCONTINUE" });

        const result = await listFinishedGoods(input);

        expect(ResponseFinishedGoodsListSchema.safeParse(result).success).toBe(true);
        expect(Object.keys(result).sort()).toEqual(["items", "page", "query", "take", "total"]);
        expect(result.total).toBe(63);
        expect(result.page).toBe(1);
        expect(result.take).toBe(2);
        expect(result.query).toEqual(input);
        expect(result.items.map((i) => i.slug)).toEqual(["fg-002", "fg-001"]);
        expect(result.items[0]).toEqual({ slug: "fg-002", code: "FG-002", name: "Product Alpha", size: null, unit: null, gender: "UNISEX", is_others: false, status: "DISCONTINUE", category: null });
        expect(JSON.stringify(result)).not.toContain("deleted_at");
        expect(JSON.stringify(result)).not.toContain("next_cursor");
    });

    test.each([
        ["the first page", 1, 25, 63, 25],
        ["a middle page", 2, 25, 63, 25],
        ["a partial last page", 3, 25, 63, 13],
        ["an exact last page", 2, 25, 50, 25],
        ["a page past the total", 5, 25, 63, 0],
        ["the page right after the last item", 4, 25, 75, 0],
        ["an empty result", 1, 25, 0, 0],
        ["the largest take", 1, 500, 800, 500],
    ])("%s has the exact item count", async (_name, pageNo, take, total, count) => {
        const items = Array.from({ length: count }, (_, i) => row({ slug: `fg-${i}`, code: `FG-${i}` }));
        respond = () => json(pageBody(items, total, pageNo, take));
        const result = await listFinishedGoods(query({ page: pageNo, take }));
        expect(result.items).toHaveLength(count);
        expect(result.total).toBe(total);
        expect(result.page).toBe(pageNo);
        expect(result.take).toBe(take);
        expect(ResponseFinishedGoodsListSchema.safeParse(result).success).toBe(true);
    });

    test("keeps an ERP status value the DRP does not know and does not drop the discontinued row (AC7)", async () => {
        respond = () => json(pageBody([row({ status: "DISCONTINUE" }), row({ slug: "fg-2", status: "FUTURE_STATUS" })], 2));
        const result = await listFinishedGoods(query());
        expect(result.items.map((i) => i.status)).toEqual(["DISCONTINUE", "FUTURE_STATUS"]);
    });

    test("accepts a worst-case 500-row page whose JSON escapes make the body 1 to 2 MiB", async () => {
        // Control characters take six bytes each in JSON, so 500 valid rows can pass the old 1 MiB cap.
        const items = Array.from({ length: 500 }, (_, i) => row({ slug: `fg-${i}`, code: `FG-${i}`, name: "\u0001".repeat(500) }));
        const text = JSON.stringify(pageBody(items, 500, 1, 500));
        const bytes = new TextEncoder().encode(text).byteLength;
        expect(bytes).toBeGreaterThan(1024 * 1024);
        expect(bytes).toBeLessThan(2 * 1024 * 1024);
        respond = () => new Response(text, { status: 200, headers: { "content-type": "application/json" } });

        const result = await listFinishedGoods(query({ take: 500 }));

        expect(result.items).toHaveLength(500);
        expect(result.items[499]?.name).toBe("\u0001".repeat(500));
        expect(ResponseFinishedGoodsListSchema.safeParse(result).success).toBe(true);
    });

    test("is repeatable: the same request returns the same list", async () => {
        const first = await listFinishedGoods(query({ search: "a" }));
        const second = await listFinishedGoods(query({ search: "a" }));
        expect(second).toEqual(first);
        expect(seen).toHaveLength(2);
    });
});

describe("page read: malformed upstream list is 502", () => {
    const bad = (name: string, build: () => unknown, over: Record<string, unknown> = {}) =>
        [name, build, over] as const;

    test.each([
        bad("a missing total", () => ({ status: "success", data: { items: [], page: 1, take: 25 } })),
        bad("a fractional total", () => pageBody([], 1.5)),
        bad("a negative total", () => pageBody([], -1)),
        bad("a total over int32", () => pageBody([], 2147483648)),
        bad("a string total", () => ({ status: "success", data: { items: [], total: "0", page: 1, take: 25 } })),
        bad("a missing page", () => ({ status: "success", data: { items: [], total: 0, take: 25 } })),
        bad("a missing take", () => ({ status: "success", data: { items: [], total: 0, page: 1 } })),
        bad("items that are not an array", () => ({ status: "success", data: { items: "x", total: 0, page: 1, take: 25 } })),
        bad("an unknown key in data", () => ({ status: "success", data: { items: [], total: 0, page: 1, take: 25, next_cursor: null } })),
        bad("a page that differs from the requested page", () => pageBody([], 0, 2, 25)),
        bad("a take that differs from the requested take", () => pageBody([], 0, 1, 50)),
        bad("fewer items than the total needs on the first page", () => pageBody([row()], 10)),
        bad("more items than the total", () => pageBody([row({ slug: "a" }), row({ slug: "b" })], 1)),
        bad("items on a page past the total", () => pageBody([row()], 10, 5), { page: 5 }),
        bad("a short last page", () => pageBody([row()], 63, 3), { page: 3 }),
        bad("a long last page", () => pageBody(Array.from({ length: 20 }, (_, i) => row({ slug: `s${i}` })), 63, 3), { page: 3 }),
        bad("more rows than the requested take", () => pageBody([row({ slug: "a" }), row({ slug: "b" }), row({ slug: "c" })], 3, 1, 2), { take: 2 }),
        bad("501 rows", () => pageBody(Array.from({ length: 501 }, (_, i) => row({ slug: `s${i}` })), 501, 1, 500), { take: 500 }),
        bad("a row without slug", () => pageBody([row({ slug: undefined })])),
        bad("a row with an empty slug", () => pageBody([row({ slug: "" })])),
        bad("a row with a numeric code", () => pageBody([row({ code: 5 })])),
        bad("a row with a string size", () => pageBody([row({ size: "100" })])),
        bad("a row with a non-boolean is_others", () => pageBody([row({ is_others: "false" })])),
        bad("a row with an empty status", () => pageBody([row({ status: "" })])),
        bad("a row with an empty gender", () => pageBody([row({ gender: "" })])),
        bad("a row without deleted_at", () => pageBody([row({ deleted_at: undefined })])),
        bad("a row with an extra field", () => pageBody([row({ internal_cost: 99 })])),
        bad("a row with an id", () => pageBody([row({ id: 7 })])),
        bad("a string over the field bound", () => pageBody([row({ name: "x".repeat(10_000) })])),
    ])("%s", async (_name, build, over) => {
        respond = () => json(build());
        await expectCode(() => listFinishedGoods(query(over)), 502, "ERP_CATALOG_BAD_RESPONSE");
    });

    test.each([
        ["an ISO date-time", "2026-11-01T00:00:00.000Z"],
        ["a non-date string", "yesterday"],
        ["an empty string", ""],
        ["a number", 5],
    ])("a deleted row (deleted_at as %s) is 502 and is not filtered out", async (_name, deleted_at) => {
        respond = () => json(pageBody([row({ slug: "fg-1" }), row({ slug: "fg-2", deleted_at })], 2));
        await expectCode(() => listFinishedGoods(query()), 502, "ERP_CATALOG_BAD_RESPONSE");
    });

    test("ignores extra fields beside status and data in the envelope", async () => {
        respond = () => json({ ...pageBody([row()]), request_id: "r-1" });
        expect((await listFinishedGoods(query())).items).toHaveLength(1);
    });
});

describe("per-path body caps", () => {
    const declared = (bytes: number) => () =>
        new Response("{}", { status: 200, headers: { "content-type": "application/json", "content-length": String(bytes) } });

    test("the options read keeps 1 MiB: a declared 1.5 MiB body is 502", async () => {
        respond = declared(1.5 * 1024 * 1024);
        await expectCode(() => listFinishedGoodsFilterOptions(), 502, "ERP_CATALOG_BAD_RESPONSE");
    });

    test("the page read rejects a declared body over 2 MiB as 502", async () => {
        respond = declared(2 * 1024 * 1024 + 1);
        await expectCode(() => listFinishedGoods(query()), 502, "ERP_CATALOG_BAD_RESPONSE");
    });

    test("the page read rejects a streamed body over 2 MiB at the cap", async () => {
        const chunk = new Uint8Array(256 * 1024).fill(32);
        let sent = 0;
        respond = () => new Response(new ReadableStream<Uint8Array>({
            async pull(controller) { await Bun.sleep(5); sent += chunk.byteLength; controller.enqueue(chunk); },
        }), { status: 200, headers: { "content-type": "application/json" } });
        await expectCode(() => listFinishedGoods(query()), 502, "ERP_CATALOG_BAD_RESPONSE");
        expect(sent).toBeLessThan(4 * 1024 * 1024);
    });
});

describe("filter options read", () => {
    test("sends no query string and no filter parameter", async () => {
        await listFinishedGoodsFilterOptions();
        expect(seen).toHaveLength(1);
        expect(seen[0]?.path).toBe(OPTIONS_PATH);
        expect(seen[0]?.search).toBe("");
    });

    test("returns categories and sizes only, in ERP order", async () => {
        const result = await listFinishedGoodsFilterOptions();
        expect(ResponseFinishedGoodsFilterOptionsSchema.safeParse(result).success).toBe(true);
        expect(result).toEqual(optionsData());
        expect(Object.keys(result).sort()).toEqual(["categories", "sizes"]);
    });

    test("an empty master is a valid result", async () => {
        respond = () => json(optionsBody({ categories: [], sizes: [] }));
        expect(await listFinishedGoodsFilterOptions()).toEqual({ categories: [], sizes: [] });
    });

    test("accepts the largest selector, 500 entries each", async () => {
        respond = () => json(optionsBody({
            categories: Array.from({ length: 500 }, (_, i) => ({ slug: `c-${i}`, name: `C ${i}` })),
            sizes: Array.from({ length: 500 }, (_, i) => i + 1),
        }));
        const result = await listFinishedGoodsFilterOptions();
        expect(result.categories).toHaveLength(500);
        expect(result.sizes).toHaveLength(500);
    });

    test("ignores extra fields beside status and data in the envelope", async () => {
        respond = () => json({ ...optionsBody(), request_id: "r-1" });
        expect((await listFinishedGoodsFilterOptions()).sizes).toEqual([30, 100]);
    });

    test.each([
        ["a missing categories array", { sizes: [1] }],
        ["a missing sizes array", { categories: [] }],
        ["categories that are not an array", { categories: "x", sizes: [] }],
        ["a category without a slug", { categories: [{ name: "Parfum" }], sizes: [] }],
        ["a category with an empty name", { categories: [{ slug: "p", name: "" }], sizes: [] }],
        ["a category slug over 100 characters", { categories: [{ slug: "s".repeat(101), name: "P" }], sizes: [] }],
        ["a category with an extra field", { categories: [{ slug: "p", name: "P", id: 1 }], sizes: [] }],
        ["a fractional size", { categories: [], sizes: [1.5] }],
        ["a zero size", { categories: [], sizes: [0] }],
        ["a negative size", { categories: [], sizes: [-1] }],
        ["a string size", { categories: [], sizes: ["100"] }],
        ["a size over int32", { categories: [], sizes: [2147483648] }],
        ["501 categories", { categories: Array.from({ length: 501 }, (_, i) => ({ slug: `c-${i}`, name: "C" })), sizes: [] }],
        ["501 sizes", { categories: [], sizes: Array.from({ length: 501 }, (_, i) => i + 1) }],
        ["an unknown key in data", { categories: [], sizes: [], statuses: ["ACTIVE"] }],
    ])("%s is 502", async (_name, data) => {
        respond = () => json(optionsBody(data));
        await expectCode(() => listFinishedGoodsFilterOptions(), 502, "ERP_CATALOG_BAD_RESPONSE");
    });

    test("a page body on the options path is 502", async () => {
        respond = () => json(pageBody([row()]));
        await expectCode(() => listFinishedGoodsFilterOptions(), 502, "ERP_CATALOG_BAD_RESPONSE");
    });

    test("an options failure does not affect the next page read, and the reverse", async () => {
        respond = (req) => new URL(req.url).pathname === OPTIONS_PATH ? json({ message: UPSTREAM_SECRET }, 500) : json(pageBody([row()]));
        await expectCode(() => listFinishedGoodsFilterOptions(), 503, "ERP_CATALOG_UNAVAILABLE");
        expect((await listFinishedGoods(query())).items).toHaveLength(1);

        respond = (req) => new URL(req.url).pathname === PAGE_PATH ? json({ message: UPSTREAM_SECRET }, 500) : json(optionsBody());
        await expectCode(() => listFinishedGoods(query()), 503, "ERP_CATALOG_UNAVAILABLE");
        expect((await listFinishedGoodsFilterOptions()).sizes).toEqual([30, 100]);
    });
});
