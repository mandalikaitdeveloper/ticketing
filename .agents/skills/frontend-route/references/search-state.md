# Frontend routes — search state in the URL

Moved from `SKILL.md` to keep the skill short. The rules it applies are listed in the skill;
this file holds the code. Rules: FD04, FU06, FT05.

### Table state hook

`use<X>TableState` in `use.<feature>.ts` is the only place that reads and writes list search
params. The list component calls it; the route file only declares `validateSearch`. Real source with the same shape:
`apps/web/src/features/activity-log/use.activity-log.ts` (`useActivityLogTableState`). The route is
`apps/web/src/app/(application)/activity-log/index.tsx`. The sample below uses the illustrative
`distribution-center` (Ticketing has no such module yet).

```ts
const ROUTE_ID = "/(application)/distribution-center/";   // route id: keeps the group
const ROUTE_PATH = "/distribution-center/";               // URL path: no group

export function useDistributionCenterTableState() {
    const navigate = useNavigate({ from: ROUTE_PATH });
    const search = QueryDistributionCenterSchema.parse(useSearch({ from: ROUTE_ID }));
    const patch = useCallback(
        (next: Partial<QueryDistributionCenterDTO>) =>
            navigate({ from: ROUTE_PATH, search: (prev: QueryDistributionCenterDTO) => ({ ...prev, ...next }) }),
        [navigate],
    );
    // No commit on mount (a deep link keeps its page); the input follows the URL on Back.
    const commitSearch = useCallback((value: string) => {
        void patch({ search: value.trim() || undefined, page: 1 });
    }, [patch]);
    const { value: searchInput, setValue: setSearchInput } = useDebouncedUrlInput(search.search ?? "", commitSearch);

    const queryParams = useMemo<QueryDistributionCenterDTO>(
        () => ({ page: search.page ?? 1, take: search.take ?? 25, search: search.search || undefined, status: search.status }),
        [search],
    );
    return {
        search: searchInput,
        setSearch: setSearchInput,
        queryParams,
        setPage: (page: number) => patch({ page }),
        setPageSize: (take: number) => patch({ take, page: 1 }),
    };
}
```

- A list with sort params adds `sortBy`, `sortOrder`, and an `onSort` callback. No Ticketing
  reference yet; follow the template. `onSort` accepts only keys of the shared `sortBy` enum
  and resets `page: 1`.

- Narrow `search` with the shared schema (`QueryXSchema.parse(useSearch(...))`), not with a cast
  (FT03). The route's `validateSearch` already parsed it, so this call does not throw.
- `queryParams` is the input of `xQueries.list(...)`, so the cache key holds every filter (FA06).
- Each filter setter resets `page: 1`. `setPageSize` resets `page: 1` too.
- A reset button clears the input text and patches every filter to `undefined`.
- Trash mode is a filter like any other. Use the field that the shared query schema defines;
  a `toggleTrashMode` setter patches it and resets `page`. No Ticketing reference yet; follow the
  template.

### Debounced search input

Two helpers live in `@/shared/hooks`:

| Helper | Use |
|---|---|
| `useDebouncedUrlInput(urlValue, onCommit)` | Keeps local text, commits after 500 ms, and follows URL changes from outside (back button, reset) without a second commit (`src/shared/hooks.ts:20`). Use it for every search input that mirrors a URL param |
| `useDebounce(value, delay = 500)` | Plain timer hook. Not for a URL-backed search input |

**Anti-pattern — search input initialised once from the URL.** Do not write this:

```ts
const [searchInput, setSearchInput] = useState(search.search ?? "");   // read once on mount
const debouncedSearch = useDebounce(searchInput, 500);
useEffect(() => { patch({ search: debouncedSearch || undefined, page: 1 }); }, [debouncedSearch, patch]);
```

- `useState` reads the URL value only on mount. After back or forward navigation the URL
  changes, but the input keeps the old text.
- The effect also runs on mount and patches `page: 1`, so a deep link to page 2 or later
  loses its page.
- Check for this pattern with `grep -rn 'useState(search.search' apps/web/src`. At the time
  of writing, `apps/web/src` has no match. Move any new match to `useDebouncedUrlInput`,
  test-first.
- `useQueryParams()` (`get`, `set`, `batchSet` with `replace: true`) is route-agnostic. Use it
  only in shared components that cannot name a route id; feature screens use the typed
  `useSearch({ from })`.
- Search text goes to the API. Never put a name, phone number, or other personal data in other
  search params (FS11).
