# Test Patterns

Real examples live in `apps/web/src/test/`. Copy the closest one. Paths below are under
`apps/web/src/`.

## Contents

- Shared setup
- Service (logic suite, FQ07)
- Query factory (logic suite)
- Feature hook (logic suite)
- Idempotency key (logic suite, FS10)
- FE schema and converter (logic suite)
- Permission guard and sidebar (logic suite, FQ04)
- Component (UI suite, risk-based)
- Router in tests
- Arch and convention tests
- Browser script (after the gate)

## Shared setup

`src/test/setup.ts` runs before every file: an in-memory `localStorage`, RTL `cleanup`, and a
flush of Radix `setTimeout(0)` work after each test. Do not duplicate it. There is no shared
render helper; each file builds its wrapper:

```tsx
/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Provider as JotaiProvider } from "jotai";
import { createStore } from "jotai/vanilla";
import type { ReactNode } from "react";

function makeWrapper() {
    const store = createStore();
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
    vi.spyOn(qc, "invalidateQueries");
    const wrapper = ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={qc}>
            <JotaiProvider store={store}>{children}</JotaiProvider>
        </QueryClientProvider>
    );
    return { store, qc, wrapper };
}
```

Mock data uses the shared DTO types (`ResponseDistributionCenterDTO`). Use `Partial<T>` plus a factory with a
return type when you need only some fields.

## Service (logic suite, FQ07)

Real source: `src/test/integration-client/integration-client.service.test.ts`. The sample below
uses the illustrative `distribution-center` (Ticketing has no such module yet).

```ts
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/api", () => ({ apiFetch: vi.fn() }));

import { apiFetch } from "@/lib/api";
import * as distributionCenterService from "@/features/distribution-center/distribution-center.service";

const apiFetchMock = vi.mocked(apiFetch);
afterEach(() => vi.clearAllMocks());

describe("distribution center service transport", () => {
    it("uses the expected paths and payloads for CRUD", async () => {
        apiFetchMock
            .mockResolvedValueOnce({ items: [], total: 0, page: 1, take: 20, query: {} })
            .mockResolvedValueOnce({ id: 7, code: "DC-JKT", name: "Pusat Distribusi Jakarta" })
            .mockResolvedValueOnce({ deleted: 1 });

        await distributionCenterService.list({ page: 1, take: 20 });
        await distributionCenterService.create({ code: "DC-JKT", name: "Pusat Distribusi Jakarta" });
        await distributionCenterService.remove(7);

        expect(apiFetchMock.mock.calls).toEqual([
            ["/distribution-center", { searchParams: { page: 1, take: 20 } }],
            ["/distribution-center", { method: "POST", json: { code: "DC-JKT", name: "Pusat Distribusi Jakarta" } }],
            ["/distribution-center/7", { method: "DELETE" }],
        ]);
    });
});
```

- The exact call list proves one call per operation and no call per row.
- A blob export mocks `apiFetchBlob` in the same factory.
- `ApiClientError` mapping inside `apiFetch` itself (401 refresh, 429, 403 inactive) is tested
  once in `src/test/lib/api.test.ts`. Feature tests do not repeat it.

## Query factory (logic suite)

```ts
import { distributionCenterQueries, DISTRIBUTION_CENTER_KEY } from "@/features/distribution-center/distribution-center.queries";

it("nests every key under the feature root and splits by params", () => {
    expect(distributionCenterQueries.list({ page: 1 }).queryKey).toEqual([DISTRIBUTION_CENTER_KEY, { page: 1 }]);
    expect(distributionCenterQueries.list({ page: 2 }).queryKey).not.toEqual(distributionCenterQueries.list({ page: 1 }).queryKey);
    expect(distributionCenterQueries.detail(3).queryKey[0]).toBe(DISTRIBUTION_CENTER_KEY);
});
```

Infinite options: call `getNextPageParam` with `{ page: 1, take: 100, total: 150 }` → `2`, and
with `{ page: 2, take: 100, total: 150 }` → `undefined`. No infinite-query test exists yet;
`src/test/integration-client/integration-client.queries.test.ts` shows the plain query factory style.

## Feature hook (logic suite)

Real source: `src/test/integration-client/use.integration-client.test.tsx`. The file name starts with `use.` so it runs in
the logic suite.

```tsx
vi.mock("@/features/distribution-center/distribution-center.service", () => ({
    list: vi.fn(), detail: vi.fn(), create: vi.fn(), update: vi.fn(), remove: vi.fn(),
}));

import * as distributionCenterService from "@/features/distribution-center/distribution-center.service";
import { useDistributionCenter, useFormDistributionCenter } from "@/features/distribution-center/use.distribution-center";

it("fetches list when params provided", async () => {
    const { wrapper } = makeWrapper();
    vi.mocked(distributionCenterService.list).mockResolvedValueOnce({ items: [{ id: 1, code: "DC-JKT", name: "Pusat Distribusi Jakarta" }], total: 1, page: 1, take: 25, query: { take: 25 } });
    const { result } = renderHook(() => useDistributionCenter({ take: 25 }), { wrapper });
    await waitFor(() => expect(result.current.distributionCenters?.items).toHaveLength(1));
    expect(distributionCenterService.list).toHaveBeenCalledWith({ take: 25 });
    expect(distributionCenterService.detail).not.toHaveBeenCalled(); // skipToken blocks the detail query (FD10)
});

it("create invalidates query with type all", async () => {
    const { wrapper, qc } = makeWrapper();
    vi.mocked(distributionCenterService.create).mockResolvedValueOnce({ id: 1, code: "DC-JKT", name: "Pusat Distribusi Jakarta" });
    const { result } = renderHook(() => useFormDistributionCenter(), { wrapper });
    result.current.create.mutate({ code: "DC-JKT", name: "Pusat Distribusi Jakarta" });
    await waitFor(() => expect(result.current.create.isSuccess).toBe(true));
    expect(qc.invalidateQueries).toHaveBeenCalledWith({ queryKey: ["distribution.center"], type: "all" });
});
```

- Add a test that `refetch()` of the combined hook does not call the inactive detail service
  (the `skipToken` guard).
- Check the success toast with `store.get(notificationAtom)` and the error toast with
  `store.get(errorAtom)` when the hook sets them.
- TableState hooks need router hooks: mock `useSearch` / `useNavigate` (see "Router in tests").

## Idempotency key (logic suite, FS10)

No Ticketing reference yet; follow the template. The sample uses the illustrative
`useFormReplenishmentPlanApprove`.

```tsx
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

it("generates a new key each time open transitions to true", () => {
    let open = false;
    const { result, rerender } = renderHook(() => useFormReplenishmentPlanApprove(open), { wrapper: Wrapper });
    open = true; rerender();
    const keyOnOpen = result.current.idempotencyKey;
    open = false; rerender();
    open = true; rerender();
    expect(result.current.idempotencyKey).toMatch(UUID_REGEX);
    expect(result.current.idempotencyKey).not.toBe(keyOnOpen);
});
```

Cover four cases: a valid UUID; a new key per dialog open; the same key on a retry of an
identical payload after a failure; a new key when the payload changes and after success.
Service tests assert that `idempotency_key` is in the JSON body sent to `apiFetch`.

## FE schema and converter (logic suite)

```ts
import { DistributionCenterFormSchema, toDistributionCenterRequest } from "@/features/distribution-center/distribution-center-form.schema";

it("rejects a lead time outside 0–365 with an Indonesian message", () => {
    const result = DistributionCenterFormSchema.safeParse({ ...valid, status: "ACTIVE", lead_time_days: "400" });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe("Lead time 0–365 hari");
});

it("converts the lead time string to a number for the wire body", () => {
    expect(toDistributionCenterRequest({ ...valid, status: "ACTIVE", lead_time_days: "7" }).lead_time_days).toBe(7);
});
```

Real source for a form schema test: `src/test/integration-client/integration-client.form.test.ts`.

Shared schemas (`@ticketing/shared`) have their own `bun test` suite in `packages/shared`
(`backend-testing`). Test only the FE extension and the converter here.

## Permission guard and sidebar (logic suite, FQ04)

Sources: `src/test/auth/require-permission.test.ts`, `src/test/layout/sidebar.permissions.test.ts`.

```ts
// @vitest-environment jsdom
import { createStore } from "jotai";
import { requirePermission } from "@/features/auth/require-permission";
import { currentUserAtom } from "@/features/auth/auth.store";
import { filterSidebarGroups, SIDEBAR_GROUPS } from "@/components/layout/sidebar.config";
import { PERMISSIONS, type PermissionKey } from "@/shared/permissions";

it("does nothing before the user loads (bootstrap race)", () => {
    expect(() => requirePermission(createStore(), PERMISSIONS.ticketing.integrationRead)).not.toThrow();
});

it("redirects a user without the key", () => {
    const store = createStore();
    store.set(currentUserAtom, makeUser({ permissions: [] }));
    expect(() => requirePermission(store, PERMISSIONS.ticketing.integrationRead)).toThrow();
});

it("hides the sidebar entry without the key", () => {
    const can = (perm: PermissionKey | PermissionKey[]) =>
        (Array.isArray(perm) ? perm : [perm]).some((p) => p !== PERMISSIONS.ticketing.integrationRead);
    const urls = filterSidebarGroups(SIDEBAR_GROUPS, can).flatMap((g) => g.items.flatMap((i) => [i.url, ...(i.items ?? []).map((s) => s.url)]));
    expect(urls).not.toContain("/integration-client");
});
```

A user fixture for a denial has `is_system` unset or `false` and no `*` permission;
a super-admin passes every check and proves nothing. More cases:
`frontend-auth/references/tests.md`.

## Component (UI suite, risk-based)

With a long option list, wait on the option count before a role query by name (L027).

Real source: `src/test/integration-client/integration-client-form-dialog.test.tsx`. Mock the feature hook
module, render the real dialog and shadcn parts.

```tsx
/** @vitest-environment jsdom */
const { createMock } = vi.hoisted(() => ({ createMock: vi.fn() }));

vi.mock("@/features/distribution-center/use.distribution-center", () => ({
    useDistributionCenter: () => ({ distributionCenter: null }),
    useFormDistributionCenter: () => ({
        create: { mutateAsync: createMock, isPending: false },
        update: { mutateAsync: vi.fn(), isPending: false },
    }),
}));

it("shows the API field error on the field", async () => {
    createMock.mockRejectedValueOnce(
        new ApiClientError(400, "Bad Request", { details: [{ path: "name", message: "Nama sudah digunakan" }] }),
    );
    render(<DistributionCenterFormDialog id={null} open onOpenChange={() => {}} />, { wrapper: Wrapper });
    fireEvent.change(screen.getByPlaceholderText("Pusat Distribusi Jakarta"), { target: { value: "Pusat Distribusi Bandung" } });
    fireEvent.click(screen.getByRole("button", { name: "Tambah" }));
    await waitFor(() => expect(screen.getByText("Nama sudah digunakan")).toBeDefined());
});
```

Worth a component test:
- **Submit and error states**: the payload sent, a 400 / 422 detail on its field (FF06), the
  disabled button while pending.
- **Permission gating**: render with a store user without the key; the `<Can>`-wrapped button
  is absent (`queryByRole(...)` returns `null`).
- **Double submit**: a second click while pending sends nothing; a retry reuses the key (FS10).
- **Keyboard flow**: Tab order and Escape in a dialog when the change touches them.

Query by role, label, and placeholder first; by text with a regex
(`getByText(/memuat/i)`) next. Never assert classes or snapshots for styling.

- Mock a 422 with the backend `details` body; build a one-field dialog with `useForm` and `handleApiFormError` (L134).

## Router in tests

Mock only the hooks that the component calls:

```tsx
const navigate = vi.fn();
vi.mock("@tanstack/react-router", async (importOriginal) => {
    const actual = await importOriginal<typeof import("@tanstack/react-router")>();
    return { ...actual, useNavigate: () => navigate, useSearch: () => ({ page: 1, take: 25 }), useParams: () => ({ slug: "dc-jakarta" }) };
});
```

When the test must check route matching or URL parsing, build a memory router with
`createRootRoute`, `createRoute`, `createRouter`, and `createMemoryHistory({ initialEntries: [path] })`,
render `RouterProvider` inside `QueryClientProvider`, and assert `router.state.location`.

## Arch and convention tests

- `src/test/arch/layers.arch.test.ts` (FL1–FL3), `naming.arch.test.ts` (FN1),
  `palette.arch.test.ts` (DS-C01, DS-C03, DS-C04, DS-T01), `f005-schema-contract.arch.test.ts`.
  Run with `bun run --cwd apps/web check:arch`.
- A new convention rule in `apps/web/scripts/conventions/` gets a fixture test with an
  in-memory ts-morph `Project` (`src/test/conventions/f007.test.ts`). Fixtures live in memory,
  never as files under `apps/` (flow §8.1).

## Browser script (after the gate)

`scripts/browser_session.py` opens a saved SSO session and yields a page. It needs a live ERP
for the first sign-in (`--save-state`); it never types credentials. Keep your own script in a scratch
folder and put the helper directory on `PYTHONPATH`:

```bash
mkdir -p /tmp/ticketing-browser
PYTHONPATH=.agents/skills/frontend-testing/scripts python3 /tmp/ticketing-browser/check_activity_log.py
```

```python
from browser_session import login, shot

with login() as (browser, page):
    page.goto("http://localhost:4001/activity-log", wait_until="domcontentloaded")
    page.wait_for_selector("table")       # an element the page shows when it is ready
    print(page.url)                       # "/" means the account lacks the permission
    shot(page, "activity-log-list")       # /tmp/ticketing-browser-evidence/activity-log-list.png
    page.set_viewport_size({"width": 390, "height": 844})
    shot(page, "activity-log-mobile")
```

- The helper loads the saved storage state, opens the app, waits for `main`, and prints
  `console` and `pageerror` events. A missing or ended session stops with a clear message.
- Never wait for `networkidle` (L015). On the Vite dev server it did not settle (flow trial,
  2026-10-20). Wait for an element of the page. The first load compiles the app and is slow;
  the helper sets a 120 s default timeout (`E2E_TIMEOUT_MS`).
- `python3 -I` ignores `PYTHONPATH` and the script folder. Under `-I`, add the helper folder
  to `sys.path` in your script before the import.
- A blank module page is almost always a client-side throw: read the printed page errors first.
- Smoke check: `python3 .agents/skills/frontend-testing/scripts/browser_session.py` opens the saved
  session and saves a dashboard screenshot.
- Do not turn these scripts into a test suite under `src/test/`. They are evidence tools.
