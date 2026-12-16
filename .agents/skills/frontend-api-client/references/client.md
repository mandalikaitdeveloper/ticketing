# Data Layer — Source

Code shapes for the shared transport and one example feature (`distribution-center`). The example
is illustrative: Ticketing has no distribution center module yet (`docs/product-context.md` → Implementation Status).
For real code, read `apps/web/src/features/activity-log/` and `apps/web/src/features/integration-client/` before you copy a pattern.

| File | Owns |
|---|---|
| `src/lib/api.ts` | `apiFetch`, `apiFetchBlob`, `ApiClientError`, `ApiEnvelope`, `AuthBridge`, `setAuthBridge`, `RequestOptions` |
| `src/lib/ssr.ts` | `isServer`, `backendOrigin()`, `forwardedCookieHeader` (isomorphic) |
| `src/lib/query.ts` | `MakeQueryClient()` defaults |
| `src/lib/api-client.ts` | `api = hc<AppType>("/")` typed Hono client (available; no feature uses it yet) |
| `src/lib/utils/error.ts` | `handleApiFormError`, legacy `FetchError` / `ResponseError` |
| `src/shared/store.ts` | `errorAtom`, `notificationAtom`, `authErrorAtom` |
| `src/features/distribution-center/*` | Illustrative feature (not in Ticketing yet). Real references: `src/features/activity-log/`, `src/features/integration-client/` |

Owned elsewhere: the auth bridge and session (`frontend-auth`), route loaders and URL state
(`frontend-route`), form schemas and converters (`frontend-forms`).

## Contents

- [Contract imports (`@ticketing/shared`)](#contract-imports-ticketingshared)
- [`src/lib/api.ts`](#srclibapits)
- [Service — `distribution-center.service.ts`](#service--distribution-centerservicets)
- [Query factory — `distribution-center.queries.ts`](#query-factory--distribution-centerqueriests)
- [Feature hooks — `use.distribution-center.ts`](#feature-hooks--usedistribution-centerts)
- [Option lists and pickers](#option-lists-and-pickers)
- [Infinite query](#infinite-query)
- [Idempotency key (FS10)](#idempotency-key-fs10)
- [Update a loaded list after a save](#update-a-loaded-list-after-a-save)
- [Cross-feature invalidation](#cross-feature-invalidation)
- [Tests outline](#tests-outline)

## Contract imports (`@ticketing/shared`)

```ts
import type { PaginatedResponse } from "@ticketing/shared";
import type { DistributionCenterStatusDTO } from "@ticketing/shared";
import {
    QueryDistributionCenterSchema,
    type QueryDistributionCenterDTO,
    type RequestDistributionCenterDTO,
    type ResponseDistributionCenterDTO,
} from "@ticketing/shared/distribution-center/distribution-center.schema";
```

- `@ticketing/shared` exports `.` (`src/index.ts`) and `./*` (`src/*.ts`). The path mirrors the
  backend module tree.
- Request JSON DTOs use `z.input<>`. Query, Param, and Response DTOs use `z.infer<>` (the
  validated output). The shared file exports both the schema and the DTO type.
- Request numbers and booleans are strict `z.number()` / `z.boolean()`. Forms convert before
  the service call (FF04). URL values use `zQueryNumber` / `zQueryBool`. Response dates use
  `zDate` (accepts `Date` or an ISO wire string, outputs `Date`).
- `PaginatedResponse<T, Q>` = `{ items: T[]; total: number; page: number; take: number; query: Q }`.
- Enums come from `@ticketing/shared`. Never from `@/shared/types`, never a local copy.
- Param schemas stay in shared. The frontend never imports `ParamXSchema` or `ParamXDTO`.
- A list screen needs sort fields that the shared query schema lacks: `.merge()` a local sort
  schema in the FE schema file. This is the one allowed derivative, because `validateSearch`
  needs the full URL state. Never push UI-only sort fields up to shared.

Red flags — stop and fix:

| Found | Fix |
|---|---|
| Local `Request/Response/QueryXSchema` | Import it from `@ticketing/shared` (FT02, F005) |
| A local file that only re-exports shared | Delete it; import directly (FD01) |
| `ResponseXSchema.extend(...)` to "add missing fields" | Fix the shared schema (backend owner) |
| `.partial()` / `.pick()` / `.omit()` on a shared schema in a FE schema file | Inline `Partial<Omit<...>>` in the function signature |
| `export type RequestUpdateXDTO = ...` | Inline the derivative in the service or hook signature (FD01) |
| `z.input<>` for a Query or Param DTO | The shared contract must use `z.infer<>` |
| Raw `transform(Number)` for URL values | Shared `zQueryNumber` |
| Local `ResponseXListSchema` or `{ items }` wrapper | `PaginatedResponse<T, Q>`; options use the shared item schema array |
| `z.coerce.*` anywhere | Convert at the form boundary (FF04, F007) |

## `src/lib/api.ts`

Do not edit it per feature. The shape that services rely on:

```ts
export class ApiClientError extends Error {
    constructor(public readonly status: number, message: string, public readonly body?: unknown) {
        super(message);
        this.name = "ApiClientError";
    }
}

export interface RequestOptions extends Omit<RequestInit, "body"> {
    json?: unknown;                 // stringified; sets Content-Type
    formData?: FormData;            // upload; the browser sets the boundary
    searchParams?: Record<string, string | number | boolean | null | undefined>;
}

export async function apiFetch<T>(path: string, options?: RequestOptions): Promise<T>;
export async function apiFetchBlob(path: string, options?: RequestOptions): Promise<Blob>;
```

Behavior (`requestWithAuth`):
1. Build the URL from `backendOrigin()` + `VITE_API_PREFIX` (default `/api/app`). On the server
   the origin is `API_URL` (default `http://localhost:4000`). In the browser it is
   `VITE_API_URL`; an empty value resolves through the Vite proxy.
2. Send `Accept: application/json`, `Authorization: Bearer <token>` from the bridge, and on the
   server the forwarded `Cookie` header. `credentials: "include"`.
3. On 401: `authBridge.refresh()` once, then retry once. A refresh 429 rethrows (no logout).
   A second 401 calls `authBridge.onAuthFail()`.
4. Non-2xx: read `message` from the JSON body (fallback `Request gagal (<status>)`), throw
   `ApiClientError`.
5. 2xx: return `payload.data` when the envelope has `data`, else the payload. 204 returns `null`.

The backend error body is `{ message, details?: [{ path, message }] }`. Check `res.ok`, never a
discriminator field.

## Service — `distribution-center.service.ts`

```ts
import { apiFetch } from "@/lib/api";
import type { PaginatedResponse } from "@ticketing/shared";
import type { QueryDistributionCenterDTO, RequestDistributionCenterDTO, ResponseDistributionCenterDTO } from "@ticketing/shared/distribution-center/distribution-center.schema";

const BASE = "/distribution-center";

export const list = (params: QueryDistributionCenterDTO = {}): Promise<PaginatedResponse<ResponseDistributionCenterDTO, QueryDistributionCenterDTO>> =>
    apiFetch<PaginatedResponse<ResponseDistributionCenterDTO, QueryDistributionCenterDTO>>(BASE, { searchParams: params });
export const detail = (id: number): Promise<ResponseDistributionCenterDTO> => apiFetch<ResponseDistributionCenterDTO>(`${BASE}/${id}`);
export const create = (body: RequestDistributionCenterDTO): Promise<ResponseDistributionCenterDTO> => apiFetch<ResponseDistributionCenterDTO>(BASE, { method: "POST", json: body });
export const update = (id: number, body: Partial<RequestDistributionCenterDTO>): Promise<ResponseDistributionCenterDTO> => apiFetch<ResponseDistributionCenterDTO>(`${BASE}/${id}`, { method: "PUT", json: body });
export const remove = (id: number): Promise<{ deleted: number }> => apiFetch<{ deleted: number }>(`${BASE}/${id}`, { method: "DELETE" });
```

- Use the method the backend route declares (`PUT` or `PATCH`). Read the route file, or
  `docs/modules/<module>/api.md` and the plan before the `be` track merges.
- An action without data returns `Promise<void>`. An export returns `Promise<Blob>` through
  `apiFetchBlob`; save it with `downloadBlob` from `@/lib/utils`.
- Always go through a service, never `apiFetch` in a component (FA02). The service is also the
  mock point for hook tests (FQ03).

## Query factory — `distribution-center.queries.ts`

```ts
import { queryOptions } from "@tanstack/react-query";
import * as service from "./distribution-center.service";
import type { QueryDistributionCenterDTO } from "@ticketing/shared/distribution-center/distribution-center.schema";

export const DISTRIBUTION_CENTER_KEY = "distribution.center";
export const distributionCenterQueries = {
    list: (params: QueryDistributionCenterDTO) => queryOptions({ queryKey: [DISTRIBUTION_CENTER_KEY, params], queryFn: () => service.list(params) }),
    detail: (id: number) => queryOptions({ queryKey: [DISTRIBUTION_CENTER_KEY, id], queryFn: () => service.detail(id) }),
};
```

The loader and the hook call the same factory with the same input, so the hook hits the cache
that the loader filled. `setupRouterSsrQueryIntegration` handles hydration. A conditional
single query spreads the factory: `useQuery({ ...xQueries.detail(id), enabled: !!id })` is
fine only when nothing calls `.refetch()` on it (next section).

## Feature hooks — `use.distribution-center.ts`

READ — list and detail in one hook, gated with `skipToken`. `refetch` calls only the active
query:

```ts
export function useDistributionCenter(params?: QueryDistributionCenterDTO, id?: number) {
    const validId = typeof id === "number" && Number.isFinite(id) && id > 0;
    const listActive = params !== undefined && !validId;
    const detailActive = validId && params === undefined;
    const list = useQuery({
        queryKey: distributionCenterQueries.list(params ?? {}).queryKey,
        queryFn: listActive ? distributionCenterQueries.list(params).queryFn : skipToken,
    });
    const detail = useQuery({
        queryKey: distributionCenterQueries.detail(validId ? id : 0).queryKey,
        queryFn: detailActive ? distributionCenterQueries.detail(id).queryFn : skipToken,
    });
    return {
        distributionCenters: list.data, distributionCenter: detail.data,
        isLoading: list.isLoading || detail.isLoading, isError: list.isError || detail.isError,
        isFetching: list.isFetching || detail.isFetching,
        refetch: async () => {
            if (listActive) await list.refetch();     // never refetch a skipToken query
            if (detailActive) await detail.refetch();
        },
    };
}
```

**Known bug pattern — do not write it.** A combined hook that returns
`refetch: async () => { await Promise.all([list.refetch(), detail.refetch()]); }`
has this bug. The old ERP hooks had it. No Ticketing file has it. One of the
two queries is always on `skipToken`. A `refetch()` on a `skipToken` query sends no request,
but the query goes to the `error` state with `Missing queryFn`
(`@tanstack/query-core` 5.104 `utils.ts` `ensureQueryFn`; probe 2026-10-20). The combined
`isError` becomes true, so a "Refresh" click shows the error state. Fix such a hook test-first.

**Gotcha — `enabled: false` does not stop a manual `.refetch()`.** In TanStack Query v5,
`enabled` blocks only automatic fetches (mount, focus, interval). A combined hook exposes
`refetch` for both queries. With `enabled` gating, a "Refresh" click on the list also runs
`detail.refetch()` with an empty id (`detail(slug ?? "")`). That sends a stray `GET /<feature>/`
that returns 404, once per click. `skipToken` as `queryFn` blocks the request, but a manual
refetch of that query still sets its `error` state (bug above). So gate the query with
`skipToken` and gate the `refetch` call with the same condition. This happened in
several ERP hooks that Ticketing does not have. Copy the gating of `queryFn` and the `refetch` from the
example above.

WRITE — create and update:

```ts
export function useFormDistributionCenter() {
    const setNotif = useSetAtom(notificationAtom);
    const qc = useQueryClient();
    const invalidate = () => qc.invalidateQueries({ queryKey: [DISTRIBUTION_CENTER_KEY], type: "all" });

    const create = useMutation<ResponseDistributionCenterDTO, ApiClientError, RequestDistributionCenterDTO>({
        mutationKey: [DISTRIBUTION_CENTER_KEY, "create"],
        mutationFn: (body) => distributionCenterService.create(body),
        onSuccess: () => {
            setNotif({ title: "Pusat Distribusi", message: "Pusat Distribusi berhasil ditambahkan" });
            void invalidate();
        },
    });
    const update = useMutation<ResponseDistributionCenterDTO, ApiClientError, { id: number; body: Partial<RequestDistributionCenterDTO> }>({
        mutationKey: [DISTRIBUTION_CENTER_KEY, "update"],
        mutationFn: ({ id, body }) => distributionCenterService.update(id, body),
        onSuccess: () => { setNotif({ title: "Pusat Distribusi", message: "Pusat Distribusi berhasil diperbarui" }); void invalidate(); },
    });
    return { create, update };
}
```

ACTION — non-CRUD verbs (delete, status, bulk, restore). An action hook may set `errorAtom` in
`onError` when no form shows the error:

```ts
const remove = useMutation<{ deleted: number }, ApiClientError, number>({
    mutationFn: (id) => distributionCenterService.remove(id),
    onSuccess: () => {
        setNotif({ title: "Pusat Distribusi", message: "Pusat Distribusi dihapus" });
        void qc.invalidateQueries({ queryKey: [DISTRIBUTION_CENTER_KEY], type: "all" });
    },
    onError: (err) => setError({ message: err.message || "Gagal menghapus Pusat Distribusi" }),
});
```

TABLE STATE and QUERY wrapper (full URL-state rules: `frontend-route`
`references/search-state.md`):

```ts
const ROUTE_ID = "/(application)/distribution-center/";
const ROUTE_PATH = "/distribution-center/";

export function useDistributionCenterTableState() {
    const navigate = useNavigate({ from: ROUTE_PATH });
    const search = QueryDistributionCenterSchema.parse(useSearch({ from: ROUTE_ID }));
    const patch = useCallback(
        (next: Partial<QueryDistributionCenterDTO>) =>
            navigate({ from: ROUTE_PATH, search: (prev: QueryDistributionCenterDTO) => ({ ...prev, ...next }) }),
        [navigate],
    );
    const commitSearch = useCallback((value: string) => {
        void patch({ search: value.trim() || undefined, page: 1 });
    }, [patch]);
    const { value: searchInput, setValue: setSearchInput } = useDebouncedUrlInput(search.search ?? "", commitSearch);
    // sortBy / sortOrder; filters; queryParams via useMemo; setPage, setPageSize (resets page: 1)
    // Never `useState(search.search)` + `useDebounce` + effect: see frontend-route search-state.md
}

export function useDistributionCenterQuery(params: QueryDistributionCenterDTO) {
    const q = useDistributionCenter(params);
    return { data: q.distributionCenters?.items ?? [], meta: q.distributionCenters, ...q };
}
```

`mutate` vs `mutateAsync`:
- `mutate(data, { onSuccess: () => close() })` for simple event handlers.
- `mutateAsync` inside try/catch when the caller awaits: a form submit that maps errors with
  `handleApiFormError`, or chained mutations (`const parent = await createParent.mutateAsync(...)`).
- Optimistic updates use `onMutate` only when the UI must feel instant. Roll back in `onError`.

## Option lists and pickers

A picker hook in its own file (`use.<feature>-picker.ts`, kebab-case leaf) loads one page of
options with a longer `staleTime`, then maps to `{ value, label, description }`:

```ts
const query = useQuery({ ...distributionCenterQueries.list({ is_active: true, sortBy: "name", sortOrder: "asc", take: 500 }), staleTime: 5 * 60_000 });
```

- Explain in a comment why one page is complete (here: the server caps active distribution centers at 200).
- Merge the options the record already carries, so a retired option never blocks an edit.
- A deliberate projection (selector fields only) uses the shared `ResponseXOptionDTO`. Parse
  `ResponseXOptionSchema.array()` at the service or query boundary.

## Infinite query

Ticketing pagination is `page` / `take` with a `total`. An infinite list derives the next page from it
(example `distribution-center.queries.ts`):

```ts
all: (params: Omit<QueryDistributionCenterDTO, "page"> = {}) =>
    infiniteQueryOptions({
        queryKey: ["distribution.center", "all", params],
        initialPageParam: 1,
        queryFn: ({ pageParam }) => distributionCenterService.list({ ...params, page: pageParam, take: 100 }),
        getNextPageParam: (lastPage) => (lastPage.page * lastPage.take < lastPage.total ? lastPage.page + 1 : undefined),
    }),
```

Read pages with `q.data?.pages.flatMap((page) => page.items)`. A list screen in mode 2 or 3
fetches the next page from a "Muat lagi" button (`frontend-route` `references/list-modes.md`).

## Idempotency key (FS10)

When the shared request schema has `idempotency_key`, the WRITE hook owns the key
(example `useFormReplenishmentPlanApprove` in `features/replenishment-plan/use.replenishment-plan.ts`; no Ticketing file has it yet):

1. `useState(() => crypto.randomUUID())` per hook instance.
2. A new key when the dialog opens (`open` goes from false to true).
3. A new key when the payload changes between attempts (compare a JSON key of the body without
   `idempotency_key`). A retry of the same payload reuses the key.
4. A new key after success.
5. The key goes in the JSON body as `idempotency_key`, as the shared schema declares.

## Update a loaded list after a save

Use this pattern when a loaded list must show a confirmed change immediately.

- Apply confirmed field values to affected cached rows before invalidating a loaded list (L130).
- Patch rows that the response identifies or guarantees have the saved value.
- Revalidate ambiguous bulk results. Let the server supply the order, page boundaries, and total.
- Respect each cached query's filters. Remove a cached row when its confirmed value excludes it.
- Let revalidation insert rows into filtered pages.
- Keep the table visible and controls usable during background revalidation (DS-M04).
- Show the refresh indicator on a loaded list only during a user-requested refresh.
- Use a skeleton when the list has no cached result and its initial query is pending.
- Hold the list response in a regression test. Assert the new value, the mounted table, and the idle refresh indicator.

## Cross-feature invalidation

A mutation that changes data of other features invalidates their roots. Put a shared helper in
`src/lib/` when two features need the same set (example `src/lib/replenishment-cache.ts`):

```ts
export const invalidateReplenishmentPlan = async (client: QueryClient): Promise<void> => {
    await Promise.all([
        client.invalidateQueries({ queryKey: ["replenishment.plans"], type: "all" }),
        client.invalidateQueries({ queryKey: ["replenishment.plan.lines"], type: "all" }),
        client.invalidateQueries({ predicate: (query) => query.queryKey[0] === "stock-position" && query.queryKey[1] !== "run", type: "all" }),
    ]);
};
```

## Tests outline

Recipes: `frontend-testing` `references/patterns.md`. Per feature, in `src/test/<module>/`:

- `<feature>.service.test.ts` — `vi.mock("@/lib/api", () => ({ apiFetch: vi.fn() }))`. Assert the
  exact calls: `expect(apiFetchMock.mock.calls).toEqual([["/distribution-center", { searchParams: {...} }], ...])` (FQ07).
- `use.<feature>.test.tsx` — `/** @vitest-environment jsdom */`, `vi.mock` the service module,
  `renderHook` with a fresh `QueryClient` (`retry: false`) and a `JotaiProvider` around it.
  Assert the service call and `invalidateQueries` with `{ queryKey: [ROOT], type: "all" }`.
- Combined hook: assert that a list `refetch()` does not call the detail service (skipToken)
  and that `isError` stays `false` after it.
- Idempotency: the same payload reuses the key; a changed payload and a success get a new key.
