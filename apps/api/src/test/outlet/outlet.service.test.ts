import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import { env } from "../../config/env.js";
import { logger } from "../../lib/logger.js";
import { AppError } from "../../lib/errors.js";
import {
    ResponseOutletDetailSchema,
    ResponseOutletListSchema,
} from "../../modules/application/outlet/outlet.schema.js";
import { getOutlet, listOutlets, outletLimits } from "../../modules/application/outlet/outlet.service.js";

// The ERP side is a fetch spy: no live ERP, no real key (plan T9).
const ORIGIN = "http://127.0.0.1:4010";
const API_KEY = "erp-key-STANDIN-0123456789abcdef";
const UPSTREAM_SECRET = "UPSTREAM-INTERNAL-DETAIL-10.0.0.7";
const LIST_PATH = "/api/integration/v1/outlets";

type FetchCall = { url: string; init: RequestInit | undefined };
let calls: FetchCall[] = [];
let respond: (url: string, init: RequestInit | undefined) => Response | Promise<Response>;
let fetchSpy: ReturnType<typeof spyOn<typeof globalThis, "fetch">>;

const supplier = (over: Record<string, unknown> = {}) => ({ slug: "gudang-a", name: "Gudang A", priority: 1, ...over });
const row = (over: Record<string, unknown> = {}) => ({
    slug: "outlet-a", code: "OUT-A", name: "Outlet A", type: "RETAIL", phone: "021-555", updated_at: "2026-11-01T03:04:05.000Z",
    suppliers: [supplier()], ...over,
});
const detail = (over: Record<string, unknown> = {}) => ({
    slug: "outlet-a", code: "OUT-A", name: "Outlet A", type: "RETAIL", phone: null, address: "Jl. Mawar 1", latitude: -6.2, longitude: 106.8,
    created_at: "2026-10-01T00:00:00.000Z", updated_at: "2026-11-01T03:04:05.000Z", suppliers: [supplier()], ...over,
});
const pageBody = (items: unknown[], total = items.length, page = 1, take = 25) => ({ status: "success", data: { items, total, page, take } });
const detailBody = (data: unknown = detail()) => ({ status: "success", data });
const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
    new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });

const saved = { base: env.ERP_INTEGRATION_BASE_URL, key: env.ERP_INTEGRATION_API_KEY, prod: env.isProduction, timeout: outletLimits.timeoutMs, list: outletLimits.maxListBodyBytes, detail: outletLimits.maxDetailBodyBytes };

let logged: unknown[] = [];
let loggerSpies: { mockRestore: () => void }[] = [];

const restoreLimits = () => {
    outletLimits.timeoutMs = saved.timeout;
    outletLimits.maxListBodyBytes = saved.list;
    outletLimits.maxDetailBodyBytes = saved.detail;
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

type ListQuery = Parameters<typeof listOutlets>[0];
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

const list = () => listOutlets(query());
const one = (code = "OUT-A") => getOutlet(code);
const reads = [
    { name: "list", call: list, cap: "maxListBodyBytes" as const },
    { name: "detail", call: () => one(), cap: "maxDetailBodyBytes" as const },
];

describe("limits", () => {
    test("the default budget is five seconds, the list cap 4 MiB, and the detail cap 1 MiB", () => {
        expect(saved.timeout).toBe(5000);
        expect(saved.list).toBe(4 * 1024 * 1024);
        expect(saved.detail).toBe(1024 * 1024);
    });
});

describe("the ERP request", () => {
    test("the list sends one GET to the exact URL with the bearer key", async () => {
        // Page 2 of 1 matching row is out of range: an empty page with the real total.
        respond = () => json(pageBody([], 1, 2, 10));
        await listOutlets(query({ page: 2, take: 10, search: "Outlet", type: "POPUP", sortBy: "name", sortOrder: "asc" }));

        expect(calls).toHaveLength(1);
        const url = new URL(calls[0]!.url);
        expect(url.origin).toBe(ORIGIN);
        expect(url.pathname).toBe(LIST_PATH);
        expect(Object.fromEntries(url.searchParams)).toEqual({ page: "2", take: "10", search: "Outlet", type: "POPUP", sortBy: "name", sortOrder: "asc" });
        expect(calls[0]!.init?.method).toBe("GET");
        expect(calls[0]!.init?.redirect).toBe("manual");
        expect(calls[0]!.init?.headers).toEqual({ Authorization: `Bearer ${API_KEY}`, Accept: "application/json" });
    });

    test("the list omits an absent search and type", async () => {
        await list();
        expect(Object.fromEntries(new URL(calls[0]!.url).searchParams)).toEqual({ page: "1", take: "25", sortBy: "updated_at", sortOrder: "desc" });
    });

    test("the list never forwards a key outside the allow-list", async () => {
        await listOutlets(query({ trash: "true", updated_since: "2026-01-01", cursor: "x", id: 7 }));
        expect([...new URL(calls[0]!.url).searchParams.keys()].sort()).toEqual(["page", "sortBy", "sortOrder", "take"]);
    });

    test("the list encodes search characters instead of building the query by hand", async () => {
        await listOutlets(query({ search: "a&take=100#x y%" }));
        const params = new URL(calls[0]!.url).searchParams;
        expect(params.get("search")).toBe("a&take=100#x y%");
        expect(params.get("take")).toBe("25");
    });

    test("the detail sends one GET to the code path with no query string", async () => {
        respond = () => json(detailBody());
        await one("OUT-A");

        expect(calls).toHaveLength(1);
        expect(calls[0]!.url).toBe(`${ORIGIN}${LIST_PATH}/OUT-A`);
        expect(calls[0]!.init?.method).toBe("GET");
        expect(calls[0]!.init?.headers).toEqual({ Authorization: `Bearer ${API_KEY}`, Accept: "application/json" });
    });

    // N5: the code is one path segment. A character that is legal in a code but special in a URL is encoded.
    test.each([
        ["A/B", "A%2FB"],
        ["%", "%25"],
        ["A%2FB", "A%252FB"],
        ["A?x=1", "A%3Fx%3D1"],
        ["A#x", "A%23x"],
        ["A\\B", "A%5CB"],
        ["Kode-é", "Kode-%C3%A9"],
    ])("the detail encodes the code %p as the one segment %p", async (code, segment) => {
        respond = () => json(detailBody(detail({ code })));
        await getOutlet(code);

        expect(calls).toHaveLength(1);
        expect(calls[0]!.url).toBe(`${ORIGIN}${LIST_PATH}/${segment}`);
        const url = new URL(calls[0]!.url);
        expect(url.pathname).toBe(`${LIST_PATH}/${segment}`);
        expect(url.search).toBe("");
        expect(url.hash).toBe("");
    });

    test.each([".", "..", "", "A B", "A\tB", "A\nB", "A\u0000B", "A".repeat(51)])(
        "the detail rejects the code %p with 422 and sends no request (AB4)",
        async (code) => {
            await expectCode(() => getOutlet(code), 422, "VALIDATION_ERROR");
            expect(fetchSpy).not.toHaveBeenCalled();
        },
    );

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
    ])("%s is 503 ERP_OUTLET_UNAVAILABLE and sends no request", async (_name, arrange) => {
        arrange();
        await expectCode(call, 503, "ERP_OUTLET_UNAVAILABLE");
        expect(fetchSpy).not.toHaveBeenCalled();
    });
});

describe.each(reads)("$name read: ERP status, size, time, and isolation", ({ call, cap }) => {
    test.each([429, 500, 502, 503, 504])("ERP %i is 503 ERP_OUTLET_UNAVAILABLE", async (status) => {
        respond = () => json({ message: UPSTREAM_SECRET }, status);
        await expectCode(call, 503, "ERP_OUTLET_UNAVAILABLE");
    });

    // AC6: a key without the outlet scope gets 403 from ERP. DRP shows a bad response, never a 403.
    test.each([400, 401, 403, 409, 418, 422])("ERP %i is 502 ERP_OUTLET_BAD_RESPONSE", async (status) => {
        respond = () => json({ message: UPSTREAM_SECRET }, status);
        await expectCode(call, 502, "ERP_OUTLET_BAD_RESPONSE");
    });

    test.each([301, 302, 307, 308])("a %i redirect is refused", async (status) => {
        respond = () => new Response(null, { status, headers: { location: "http://127.0.0.1:1/x" } });
        await expectCode(call, 502, "ERP_OUTLET_BAD_RESPONSE");
        expect(calls).toHaveLength(1);
    });

    test("a success status other than 200 is 502", async () => {
        respond = () => new Response(null, { status: 204 });
        await expectCode(call, 502, "ERP_OUTLET_BAD_RESPONSE");
    });

    test("an unreachable ERP is 503", async () => {
        respond = () => { throw new TypeError(`connect ECONNREFUSED ${ORIGIN}`); };
        await expectCode(call, 503, "ERP_OUTLET_UNAVAILABLE");
    });

    test("a slow ERP that has not sent headers is 503 at the budget (AC21, AC22)", async () => {
        outletLimits.timeoutMs = 100;
        respond = (_url, init) => new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
        });
        const started = performance.now();
        await expectCode(call, 503, "ERP_OUTLET_UNAVAILABLE");
        expect(performance.now() - started).toBeLessThan(1000);
    });

    test("an ERP that sends headers and then stalls the body is 503 at the budget (AC21)", async () => {
        outletLimits.timeoutMs = 100;
        respond = () => new Response(new ReadableStream<Uint8Array>({
            start(controller) { controller.enqueue(new TextEncoder().encode('{"status":"succ')); },
            pull() { return new Promise(() => undefined); },
        }), { status: 200, headers: { "content-type": "application/json" } });
        const started = performance.now();
        await expectCode(call, 503, "ERP_OUTLET_UNAVAILABLE");
        expect(performance.now() - started).toBeLessThan(1000);
    });

    test("a declared Content-Length over the cap is 502", async () => {
        outletLimits[cap] = 1024;
        respond = () => new Response("{}", { status: 200, headers: { "content-type": "application/json", "content-length": "5000" } });
        await expectCode(call, 502, "ERP_OUTLET_BAD_RESPONSE");
    });

    test("an endless streamed body over the cap is 502 at the cap, not 503 at the budget", async () => {
        outletLimits[cap] = 4096;
        const chunk = new Uint8Array(1024).fill(32);
        respond = () => new Response(new ReadableStream<Uint8Array>({
            async pull(controller) { await Bun.sleep(2); controller.enqueue(chunk); },
        }), { status: 200, headers: { "content-type": "application/json" } });
        await expectCode(call, 502, "ERP_OUTLET_BAD_RESPONSE");
    });

    test.each([
        ["a body that is not JSON", () => new Response("not json", { status: 200 })],
        ["a JSON array", () => json([])],
        ["status other than success", () => json({ status: "error", data: {} })],
        ["a missing data object", () => json({ status: "success" })],
    ])("%s is 502", async (_name, build) => {
        respond = build;
        await expectCode(call, 502, "ERP_OUTLET_BAD_RESPONSE");
    });

    test.each([
        ["an ERP 500", () => json({ message: UPSTREAM_SECRET, key: API_KEY }, 500), 503, "ERP_OUTLET_UNAVAILABLE"],
        ["an ERP 403", () => json({ message: UPSTREAM_SECRET, key: API_KEY }, 403), 502, "ERP_OUTLET_BAD_RESPONSE"],
        ["an ERP 422", () => json({ message: UPSTREAM_SECRET, key: API_KEY }, 422), 502, "ERP_OUTLET_BAD_RESPONSE"],
        ["an invalid payload", () => new Response(`${UPSTREAM_SECRET} ${API_KEY}`, { status: 200 }), 502, "ERP_OUTLET_BAD_RESPONSE"],
        ["a body with an extra field", () => json({ status: "success", data: { items: [row({ updated_by: UPSTREAM_SECRET })], total: 1, page: 1, take: 25 } }), 502, "ERP_OUTLET_BAD_RESPONSE"],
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
        const err = await expectCode(call, 503, "ERP_OUTLET_UNAVAILABLE");
        expect(JSON.stringify({ m: err.message, e: err, logged })).not.toContain(API_KEY);
    });
});

describe("list read: the mapped list", () => {
    test("returns items, total, page, take, and the validated query, with contract fields only", async () => {
        respond = () => json(pageBody([row({ slug: "outlet-b", code: "OUT-B", type: "ONLINE", phone: null, suppliers: [] }), row()], 63, 1, 2));
        const input = query({ take: 2, search: "Outlet", type: "RETAIL" });

        const result = await listOutlets(input);

        expect(ResponseOutletListSchema.safeParse(JSON.parse(JSON.stringify(result))).success).toBe(true);
        expect(Object.keys(result).sort()).toEqual(["items", "page", "query", "take", "total"]);
        expect(result.total).toBe(63);
        expect(result.page).toBe(1);
        expect(result.take).toBe(2);
        expect(result.query).toEqual(input);
        expect(result.items.map((i) => i.code)).toEqual(["OUT-B", "OUT-A"]);
        expect(result.items[0]?.suppliers).toEqual([]);
        expect(Object.keys(result.items[1] ?? {}).sort()).toEqual(["code", "name", "phone", "slug", "suppliers", "type", "updated_at"]);
        expect(JSON.stringify(result)).not.toContain("updated_by");
        expect(JSON.stringify(result)).not.toContain("deleted_at");
    });

    test("the echoed query drops absent filters", async () => {
        const result = await list();
        expect(result.query).toEqual({ page: 1, take: 25, sortBy: "updated_at", sortOrder: "desc" });
    });

    test("keeps the supplier order that ERP sends", async () => {
        const suppliers = [supplier({ slug: "z", name: "Z", priority: 1 }), supplier({ slug: "a", name: "A", priority: 2 })];
        respond = () => json(pageBody([row({ suppliers })]));
        expect((await list()).items[0]?.suppliers.map((s) => s.slug)).toEqual(["z", "a"]);
    });

    test("accepts a supplier list of exactly 100", async () => {
        const suppliers = Array.from({ length: 100 }, (_, i) => supplier({ slug: `g-${i}`, priority: i }));
        respond = () => json(pageBody([row({ suppliers })]));
        expect((await list()).items[0]?.suppliers).toHaveLength(100);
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
        const items = Array.from({ length: count }, (_, i) => row({ slug: `o-${i}`, code: `C-${i}` }));
        respond = () => json(pageBody(items, total, page, take));
        const result = await listOutlets(query({ page, take }));
        expect(result.items).toHaveLength(count);
        expect(result.total).toBe(total);
        expect(result.page).toBe(page);
        expect(result.take).toBe(take);
    });

    test("is repeatable: the same request returns the same list", async () => {
        const first = await listOutlets(query({ search: "a" }));
        const second = await listOutlets(query({ search: "a" }));
        expect(second).toEqual(first);
    });
});

describe("list read: malformed upstream list is 502", () => {
    const bad = (name: string, build: () => unknown, over: Record<string, unknown> = {}) => [name, build, over] as const;
    const tooMany = Array.from({ length: 101 }, (_, i) => supplier({ slug: `g-${i}`, priority: i }));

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
        bad("a row with 101 suppliers (AB6)", () => pageBody([row({ suppliers: tooMany })])),
        bad("a row with updated_by (AC20)", () => pageBody([row({ updated_by: "someone" })])),
        bad("a row with an id", () => pageBody([row({ id: 7 })])),
        bad("a row with deleted_at", () => pageBody([row({ deleted_at: null })])),
        bad("a row with an extra field", () => pageBody([row({ address: "x" })])),
        bad("a row without a slug", () => pageBody([row({ slug: undefined })])),
        bad("a row with an empty slug", () => pageBody([row({ slug: "" })])),
        bad("a row with an unknown type", () => pageBody([row({ type: "KIOSK" })])),
        bad("a row with a type that is an array", () => pageBody([row({ type: ["RETAIL"] })])),
        bad("a row with a numeric phone", () => pageBody([row({ phone: 21 })])),
        bad("a row without suppliers", () => pageBody([row({ suppliers: undefined })])),
        bad("a supplier with updated_by", () => pageBody([row({ suppliers: [supplier({ updated_by: "x" })] })])),
        bad("a supplier with a fractional priority", () => pageBody([row({ suppliers: [supplier({ priority: 1.5 })] })])),
        bad("a supplier without a name", () => pageBody([row({ suppliers: [supplier({ name: undefined })] })])),
        bad("a row without updated_at", () => pageBody([row({ updated_at: undefined })])),
        bad("a row with an invalid updated_at", () => pageBody([row({ updated_at: "yesterday" })])),
    ])("%s", async (_name, build, over) => {
        respond = () => json(build());
        await expectCode(() => listOutlets(query(over)), 502, "ERP_OUTLET_BAD_RESPONSE");
    });

    test("ignores extra fields beside status and data in the envelope", async () => {
        respond = () => json({ ...pageBody([row()]), request_id: "r-1" });
        expect((await list()).items).toHaveLength(1);
    });
});

describe("detail read", () => {
    test("returns the outlet with its suppliers and contract fields only", async () => {
        respond = () => json(detailBody(detail({ suppliers: [supplier(), supplier({ slug: "gudang-b", name: "Gudang B", priority: 2 })] })));

        const result = await one();

        expect(ResponseOutletDetailSchema.safeParse(JSON.parse(JSON.stringify(result))).success).toBe(true);
        expect(Object.keys(result).sort()).toEqual(["address", "code", "created_at", "latitude", "longitude", "name", "phone", "slug", "suppliers", "type", "updated_at"]);
        expect(result.suppliers.map((s) => s.slug)).toEqual(["gudang-a", "gudang-b"]);
        expect(JSON.stringify(result)).not.toContain("updated_by");
        expect(JSON.stringify(result)).not.toContain("deleted_at");
    });

    test("an outlet with no supplier and no address is valid", async () => {
        respond = () => json(detailBody(detail({ suppliers: [], address: null, latitude: null, longitude: null })));
        expect((await one()).suppliers).toEqual([]);
    });

    test("accepts the largest supplier list, 100 entries", async () => {
        respond = () => json(detailBody(detail({ suppliers: Array.from({ length: 100 }, (_, i) => supplier({ slug: `g-${i}`, priority: i })) })));
        expect((await one()).suppliers).toHaveLength(100);
    });

    test("an ERP 404 is 404 OUTLET_NOT_FOUND with a fixed message (BR9, AC17)", async () => {
        respond = () => json({ success: false, code: "NOT_FOUND", message: UPSTREAM_SECRET }, 404);
        const err = await expectCode(() => one("MISSING"), 404, "OUTLET_NOT_FOUND");
        expect(err.message).toBe("Outlet tidak ditemukan");
        expect(JSON.stringify({ m: err.message, e: err, logged })).not.toContain(UPSTREAM_SECRET);
    });

    test("an ERP 404 writes one warn line with the status and a reason, and no URL, key, code, or body", async () => {
        respond = () => json({ success: false, code: "NOT_FOUND", message: UPSTREAM_SECRET }, 404);
        await expectCode(() => one("MISSING"), 404, "OUTLET_NOT_FOUND");

        const warns = logged.filter((args) => (args as unknown[])[0] === "ERP outlet read failed");
        expect(warns).toHaveLength(1);
        expect((warns[0] as unknown[])[1]).toEqual({ reason: "not_found", upstream_status: 404 });
        for (const secret of [API_KEY, UPSTREAM_SECRET, ORIGIN, "127.0.0.1", "MISSING"]) {
            expect(JSON.stringify(logged)).not.toContain(secret);
        }
    });

    test("an ERP 404 on the list is 502, never a not-found", async () => {
        respond = () => json({ message: UPSTREAM_SECRET }, 404);
        await expectCode(list, 502, "ERP_OUTLET_BAD_RESPONSE");
    });

    test.each([
        ["updated_by (AC20)", { updated_by: "someone" }],
        ["id", { id: 7 }],
        ["deleted_at", { deleted_at: null }],
        ["an unknown field", { cost_center: "x" }],
        ["an unknown type", { type: "KIOSK" }],
        ["a string latitude", { latitude: "1" }],
        ["a missing created_at", { created_at: undefined }],
        ["an invalid updated_at", { updated_at: "yesterday" }],
        ["a supplier list that is not an array", { suppliers: "x" }],
        ["101 suppliers (AB6)", { suppliers: Array.from({ length: 101 }, (_, i) => supplier({ slug: `g-${i}`, priority: i })) }],
        ["a supplier with an extra field", { suppliers: [supplier({ updated_by: "x" })] }],
        ["a supplier with a fractional priority", { suppliers: [supplier({ priority: 1.5 })] }],
        ["a different code than requested", { code: "OUT-Z" }],
    ])("a body with %s is 502", async (_name, over) => {
        respond = () => json(detailBody(detail(over)));
        await expectCode(() => one("OUT-A"), 502, "ERP_OUTLET_BAD_RESPONSE");
    });

    test("a list body on the detail path is 502", async () => {
        respond = () => json(pageBody([row()]));
        await expectCode(() => one(), 502, "ERP_OUTLET_BAD_RESPONSE");
    });

    test("a detail failure does not affect the next list read, and the reverse", async () => {
        respond = () => json({ message: UPSTREAM_SECRET }, 500);
        await expectCode(() => one(), 503, "ERP_OUTLET_UNAVAILABLE");
        respond = () => json(pageBody([row()]));
        expect((await list()).items).toHaveLength(1);
        respond = () => json({ message: UPSTREAM_SECRET }, 500);
        await expectCode(list, 503, "ERP_OUTLET_UNAVAILABLE");
        respond = () => json(detailBody());
        expect((await one()).code).toBe("OUT-A");
    });
});
