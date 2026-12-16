# Template — List Route (three loading modes)

Example feature: `integration-client` (real code). The backend list endpoint is
`GET /api/app/integration-clients` with `search`, `status`, `page`, and `take` (shared
`QueryIntegrationClientSchema`). It returns
`PaginatedResponse<ResponseIntegrationClientDTO, QueryIntegrationClientDTO>`. Drop the params
your endpoint does not have. This list has no sort params; the template shows none.

Before you copy: read the screen's mode in `docs/modules/<module>/ui.md` → "List loading mode".
If it is missing, ask the user exactly:

"Mode daftar untuk <screen>? 1 = paginasi (default), 2 = infinite scroll,
3 = infinite scroll + virtualisasi"

Record the answer in `ui.md` before you write code. Then copy the shared parts and one mode.

| Part | Mode 1 `paged` | Mode 2 `infinite` | Mode 3 `infinite-virtual` |
|---|---|---|---|
| URL search | shared query schema | same schema; `page`/`take` ignored | same as mode 2 |
| Loader | `query(...)` + `xQueries.list` | `infiniteQuery(...)` + `xQueries.feed` | same as mode 2 |
| Component | `DataTable` with pager | `DataTable` + "Muat lagi" footer | `DataTable virtualize` + "Muat lagi" footer |

Owned elsewhere, used here:
- Service, query factory (`list`, `feed`, root key), feature hooks: `frontend-api-client` →
  `references/client.md`.
- `DataTable`, `SortableHeader`, columns, `TableSkeleton`: `frontend-ui` → `references/data-table.md`.
- `requirePermission`, `<Can>`, `PERMISSIONS`: `frontend-auth`.
- Table state hook: `references/search-state.md`.

## Shared — the search schema

The search schema is the shared query schema. Do not write a local one (FT02, FD01).

```ts
// packages/shared/src/integration/client/client.schema.ts (contract, backend owner)
export const QueryIntegrationClientSchema = z.object({
  search: z.string().trim().max(100).optional(),
  status: IntegrationClientStatusEnumSchema.optional(),
  page: zQueryNumber.pipe(z.number().int().min(1)).default(1).optional(),
  take: zQueryNumber.pipe(z.number().int().min(1).max(100)).default(25).optional(),
});
```

- A missing filter or sort field is a contract change: the backend owner adds it first
  (`backend-endpoint`, flow §6.2).
- Test the schema in `packages/shared` (backend owner) and the table state hook in
  `src/test/<module>/` (FQ01).

## Mode 1 `paged` — route file

```tsx
// src/app/(application)/integration-client/index.tsx
import { createFileRoute } from "@tanstack/react-router";
import { requirePermission } from "@/features/auth/require-permission";
import { PERMISSIONS } from "@ticketing/shared/rbac/permissions";
import { TableSkeleton } from "@/components/ui/usage/table.skeleton";
import { QueryIntegrationClientSchema } from "@ticketing/shared/integration/client/client.schema";
import { integrationClientQueries } from "@/features/integration-client/integration-client.queries";
import { IntegrationClientList } from "@/features/integration-client/components";

export const Route = createFileRoute("/(application)/integration-client/")({
    beforeLoad: ({ context }) => requirePermission(context.store, PERMISSIONS.ticketing.integrationRead),
    validateSearch: (search) => QueryIntegrationClientSchema.parse(search),
    loaderDeps: ({ search }) => ({ search }),
    loader: ({ context, deps }) =>
        context.queryClient.query({ ...integrationClientQueries.list(deps.search), staleTime: "static" }),
    pendingComponent: () => <TableSkeleton />,
    component: IntegrationClientList,
});
```

The real file differs in two places. It uses `ensureQueryData` in the loader, and it has no
`pendingComponent`. New lines use `query` (FD05).

## Mode 1 `paged` — list component (excerpt)

```tsx
// src/features/integration-client/components/index.tsx
export function IntegrationClientList() {
    usePageTitle("Integrasi API");
    const table = useIntegrationClientTableState();
    const { clients, isLoading, isFetching } = useIntegrationClients(table.queryParams);
    const [formOpen, setFormOpen] = useState(false);
    const columns = useMemo(() => IntegrationClientColumns(), []);

    return (
        <div className="flex w-full flex-col gap-5">
            {/* header: h1 + description + <Can perm={PERMISSIONS.ticketing.integrationManage}> create Button */}
            <Card className="rounded-md border-border shadow-none">
                <CardHeader className="p-4 md:p-6">
                    <InputGroup className="w-full bg-card md:w-72">
                        <InputGroupAddon><Search className="size-4 text-muted-foreground" /></InputGroupAddon>
                        <InputGroupInput placeholder="Cari kode atau nama client..." value={table.search}
                            onChange={(event) => table.setSearch(event.target.value)} aria-label="Cari client integrasi" />
                    </InputGroup>
                </CardHeader>
                <CardContent className="border-t border-border p-6">
                    {isLoading || isFetching ? <TableSkeleton /> : (
                        <DataTable
                            tableId="integration-client-table"
                            columns={columns}
                            data={clients?.items ?? []}
                            page={table.queryParams.page ?? 1}
                            pageSize={table.queryParams.take ?? 25}
                            total={clients?.total ?? 0}
                            onPageChange={table.setPage}
                            onPageSizeChange={table.setPageSize}
                            getRowId={(row: ResponseIntegrationClientDTO) => row.code}
                        />
                    )}
                </CardContent>
            </Card>
            <IntegrationClientFormDialog client={null} open={formOpen} onOpenChange={setFormOpen} />
        </div>
    );
}
```

- The component reads the URL only through the table state hook. It never calls
  `Route.useSearch()` of a route file.
- This list has no delete action and no sort. A list with a row action passes a callback that
  returns the `mutateAsync` promise, so `ConfirmDialog` stays open on a failure
  (`templates/form-routes.md` → Destructive actions).
- Columns live in `components/table/columns.tsx` (`frontend-ui`).

## Mode 2 `infinite` — route file and component

```tsx
// loader: first page only; page and take never come from the URL
loader: ({ context, deps }) => {
    const { page: _page, take: _take, ...filters } = deps.search;
    return context.queryClient.infiniteQuery({ ...integrationClientQueries.feed(filters), staleTime: "static" });
},
```

```tsx
// feature component (excerpt)
const { page: _page, take: _take, ...filters } = table.queryParams;
const feed = useInfiniteQuery(integrationClientQueries.feed(filters));
const rows = feed.data?.pages.flatMap((p) => p.items) ?? [];      // derived in render (FT05)
const total = feed.data?.pages[0]?.total ?? 0;

<DataTable tableId="integration-client-feed" columns={columns} data={rows}
    page={1} pageSize={rows.length || 1} total={rows.length}
    onPageChange={() => {}} onPageSizeChange={() => {}} virtualize={false} />
<DataTableLoadMore                               // new: components/ui/table/data-table-load-more.tsx (frontend-ui)
    loaded={rows.length} total={total}
    hasNextPage={feed.hasNextPage} isFetching={feed.isFetchingNextPage}
    onLoadMore={() => void feed.fetchNextPage()} />
```

- `integrationClientQueries.feed` is the `infiniteQueryOptions` from `references/list-modes.md`;
  it does not exist in this feature yet.
- `DataTable` always renders its pager today. Hiding it for modes 2 and 3 is part of the new
  footer task in `frontend-ui`; agree the props there before you build the screen.
- `DataTableLoadMore` shows "Muat lagi", a disabled state while fetching, and an
  `aria-live="polite"` count "Menampilkan N dari total" (FU04).

## Mode 3 `infinite-virtual`

Same route and query as mode 2. Pass `virtualize` (the default) to `DataTable`, so only the
visible rows render. Keep the same footer.

## Checklist for a new list route

- [ ] Mode recorded in `ui.md`; the user chose it.
- [ ] `beforeLoad` guard, `<Can>` on the create button, sidebar `perm:` (FS01).
- [ ] `validateSearch` with the shared query schema; `loaderDeps` returns the search.
- [ ] The loader and the hook use the same factory call; new loader lines use `query` /
      `infiniteQuery` (FD05).
- [ ] Table state hook owns the URL; filter changes reset `page: 1`; search debounces (FD04).
- [ ] Mode 2/3: no `page` in the URL, "Muat lagi" button, live count, `maxPages` cap.
- [ ] Pending, empty, and error states (FU04). Indonesian text (FU08).
- [ ] Tests: table state hook, query factory, service calls (FQ01, FQ07).
