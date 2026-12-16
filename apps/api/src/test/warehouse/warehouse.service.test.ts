import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import { env } from "../../config/env.js";
import { logger } from "../../lib/logger.js";
import { AppError } from "../../lib/errors.js";
import {
    ResponseWarehouseDetailSchema,
    ResponseWarehouseListSchema,
} from "../../modules/application/warehouse/warehouse.schema.js";
import {
    getWarehouse,
    listWarehouses,
    warehouseLimits,
} from "../../modules/application/warehouse/warehouse.service.js";

// The ERP side is a fetch spy: no live ERP, no real key (plan T9).
const ORIGIN = "http://127.0.0.1:4010";
const API_KEY = "erp-key-STANDIN-0123456789abcdef";
const UPSTREAM_SECRET = "UPSTREAM-INTERNAL-DETAIL-10.0.0.7";
const LIST_PATH = "/api/integration/v1/warehouses";

type FetchCall = { url: string; init: RequestInit | undefined };
let calls: FetchCall[] = [];
let respond: (url: string, init: RequestInit | undefined) => Response | Promise<Response>;
let fetchSpy: ReturnType<typeof spyOn<typeof globalThis, "fetch">>;

const row = (over: Record<string, unknown> = {}) => ({
    slug: "gudang-a", name: "Gudang A", type: ["FINISH_GOODS"], address: "Jl. Mawar 1", latitude: -6.2, longitude: 106.8,
    updated_at: "2026-11-01T03:04:05.000Z", ...over,
});
const outlet = (over: Record<string, unknown> = {}) => ({ slug: "outlet-a", code: "OUT-A", name: "Outlet A", type: "RETAIL", priority: 1, ...over });
const detail = (over: Record<string, unknown> = {}) => ({
    slug: "gudang-a", name: "Gudang A", type: ["FINISH_GOODS", "RAW_MATERIAL"], stock_role: "STANDARD", address: null, latitude: null, longitude: null,
    created_at: "2026-10-01T00:00:00.000Z", updated_at: "2026-11-01T03:04:05.000Z", outlets: [outlet()], ...over,
});
const pageBody = (items: unknown[], total = items.length, page = 1, take = 25) => ({ status: "success", data: { items, total, page, take } });
const detailBody = (data: unknown = detail()) => ({ status: "success", data });
const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
    new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });

const saved = { base: env.ERP_INTEGRATION_BASE_URL, key: env.ERP_INTEGRATION_API_KEY, prod: env.isProduction, timeout: warehouseLimits.timeoutMs, list: warehouseLimits.maxListBodyBytes, detail: warehouseLimits.maxDetailBodyBytes };

let logged: unknown[] = [];
let loggerSpies: { mockRestore: () => void }[] = [];

const restoreLimits = () => {
    warehouseLimits.timeoutMs = saved.timeout;
    warehouseLimits.maxListBodyBytes = saved.list;
    warehouseLimits.maxDetailBodyBytes = saved.detail;
};

beforeEach(() => {
    logged = [];
    loggerSpies = (["warn", "error", "info", "debug", "http"] as const).map((level) =>
        spyOn(logger, level).mockImplementation(((...args: unknown[]) => { logged.push(args); return logger; }) as never));
    calls = [];
    respond = () => json(pageBody([row()]));
    fetchSpy = spyOn(globalThis, "fetch").mockImplementation((async (input: unknown, init?: RequestInit) => {
        const url = String(input);
        calls.push({ url, init });
        return respond(url, init);
    }) as never);
    env.ERP_INTEGRATION_BASE_URL = ORIGIN;
    env.ERP_INTEGRATION_API_KEY = API_KEY;
    env.isProduction = false;
    restoreLimits();
});
afterEach(() => {
    fetchSpy.mockRestore();
    loggerSpies.forEach((spy) => spy.mockRestore());
    env.ERP_INTEGRATION_BASE_URL = saved.base;
    env.ERP_INTEGRATION_API_KEY = saved.key;
    env.isProduction = saved.prod;
    restoreLimits();
});

type ListQuery = Parameters<typeof listWarehouses>[0];
const query = (over: Record<string, unknown> = {}) => ({ page: 1, take: 25, sortBy: "updated_at", sortOrder: "desc", ...over }) as ListQuery;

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

const list = () => listWarehouses(query());
const one = (slug = "gudang-a") => getWarehouse(slug);
const reads = [
    { name: "list", call: list, ok: () => json(pageBody([row()])), cap: "maxListBodyBytes" as const },
    { name: "detail", call: () => one(), ok: () => json(detailBody()), cap: "maxDetailBodyBytes" as const },
];

describe("limits", () => {
    test("the default budget is five seconds, the list cap 2 MiB, and the detail cap 1 MiB", () => {
        expect(saved.timeout).toBe(5000);
        expect(saved.list).toBe(2 * 1024 * 1024);
        expect(saved.detail).toBe(1024 * 1024);
    });
});

describe("the ERP request", () => {
    test("the list sends one GET to the exact URL with the bearer key", async () => {
        // Page 2 of 1 matching row is out of range: an empty page with the real total.
        respond = () => json(pageBody([], 1, 2, 10));
        await listWarehouses(query({ page: 2, take: 10, search: "Gudang", type: "RAW_MATERIAL", sortBy: "name", sortOrder: "asc" }));

        expect(calls).toHaveLength(1);
        const url = new URL(calls[0]!.url);
        expect(url.origin).toBe(ORIGIN);
        expect(url.pathname).toBe(LIST_PATH);
        expect(Object.fromEntries(url.searchParams)).toEqual({ page: "2", take: "10", search: "Gudang", type: "RAW_MATERIAL", sortBy: "name", sortOrder: "asc" });
        expect(calls[0]!.init?.method).toBe("GET");
        expect(calls[0]!.init?.redirect).toBe("manual");
        expect(calls[0]!.init?.headers).toEqual({ Authorization: `Bearer ${API_KEY}`, Accept: "application/json" });
    });

    test("the list omits an absent search and type", async () => {
        await list();
        expect(Object.fromEntries(new URL(calls[0]!.url).searchParams)).toEqual({ page: "1", take: "25", sortBy: "updated_at", sortOrder: "desc" });
    });

    test("the list never forwards a key outside the allow-list", async () => {
        await listWarehouses(query({ trash: "true", stock_role: "QC_INCOMING", cursor: "x", id: 7 }));
        expect([...new URL(calls[0]!.url).searchParams.keys()].sort()).toEqual(["page", "sortBy", "sortOrder", "take"]);
    });

    test("the list encodes search characters instead of building the query by hand", async () => {
        await listWarehouses(query({ search: "a&take=100#x y%" }));
        const params = new URL(calls[0]!.url).searchParams;
        expect(params.get("search")).toBe("a&take=100#x y%");
        expect(params.get("take")).toBe("25");
    });

    test("the detail sends one GET to the slug path with no query string", async () => {
        respond = () => json(detailBody());
        await one("gudang-a");

        expect(calls).toHaveLength(1);
        expect(calls[0]!.url).toBe(`${ORIGIN}${LIST_PATH}/gudang-a`);
        expect(calls[0]!.init?.method).toBe("GET");
        expect(calls[0]!.init?.headers).toEqual({ Authorization: `Bearer ${API_KEY}`, Accept: "application/json" });
    });

    // The service parses the slug first (F3), so a character that needs encoding never reaches the URL.
    test.each(["a/b", "a%2Fb", "a?x=1", "a#x", "a b"])("the detail rejects the slug %p and sends no request", async (slug) => {
        await expectCode(() => getWarehouse(slug), 422, "VALIDATION_ERROR");
        expect(calls).toHaveLength(0);
    });

    test("a trailing slash on the origin is accepted and the path stays fixed", async () => {
        env.ERP_INTEGRATION_BASE_URL = `${ORIGIN}/`;
        await list();
        expect(new URL(calls[0]!.url).pathname).toBe(LIST_PATH);
    });
});

describe.each(reads)("$name read: configuration is checked at call time", ({ call }) => {
    test.each([
        ["a missing base URL", () => { env.ERP_INTEGRATION_BASE_URL = ""; }],
        ["a missing key", () => { env.ERP_INTEGRATION_API_KEY = ""; }],
        ["a key with whitespace or control characters", () => { env.ERP_INTEGRATION_API_KEY = "bad key\r\nX-Injected: 1"; }],
        ["a base URL that is not a URL", () => { env.ERP_INTEGRATION_BASE_URL = "not a url"; }],
        ["http on a public host", () => { env.ERP_INTEGRATION_BASE_URL = "http://erp.example.com"; }],
        ["credentials in the origin", () => { env.ERP_INTEGRATION_BASE_URL = "http://user:pass@127.0.0.1:3000"; }],
        ["an API path in the origin", () => { env.ERP_INTEGRATION_BASE_URL = "http://127.0.0.1:3000/api/integration/v1"; }],
        ["http in production, even on loopback", () => { env.isProduction = true; }],
    ])("%s is 503 ERP_WAREHOUSE_UNAVAILABLE and sends no request", async (_name, arrange) => {
        arrange();
        await expectCode(call, 503, "ERP_WAREHOUSE_UNAVAILABLE");
        expect(fetchSpy).not.toHaveBeenCalled();
    });
});

describe.each(reads)("$name read: ERP status, size, time, and isolation", ({ call, cap }) => {
    test.each([429, 500, 502, 503, 504])("ERP %i is 503 ERP_WAREHOUSE_UNAVAILABLE", async (status) => {
        respond = () => json({ message: UPSTREAM_SECRET }, status);
        await expectCode(call, 503, "ERP_WAREHOUSE_UNAVAILABLE");
    });

    test.each([400, 401, 403, 409, 418, 422])("ERP %i is 502 ERP_WAREHOUSE_BAD_RESPONSE", async (status) => {
        respond = () => json({ message: UPSTREAM_SECRET }, status);
        await expectCode(call, 502, "ERP_WAREHOUSE_BAD_RESPONSE");
    });

    test.each([301, 302, 307, 308])("a %i redirect is refused", async (status) => {
        respond = () => new Response(null, { status, headers: { location: "http://127.0.0.1:1/x" } });
        await expectCode(call, 502, "ERP_WAREHOUSE_BAD_RESPONSE");
        expect(calls).toHaveLength(1);
    });

    test("a success status other than 200 is 502", async () => {
        respond = () => new Response(null, { status: 204 });
        await expectCode(call, 502, "ERP_WAREHOUSE_BAD_RESPONSE");
    });

    test("an unreachable ERP is 503", async () => {
        respond = () => { throw new TypeError(`connect ECONNREFUSED ${ORIGIN}`); };
        await expectCode(call, 503, "ERP_WAREHOUSE_UNAVAILABLE");
    });

    test("a slow ERP that has not sent headers is 503 at the budget (AC20, AC22)", async () => {
        warehouseLimits.timeoutMs = 100;
        respond = (_url, init) => new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
        });
        const started = performance.now();
        await expectCode(call, 503, "ERP_WAREHOUSE_UNAVAILABLE");
        expect(performance.now() - started).toBeLessThan(1000);
    });

    test("an ERP that sends headers and then stalls the body is 503 at the budget (AC20)", async () => {
        warehouseLimits.timeoutMs = 100;
        respond = () => new Response(new ReadableStream<Uint8Array>({
            start(controller) { controller.enqueue(new TextEncoder().encode('{"status":"succ')); },
            pull() { return new Promise(() => undefined); },
        }), { status: 200, headers: { "content-type": "application/json" } });
        const started = performance.now();
        await expectCode(call, 503, "ERP_WAREHOUSE_UNAVAILABLE");
        expect(performance.now() - started).toBeLessThan(1000);
    });

    test("a declared Content-Length over the cap is 502", async () => {
        warehouseLimits[cap] = 1024;
        respond = () => new Response("{}", { status: 200, headers: { "content-type": "application/json", "content-length": "5000" } });
        await expectCode(call, 502, "ERP_WAREHOUSE_BAD_RESPONSE");
    });

    test("an endless streamed body over the cap is 502 at the cap, not 503 at the budget", async () => {
        warehouseLimits[cap] = 4096;
        const chunk = new Uint8Array(1024).fill(32);
        respond = () => new Response(new ReadableStream<Uint8Array>({
            async pull(controller) { await Bun.sleep(2); controller.enqueue(chunk); },
        }), { status: 200, headers: { "content-type": "application/json" } });
        await expectCode(call, 502, "ERP_WAREHOUSE_BAD_RESPONSE");
    });

    test.each([
        ["a body that is not JSON", () => new Response("not json", { status: 200 })],
        ["a JSON array", () => json([])],
        ["status other than success", () => json({ status: "error", data: {} })],
        ["a missing data object", () => json({ status: "success" })],
    ])("%s is 502", async (_name, build) => {
        respond = build;
        await expectCode(call, 502, "ERP_WAREHOUSE_BAD_RESPONSE");
    });

    test.each([
        ["an ERP 500", () => json({ message: UPSTREAM_SECRET, key: API_KEY }, 500), 503, "ERP_WAREHOUSE_UNAVAILABLE"],
        ["an ERP 403", () => json({ message: UPSTREAM_SECRET, key: API_KEY }, 403), 502, "ERP_WAREHOUSE_BAD_RESPONSE"],
        ["an ERP 422", () => json({ message: UPSTREAM_SECRET, key: API_KEY }, 422), 502, "ERP_WAREHOUSE_BAD_RESPONSE"],
        ["an invalid payload", () => new Response(`${UPSTREAM_SECRET} ${API_KEY}`, { status: 200 }), 502, "ERP_WAREHOUSE_BAD_RESPONSE"],
        ["a body with an extra field", () => json({ ...pageBody([row()]), data: { items: [row({ updated_by: UPSTREAM_SECRET })], total: 1, page: 1, take: 25 } }), 502, "ERP_WAREHOUSE_BAD_RESPONSE"],
    ] as const)("%s leaks neither the key, the origin, nor the upstream body to the caller or the logs", async (_name, build, status, code) => {
        respond = build;
        const err = await expectCode(call, status, code);
        const visible = JSON.stringify({ message: err.message, code: err.code, own: Object.getOwnPropertyNames(err).map((k) => (err as unknown as Record<string, unknown>)[k]) });
        expect(logged.length).toBeGreaterThan(0);
        for (const secret of [API_KEY, UPSTREAM_SECRET, ORIGIN, "127.0.0.1"]) {
            expect(visible).not.toContain(secret);
            expect(JSON.stringify(logged)).not.toContain(secret);
        }
    });

    test("an invalid config never echoes the configured value", async () => {
        env.ERP_INTEGRATION_BASE_URL = `http://user:${API_KEY}@127.0.0.1:3000`;
        const err = await expectCode(call, 503, "ERP_WAREHOUSE_UNAVAILABLE");
        expect(JSON.stringify({ m: err.message, e: err, logged })).not.toContain(API_KEY);
    });
});

describe("list read: the mapped list", () => {
    test("returns items, total, page, take, and the validated query, with contract fields only", async () => {
        respond = () => json(pageBody([row({ slug: "gudang-b", type: ["RAW_MATERIAL", "FINISH_GOODS"], address: null, latitude: null, longitude: null }), row()], 63, 1, 2));
        const input = query({ take: 2, search: "Gudang", type: "FINISH_GOODS" });

        const result = await listWarehouses(input);

        expect(ResponseWarehouseListSchema.safeParse(JSON.parse(JSON.stringify(result))).success).toBe(true);
        expect(Object.keys(result).sort()).toEqual(["items", "page", "query", "take", "total"]);
        expect(result.total).toBe(63);
        expect(result.page).toBe(1);
        expect(result.take).toBe(2);
        expect(result.query).toEqual(input);
        expect(result.items.map((i) => i.slug)).toEqual(["gudang-b", "gudang-a"]);
        expect(result.items[0]?.type).toEqual(["RAW_MATERIAL", "FINISH_GOODS"]);
        expect(Object.keys(result.items[0] ?? {}).sort()).toEqual(["address", "latitude", "longitude", "name", "slug", "type", "updated_at"]);
        expect(JSON.stringify(result)).not.toContain("updated_by");
        expect(JSON.stringify(result)).not.toContain("deleted_at");
    });

    test.each([
        ["the first page", 1, 25, 63, 25],
        ["a middle page", 2, 25, 63, 25],
        ["a partial last page", 3, 25, 63, 13],
        ["an exact last page", 2, 25, 50, 25],
        ["a page past the total", 5, 25, 63, 0],
        ["an empty result", 1, 25, 0, 0],
        ["the largest take", 1, 500, 800, 500],
    ])("%s has the exact item count", async (_name, page, take, total, count) => {
        const items = Array.from({ length: count }, (_, i) => row({ slug: `g-${i}` }));
        respond = () => json(pageBody(items, total, page, take));
        const result = await listWarehouses(query({ page, take }));
        expect(result.items).toHaveLength(count);
        expect(result.total).toBe(total);
        expect(result.page).toBe(page);
        expect(result.take).toBe(take);
    });

    test("is repeatable: the same request returns the same list", async () => {
        const first = await listWarehouses(query({ search: "a" }));
        const second = await listWarehouses(query({ search: "a" }));
        expect(second).toEqual(first);
    });
});

describe("list read: malformed upstream list is 502", () => {
    const bad = (name: string, build: () => unknown, over: Record<string, unknown> = {}) => [name, build, over] as const;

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
        bad("more rows than the requested take", () => pageBody([row({ slug: "a" }), row({ slug: "b" }), row({ slug: "c" })], 3, 1, 2), { take: 2 }),
        bad("501 rows", () => pageBody(Array.from({ length: 501 }, (_, i) => row({ slug: `s${i}` })), 501, 1, 500), { take: 500 }),
        bad("a row with updated_by (AC19)", () => pageBody([row({ updated_by: "someone" })])),
        bad("a row with an id", () => pageBody([row({ id: 7 })])),
        bad("a row with deleted_at", () => pageBody([row({ deleted_at: null })])),
        bad("a row with an extra field", () => pageBody([row({ stock_role: "STANDARD" })])),
        bad("a row without a slug", () => pageBody([row({ slug: undefined })])),
        bad("a row with an empty slug", () => pageBody([row({ slug: "" })])),
        bad("a row with an empty type array", () => pageBody([row({ type: [] })])),
        bad("a row with a type that is not an array", () => pageBody([row({ type: "FINISH_GOODS" })])),
        bad("a row with an unknown type", () => pageBody([row({ type: ["COLD_STORAGE"] })])),
        bad("a row with a string latitude", () => pageBody([row({ latitude: "1" })])),
        bad("a row without updated_at", () => pageBody([row({ updated_at: undefined })])),
        bad("a row with an invalid updated_at", () => pageBody([row({ updated_at: "yesterday" })])),
    ])("%s", async (_name, build, over) => {
        respond = () => json(build());
        await expectCode(() => listWarehouses(query(over)), 502, "ERP_WAREHOUSE_BAD_RESPONSE");
    });

    test("ignores extra fields beside status and data in the envelope", async () => {
        respond = () => json({ ...pageBody([row()]), request_id: "r-1" });
        expect((await list()).items).toHaveLength(1);
    });
});

describe("detail read", () => {
    test("returns the warehouse with its outlets and contract fields only", async () => {
        respond = () => json(detailBody(detail({ outlets: [outlet(), outlet({ slug: "outlet-b", code: "OUT-B", type: "POPUP", priority: 2 })] })));

        const result = await one();

        expect(ResponseWarehouseDetailSchema.safeParse(JSON.parse(JSON.stringify(result))).success).toBe(true);
        expect(Object.keys(result).sort()).toEqual(["address", "created_at", "latitude", "longitude", "name", "outlets", "slug", "stock_role", "type", "updated_at"]);
        expect(result.type).toEqual(["FINISH_GOODS", "RAW_MATERIAL"]);
        expect(result.outlets.map((o) => o.slug)).toEqual(["outlet-a", "outlet-b"]);
        expect(JSON.stringify(result)).not.toContain("updated_by");
        expect(JSON.stringify(result)).not.toContain("deleted_at");
    });

    test("a warehouse with no outlets is valid", async () => {
        respond = () => json(detailBody(detail({ outlets: [] })));
        expect((await one()).outlets).toEqual([]);
    });

    test("accepts the largest outlet list, 500 entries", async () => {
        respond = () => json(detailBody(detail({ outlets: Array.from({ length: 500 }, (_, i) => outlet({ slug: `o-${i}`, code: `O-${i}` })) })));
        expect((await one()).outlets).toHaveLength(500);
    });

    test("an ERP 404 is 404 WAREHOUSE_NOT_FOUND with a fixed message (BR9)", async () => {
        respond = () => json({ success: false, code: "NOT_FOUND", message: UPSTREAM_SECRET }, 404);
        const err = await expectCode(() => one("missing"), 404, "WAREHOUSE_NOT_FOUND");
        expect(err.message).toBe("Gudang tidak ditemukan");
        expect(JSON.stringify({ m: err.message, e: err, logged })).not.toContain(UPSTREAM_SECRET);
    });

    test("an ERP 404 writes one warn line with the status and a reason, and no URL, key, or body (F2)", async () => {
        respond = () => json({ success: false, code: "NOT_FOUND", message: UPSTREAM_SECRET }, 404);
        await expectCode(() => one("missing"), 404, "WAREHOUSE_NOT_FOUND");

        const warns = logged.filter((args) => (args as unknown[])[0] === "ERP warehouse read failed");
        expect(warns).toHaveLength(1);
        expect((warns[0] as unknown[])[1]).toEqual({ reason: "not_found", upstream_status: 404 });
        for (const secret of [API_KEY, UPSTREAM_SECRET, ORIGIN, "127.0.0.1", "missing"]) {
            expect(JSON.stringify(logged)).not.toContain(secret);
        }
    });

    test.each([".", "..", "", "A", "a/b", "a_b"])("the detail rejects the slug %p with 422 before any ERP call (F3)", async (slug) => {
        await expectCode(() => getWarehouse(slug), 422, "VALIDATION_ERROR");
        expect(fetchSpy).not.toHaveBeenCalled();
    });

    test("an ERP 404 on the list is 502, never a not-found", async () => {
        respond = () => json({ message: UPSTREAM_SECRET }, 404);
        await expectCode(list, 502, "ERP_WAREHOUSE_BAD_RESPONSE");
    });

    test.each([
        ["updated_by (AC19)", { updated_by: "someone" }],
        ["id", { id: 7 }],
        ["deleted_at", { deleted_at: null }],
        ["an unknown field", { cost_center: "x" }],
        ["an empty type array", { type: [] }],
        ["an unknown type", { type: ["COLD_STORAGE"] }],
        ["an unknown stock_role", { stock_role: "OTHER" }],
        ["a missing created_at", { created_at: undefined }],
        ["an invalid updated_at", { updated_at: "yesterday" }],
        ["an outlet list that is not an array", { outlets: "x" }],
        ["501 outlets", { outlets: Array.from({ length: 501 }, (_, i) => outlet({ slug: `o-${i}` })) }],
        ["an outlet with an extra field", { outlets: [outlet({ updated_by: "x" })] }],
        ["an outlet with an unknown type", { outlets: [outlet({ type: "KIOSK" })] }],
        ["an outlet with a fractional priority", { outlets: [outlet({ priority: 1.5 })] }],
        ["a different slug than requested", { slug: "gudang-z" }],
    ])("a body with %s is 502", async (_name, over) => {
        respond = () => json(detailBody(detail(over)));
        await expectCode(() => one("gudang-a"), 502, "ERP_WAREHOUSE_BAD_RESPONSE");
    });

    test("a list body on the detail path is 502", async () => {
        respond = () => json(pageBody([row()]));
        await expectCode(() => one(), 502, "ERP_WAREHOUSE_BAD_RESPONSE");
    });

    test("a detail failure does not affect the next list read, and the reverse", async () => {
        respond = () => json({ message: UPSTREAM_SECRET }, 500);
        await expectCode(() => one(), 503, "ERP_WAREHOUSE_UNAVAILABLE");
        respond = () => json(pageBody([row()]));
        expect((await list()).items).toHaveLength(1);
        respond = () => json({ message: UPSTREAM_SECRET }, 500);
        await expectCode(list, 503, "ERP_WAREHOUSE_UNAVAILABLE");
        respond = () => json(detailBody());
        expect((await one()).slug).toBe("gudang-a");
    });
});
