import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import { env } from "../../config/env.js";
import { logger } from "../../lib/logger.js";
import { AppError } from "../../lib/errors.js";
import { ResponseFgGroupingListSchema, UpstreamFgGroupingResponseSchema } from "../../modules/application/fg-grouping/fg-grouping.schema.js";
import { fgGroupingLimits, listFgGrouping } from "../../modules/application/fg-grouping/fg-grouping.service.js";

// The ERP side is a fetch spy: no live ERP, no real key (plan T8).
const ORIGIN = "http://127.0.0.1:4010";
const API_KEY = "erp-key-STANDIN-0123456789abcdef";
const UPSTREAM_SECRET = "UPSTREAM-INTERNAL-DETAIL-10.0.0.7";
const ERP_PATH = "/api/integration/v1/forecast-groups";
const CODE_BAD = "ERP_FG_GROUPING_BAD_RESPONSE";
const CODE_DOWN = "ERP_FG_GROUPING_UNAVAILABLE";

type FetchCall = { url: string; init: RequestInit | undefined };
let calls: FetchCall[] = [];
let respond: (url: string, init: RequestInit | undefined) => Response | Promise<Response>;
let fetchSpy: ReturnType<typeof spyOn<typeof globalThis, "fetch">>;

const ID_A = "11111111-1111-4111-8111-111111111111";
const ID_B = "22222222-2222-4222-8222-222222222222";
const ID_C = "33333333-3333-4333-8333-333333333333";

const member = (over: Record<string, unknown> = {}) => ({
    slug: "fg-a", code: "FG-A", name: "Rose 100 ml", role: "MAIN_BOTTLE", status: "ACTIVE", ...over,
});
const group = (over: Record<string, unknown> = {}) => ({
    kind: "GROUP", id: ID_A, name: "Rose", member_count: 1, members: [member()], ...over,
});
const ungrouped = (over: Record<string, unknown> = {}) => ({
    kind: "UNGROUPED", id: null, name: null, member_count: 1, members: [member({ slug: "fg-u", code: "FG-U", role: null })], ...over,
});
const pageBody = (items: unknown[], total = items.length, page = 1, take = 25) => ({ status: "success", data: { items, total, page, take } });
const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
    new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });

const saved = { base: env.ERP_INTEGRATION_BASE_URL, key: env.ERP_INTEGRATION_API_KEY, prod: env.isProduction, timeout: fgGroupingLimits.timeoutMs, body: fgGroupingLimits.maxBodyBytes };

let logged: unknown[] = [];
let loggerSpies: { mockRestore: () => void }[] = [];

const restoreLimits = () => {
    fgGroupingLimits.timeoutMs = saved.timeout;
    fgGroupingLimits.maxBodyBytes = saved.body;
};

beforeEach(() => {
    logged = [];
    loggerSpies = (["warn", "error", "info", "debug", "http"] as const).map((level) =>
        spyOn(logger, level).mockImplementation(((...args: unknown[]) => { logged.push(args); return logger; }) as never));
    calls = [];
    respond = () => json(pageBody([group()]));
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

type ListQuery = Parameters<typeof listFgGrouping>[0];
const query = (over: Record<string, unknown> = {}) => ({ page: 1, take: 25, ...over }) as ListQuery;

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

const list = () => listFgGrouping(query());

describe("limits", () => {
    test("the default budget is five seconds and the body cap is 4 MiB (S22, S23)", () => {
        expect(saved.timeout).toBe(5000);
        expect(saved.body).toBe(4 * 1024 * 1024);
    });
});

describe("the ERP request", () => {
    test("sends one GET to the exact URL with the bearer key and page, take, and search only", async () => {
        // Page 9 is out of range: ERP answers an empty page with the real total, and DRP passes it through (BR15).
        respond = () => json(pageBody([], 3, 9, 10));
        const result = await listFgGrouping(query({ page: 9, take: 10, search: "rose" }));

        expect(calls).toHaveLength(1);
        const url = new URL(calls[0]!.url);
        expect(url.origin).toBe(ORIGIN);
        expect(url.pathname).toBe(ERP_PATH);
        expect(Object.fromEntries(url.searchParams)).toEqual({ page: "9", take: "10", search: "rose" });
        expect(calls[0]!.init?.method).toBe("GET");
        expect(calls[0]!.init?.redirect).toBe("manual");
        expect(calls[0]!.init?.headers).toEqual({ Authorization: `Bearer ${API_KEY}`, Accept: "application/json" });
        expect(result.items).toEqual([]);
        expect(result.total).toBe(3);
        expect(result.page).toBe(9);
    });

    test("the key travels in the Authorization header only, never in the URL", async () => {
        await listFgGrouping(query({ search: "rose" }));
        expect(calls[0]!.url).not.toContain(API_KEY);
        expect(JSON.stringify(calls[0]!.init?.body ?? null)).not.toContain(API_KEY);
    });

    test("omits an absent search", async () => {
        await list();
        expect(Object.fromEntries(new URL(calls[0]!.url).searchParams)).toEqual({ page: "1", take: "25" });
    });

    test("never forwards a key outside the allow-list", async () => {
        await listFgGrouping(query({ trash: "true", sortBy: "name", cursor: "x", id: 7 }));
        expect([...new URL(calls[0]!.url).searchParams.keys()].sort()).toEqual(["page", "take"]);
    });

    test("encodes search characters instead of building the query by hand", async () => {
        await listFgGrouping(query({ search: "a&take=100#x y%" }));
        const params = new URL(calls[0]!.url).searchParams;
        expect(params.get("search")).toBe("a&take=100#x y%");
        expect(params.get("take")).toBe("25");
    });

    test("a trailing slash on the origin is accepted and the path stays fixed", async () => {
        env.ERP_INTEGRATION_BASE_URL = `${ORIGIN}/`;
        await list();
        expect(new URL(calls[0]!.url).pathname).toBe(ERP_PATH);
    });
});

describe("configuration is checked at call time", () => {
    test.each([
        ["a missing base URL", () => { env.ERP_INTEGRATION_BASE_URL = ""; }],
        ["a missing key", () => { env.ERP_INTEGRATION_API_KEY = ""; }],
        ["a key with whitespace or control characters", () => { env.ERP_INTEGRATION_API_KEY = "bad key\r\nX-Injected: 1"; }],
        ["a base URL that is not a URL", () => { env.ERP_INTEGRATION_BASE_URL = "not a url"; }],
        ["http on a public host", () => { env.ERP_INTEGRATION_BASE_URL = "http://erp.example.com"; }],
        ["credentials in the origin", () => { env.ERP_INTEGRATION_BASE_URL = "http://user:pass@127.0.0.1:3000"; }],
        ["an API path in the origin", () => { env.ERP_INTEGRATION_BASE_URL = "http://127.0.0.1:3000/api/integration/v1"; }],
        ["http in production, even on loopback", () => { env.isProduction = true; }],
    ])("%s is 503 ERP_FG_GROUPING_UNAVAILABLE and sends no request", async (_name, arrange) => {
        arrange();
        await expectCode(list, 503, CODE_DOWN);
        expect(fetchSpy).not.toHaveBeenCalled();
    });
});

describe("ERP status, size, time, and isolation", () => {
    test.each([429, 500, 502, 503, 504])("ERP %i is 503 ERP_FG_GROUPING_UNAVAILABLE", async (status) => {
        respond = () => json({ message: UPSTREAM_SECRET }, status);
        await expectCode(list, 503, CODE_DOWN);
    });

    test.each([400, 401, 403, 404, 409, 418, 422])("ERP %i is 502 ERP_FG_GROUPING_BAD_RESPONSE", async (status) => {
        respond = () => json({ message: UPSTREAM_SECRET }, status);
        await expectCode(list, 502, CODE_BAD);
    });

    test.each([301, 302, 307, 308])("a %i redirect is refused", async (status) => {
        respond = () => new Response(null, { status, headers: { location: "http://127.0.0.1:1/x" } });
        await expectCode(list, 502, CODE_BAD);
        expect(calls).toHaveLength(1);
    });

    test("a success status other than 200 is 502", async () => {
        respond = () => new Response(null, { status: 204 });
        await expectCode(list, 502, CODE_BAD);
    });

    test("an unreachable ERP is 503", async () => {
        respond = () => { throw new TypeError(`connect ECONNREFUSED ${ORIGIN}`); };
        await expectCode(list, 503, CODE_DOWN);
    });

    test("a slow ERP that has not sent headers is 503 at the budget (AC17)", async () => {
        fgGroupingLimits.timeoutMs = 100;
        respond = (_url, init) => new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
        });
        const started = performance.now();
        await expectCode(list, 503, CODE_DOWN);
        expect(performance.now() - started).toBeLessThan(1000);
    });

    test("an ERP that sends headers and then stalls the body is 503 at the budget (AC17)", async () => {
        fgGroupingLimits.timeoutMs = 100;
        respond = () => new Response(new ReadableStream<Uint8Array>({
            start(controller) { controller.enqueue(new TextEncoder().encode('{"status":"succ')); },
            pull() { return new Promise(() => undefined); },
        }), { status: 200, headers: { "content-type": "application/json" } });
        const started = performance.now();
        await expectCode(list, 503, CODE_DOWN);
        expect(performance.now() - started).toBeLessThan(1000);
    });

    test("a declared Content-Length over the cap is 502", async () => {
        fgGroupingLimits.maxBodyBytes = 1024;
        respond = () => new Response("{}", { status: 200, headers: { "content-type": "application/json", "content-length": "5000" } });
        await expectCode(list, 502, CODE_BAD);
    });

    test("an endless streamed body over the cap is 502 at the cap, not 503 at the budget", async () => {
        fgGroupingLimits.maxBodyBytes = 4096;
        const chunk = new Uint8Array(1024).fill(32);
        respond = () => new Response(new ReadableStream<Uint8Array>({
            async pull(controller) { await Bun.sleep(2); controller.enqueue(chunk); },
        }), { status: 200, headers: { "content-type": "application/json" } });
        await expectCode(list, 502, CODE_BAD);
    });

    test("a body over 4 MiB with the default cap is 502", async () => {
        // The padding sits in a valid JSON string, so only the size rule can refuse this body.
        const padding = "x".repeat(4 * 1024 * 1024 + 16);
        respond = () => new Response(new ReadableStream<Uint8Array>({
            start(controller) {
                controller.enqueue(new TextEncoder().encode(`{"status":"success","pad":"${padding}"}`));
                controller.close();
            },
        }), { status: 200, headers: { "content-type": "application/json" } });
        await expectCode(list, 502, CODE_BAD);
    });

    test.each([
        ["a body that is not JSON", () => new Response("not json", { status: 200 })],
        ["a JSON array", () => json([])],
        ["status other than success", () => json({ status: "error", data: {} })],
        ["a missing data object", () => json({ status: "success" })],
    ])("%s is 502", async (_name, build) => {
        respond = build;
        await expectCode(list, 502, CODE_BAD);
    });

    // AB2: the DRP success body, the error body, and every log line never hold the ERP key.
    test.each([
        ["an ERP 500", () => json({ message: UPSTREAM_SECRET, key: API_KEY }, 500), 503, CODE_DOWN],
        ["an ERP 403", () => json({ message: UPSTREAM_SECRET, key: API_KEY }, 403), 502, CODE_BAD],
        ["an ERP 422", () => json({ message: UPSTREAM_SECRET, key: API_KEY }, 422), 502, CODE_BAD],
        ["an invalid payload", () => new Response(`${UPSTREAM_SECRET} ${API_KEY}`, { status: 200 }), 502, CODE_BAD],
        ["a body with an extra field", () => json(pageBody([group({ issuance_qty: UPSTREAM_SECRET, key: API_KEY })])), 502, CODE_BAD],
    ] as const)("%s leaks neither the key, the origin, nor the upstream body to the caller or the logs", async (_name, build, status, code) => {
        respond = build;
        const err = await expectCode(list, status, code);
        const visible = JSON.stringify({ message: err.message, code: err.code, own: Object.getOwnPropertyNames(err).map((k) => (err as unknown as Record<string, unknown>)[k]) });
        expect(logged.length).toBeGreaterThan(0);
        for (const secret of [API_KEY, UPSTREAM_SECRET, ORIGIN, "127.0.0.1"]) {
            expect(visible).not.toContain(secret);
            expect(JSON.stringify(logged)).not.toContain(secret);
        }
    });

    test("an invalid config never echoes the configured value", async () => {
        env.ERP_INTEGRATION_BASE_URL = `http://user:${API_KEY}@127.0.0.1:3000`;
        const err = await expectCode(list, 503, CODE_DOWN);
        expect(JSON.stringify({ m: err.message, e: err, logged })).not.toContain(API_KEY);
    });

    test("a successful read puts the key neither in the DRP body nor in a log line (AB2)", async () => {
        respond = () => json(pageBody([group(), ungrouped()], 2));
        const result = await list();
        expect(JSON.stringify(result)).not.toContain(API_KEY);
        expect(JSON.stringify(logged)).not.toContain(API_KEY);
    });
});

describe("the mapped list", () => {
    test("returns items, total, page, take, and the validated query, with contract fields only", async () => {
        respond = () => json(pageBody([
            group({ member_count: 2, members: [member(), member({ slug: "fg-b", code: "FG-B", name: "Rose 10 ml", role: "VIAL", status: "DISCONTINUE" })] }),
            ungrouped(),
        ], 2, 1, 25));
        const input = query({ search: "rose" });

        const result = await listFgGrouping(input);

        expect(ResponseFgGroupingListSchema.safeParse(JSON.parse(JSON.stringify(result))).success).toBe(true);
        expect(Object.keys(result).sort()).toEqual(["items", "page", "query", "take", "total"]);
        expect(result.query).toEqual({ page: 1, take: 25, search: "rose" });
        expect(result.items.map((i) => i.kind)).toEqual(["GROUP", "UNGROUPED"]);
        expect(result.items[0]?.members.map((m) => m.code)).toEqual(["FG-A", "FG-B"]);
        expect(Object.keys(result.items[0] ?? {}).sort()).toEqual(["id", "kind", "member_count", "members", "name"]);
        expect(Object.keys(result.items[0]?.members[0] ?? {}).sort()).toEqual(["code", "name", "role", "slug", "status"]);
        expect(JSON.stringify(result)).not.toContain("issuance");
        expect(JSON.stringify(result)).not.toContain("deleted_at");
        expect(JSON.stringify(result)).not.toContain("version");
    });

    test("echoes the query without an absent search", async () => {
        const result = await list();
        expect(result.query).toEqual({ page: 1, take: 25 });
        expect("search" in result.query).toBe(false);
    });

    test("keeps a section with member_count above its sent members (BR14)", async () => {
        respond = () => json(pageBody([group({ member_count: 800, members: [] })]));
        const result = await list();
        expect(result.items[0]?.member_count).toBe(800);
        expect(result.items[0]?.members).toEqual([]);
    });

    test.each([
        ["the first page", 1, 25, 63, 25],
        ["a partial last page", 3, 25, 63, 13],
        ["an exact last page", 2, 25, 50, 25],
        ["a page past the total (BR15)", 5, 25, 63, 0],
        ["an empty result", 1, 25, 0, 0],
        ["the largest take", 1, 100, 300, 100],
    ])("%s has the exact item count", async (_name, page, take, total, count) => {
        const items = Array.from({ length: count }, (_, i) => group({ id: crypto.randomUUID(), name: `G${i}`, member_count: 0, members: [] }));
        respond = () => json(pageBody(items, total, page, take));
        const result = await listFgGrouping(query({ page, take }));
        expect(result.items).toHaveLength(count);
        expect(result.total).toBe(total);
        expect(result.page).toBe(page);
        expect(result.take).toBe(take);
    });

    test("accepts UNGROUPED last on the final page", async () => {
        respond = () => json(pageBody([group(), ungrouped()], 2));
        expect((await list()).items.map((i) => i.kind)).toEqual(["GROUP", "UNGROUPED"]);
    });

    test("is repeatable: the same request returns the same list", async () => {
        const first = await listFgGrouping(query({ search: "a" }));
        const second = await listFgGrouping(query({ search: "a" }));
        expect(second).toEqual(first);
    });

    test("rejects an extra key beside status and data in the envelope (API10)", async () => {
        respond = () => json({ ...pageBody([group()]), request_id: "r-1" });
        await expectCode(list, 502, CODE_BAD);
    });
});

describe("a malformed upstream list is 502", () => {
    const bad = (name: string, build: () => unknown, over: Record<string, unknown> = {}) => [name, build, over] as const;
    const members = (n: number) => Array.from({ length: n }, (_, i) => member({ slug: `fg-${i}`, code: `FG-${i}` }));

    test.each([
        bad("a missing total", () => ({ status: "success", data: { items: [], page: 1, take: 25 } })),
        bad("a fractional total", () => pageBody([], 1.5)),
        bad("a negative total", () => pageBody([], -1)),
        bad("a total over int32", () => pageBody([], 2147483648)),
        bad("a string total", () => ({ status: "success", data: { items: [], total: "0", page: 1, take: 25 } })),
        bad("a missing page", () => ({ status: "success", data: { items: [], total: 0, take: 25 } })),
        bad("a missing take", () => ({ status: "success", data: { items: [], total: 0, page: 1 } })),
        bad("items that are not an array", () => ({ status: "success", data: { items: "x", total: 0, page: 1, take: 25 } })),
        bad("an unknown key in data (AC7)", () => ({ status: "success", data: { items: [], total: 0, page: 1, take: 25, next_cursor: null } })),
        bad("a page that differs from the requested page", () => pageBody([], 0, 2, 25)),
        bad("a take that differs from the requested take", () => pageBody([], 0, 1, 50)),
        bad("fewer sections than the total needs on the first page", () => pageBody([group()], 10)),
        bad("more sections than the total", () => pageBody([group(), group({ id: ID_B })], 1)),
        bad("sections on a page past the total", () => pageBody([group()], 10, 5), { page: 5 }),
        bad("a short last page", () => pageBody([group()], 63, 3), { page: 3 }),
        bad("more sections than the requested take", () => pageBody([group({ id: ID_A }), group({ id: ID_B }), group({ id: ID_C })], 3, 1, 2), { take: 2 }),
        bad("101 sections", () => pageBody(Array.from({ length: 101 }, () => group({ id: crypto.randomUUID() })), 101, 1, 100), { take: 100 }),
        bad("a section with an issuance field (AC7)", () => pageBody([group({ issuance_qty: 10 })])),
        bad("a section with a forecast percentage (AC7)", () => pageBody([group({ forecast_percentage: 12 })])),
        bad("a section with deleted_at (AC7)", () => pageBody([group({ deleted_at: null })])),
        bad("a section with version (AC7)", () => pageBody([group({ version: 3 })])),
        bad("a section with an actor (AC7)", () => pageBody([group({ updated_by: "someone" })])),
        bad("a member with an extra field (AC7)", () => pageBody([group({ members: [member({ issuance_qty: 4 })] })])),
        bad("a member with a warning field (AC7)", () => pageBody([group({ members: [member({ warning: "x" })] })])),
        bad("a member without a slug", () => pageBody([group({ members: [member({ slug: undefined })] })])),
        bad("a member with an empty slug", () => pageBody([group({ members: [member({ slug: "" })] })])),
        bad("a member with an unknown role", () => pageBody([group({ members: [member({ role: "BOX" })] })])),
        bad("a member with an empty status", () => pageBody([group({ members: [member({ status: "" })] })])),
        bad("an unknown kind", () => pageBody([group({ kind: "OTHER" })])),
        bad("a GROUP without an id", () => pageBody([group({ id: null })])),
        bad("a GROUP without a name", () => pageBody([group({ name: null })])),
        bad("a GROUP with an id that is not a UUID", () => pageBody([group({ id: "g-1" })])),
        bad("an UNGROUPED with an id", () => pageBody([ungrouped({ id: ID_A })])),
        bad("an UNGROUPED with a name", () => pageBody([ungrouped({ name: "Lain" })])),
        bad("more members than member_count", () => pageBody([group({ member_count: 1, members: members(2) })])),
        bad("501 members in one section", () => pageBody([group({ member_count: 501, members: members(501) })])),
        bad("a negative member_count", () => pageBody([group({ member_count: -1, members: [] })])),
        bad("two sections with the same id", () => pageBody([group(), group()], 2)),
        bad("UNGROUPED before a GROUP", () => pageBody([ungrouped(), group()], 2)),
        bad("UNGROUPED twice", () => pageBody([ungrouped(), ungrouped()], 2)),
        bad("UNGROUPED on a page that is not the last", () => pageBody([ungrouped()], 5, 1, 1), { take: 1 }),
        bad("more than 5,000 members on one page (BR14)", () => pageBody(
            Array.from({ length: 11 }, (_, i) => group({ id: crypto.randomUUID(), name: `G${i}`, member_count: 500, members: members(500) })), 11)),
    ])("%s", async (_name, build, over) => {
        respond = () => json(build());
        await expectCode(() => listFgGrouping(query(over)), 502, CODE_BAD);
    });

    // F2: the member budget is counted on the parsed JSON, so the strict schema never builds the member objects.
    test("5,001 members in a body under 4 MiB is 502 and the strict upstream parse is not reached (F2)", async () => {
        const body = JSON.stringify(pageBody(
            Array.from({ length: 11 }, (_, i) => group({ id: crypto.randomUUID(), name: `G${i}`, member_count: 500, members: members(455) })), 11));
        expect(new TextEncoder().encode(body).byteLength).toBeLessThan(4 * 1024 * 1024);
        respond = () => new Response(body, { status: 200, headers: { "content-type": "application/json" } });
        const parse = spyOn(UpstreamFgGroupingResponseSchema, "safeParse");
        try {
            await expectCode(list, 502, CODE_BAD);
            expect(parse).not.toHaveBeenCalled();
        } finally {
            parse.mockRestore();
        }
    });

    test("accepts exactly 5,000 members on one page (BR14)", async () => {
        respond = () => json(pageBody(
            Array.from({ length: 10 }, (_, i) => group({ id: crypto.randomUUID(), name: `G${i}`, member_count: 500, members: members(500) })), 10));
        const result = await list();
        expect(result.items.reduce((sum, item) => sum + item.members.length, 0)).toBe(5000);
    });

    // F2 (S22, API10): ERP stops members at 3 MiB; DRP enforces the same byte budget on the parsed members.
    const BYTE_BUDGET = 3 * 1024 * 1024;
    const memberBytes = (m: unknown) => Buffer.byteLength(JSON.stringify(m));
    // 4-byte UTF-8 characters keep the member count low while the bytes grow.
    const bigNameMember = (i: number, chars: number) => member({ slug: `fg-${i}`, code: `FG-${i}`, name: "\u{1F339}".repeat(chars) });
    const sectionsOf = (all: ReturnType<typeof member>[]) => {
        const items = [];
        for (let i = 0; i < all.length; i += 500) {
            const chunk = all.slice(i, i + 500);
            items.push(group({ id: crypto.randomUUID(), name: `G${i}`, member_count: chunk.length, members: chunk }));
        }
        return items;
    };

    test("members above 3 MiB in a body under the 4 MiB cap are 502 members_over_byte_budget (F2)", async () => {
        const all = Array.from({ length: 4000 }, (_, i) => bigNameMember(i, 200));
        const bytes = all.reduce((sum, m) => sum + memberBytes(m), 0);
        expect(bytes).toBeGreaterThan(BYTE_BUDGET);
        const body = JSON.stringify(pageBody(sectionsOf(all), 8));
        expect(new TextEncoder().encode(body).byteLength).toBeLessThan(fgGroupingLimits.maxBodyBytes);
        respond = () => new Response(body, { status: 200, headers: { "content-type": "application/json" } });
        const warn = spyOn(logger, "warn");
        try {
            await expectCode(() => listFgGrouping(query({ take: 25 })), 502, CODE_BAD);
            expect(JSON.stringify(warn.mock.calls)).toContain("members_over_byte_budget");
        } finally {
            warn.mockRestore();
        }
    });

    test("accepts a page of members at exactly 3 MiB (F2)", async () => {
        const count = 1000;
        // ASCII names: one byte per character, so a remainder below `count` closes to the byte with one extra character each.
        const named = (i: number, chars: number) => member({ slug: `fg-${i}`, code: `FG-${i}`, name: "a".repeat(chars) });
        const bytesOf = (all: ReturnType<typeof member>[]) => all.reduce((sum, m) => sum + memberBytes(m), 0);
        const base = bytesOf(Array.from({ length: count }, (_, i) => named(i, 0)));
        const chars = Math.floor((BYTE_BUDGET - base) / count);
        const rest = BYTE_BUDGET - base - chars * count;
        const all = Array.from({ length: count }, (_, i) => named(i, chars + (i < rest ? 1 : 0)));
        expect(bytesOf(all)).toBe(BYTE_BUDGET);
        respond = () => json(pageBody(sectionsOf(all), 2));
        const result = await listFgGrouping(query({ take: 25 }));
        expect(result.items.reduce((sum, item) => sum + item.members.length, 0)).toBe(count);
    });
});
