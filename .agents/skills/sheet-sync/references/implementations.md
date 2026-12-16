# Google Sheets Mirror — Implementations and Drift

> **Status:** Ticketing has no Google Sheets mirror yet. The example module is `distribution-center`
> (UI: "Pusat Distribusi"), which has no module yet (`docs/product-context.md` → Implementation
> Status). `src/lib/google-sheets.ts` does not exist yet either.

No Ticketing mirror exists. The table shows the names a first mirror uses:

| Module | BE folder | FE folder | Queue | Kill switch |
|---|---|---|---|---|
| Distribution center (example) | `distribution-center/sheet/` | `features/distribution-center/sheet/` + `distribution-center-sheet-{link-button,sync-drawer}.tsx` | `QUEUES.DISTRIBUTION_CENTER_SHEET_SYNC` | `DISTRIBUTION_CENTER_SHEET_SYNC_ENABLED` |

## Canonical

| Part | Ticketing file | Why |
|---|---|---|
| Structure, service, worker, tests | No Ticketing reference yet; follow the template. For a BullMQ queue and worker read `apps/api/src/queues/activity-log.queue.ts` and `apps/api/src/modules/auth/cleanup/` | Target: header check before every action; shared response schemas with a state `z.enum` |
| Enqueue error handling, failure writes | No Ticketing reference yet; follow the template | Enqueue catches and logs; the worker calls `recordFailure` / `resolveFailures` in the service |
| Frontend | No Ticketing reference yet; follow the template. For the feature layout copy `apps/web/src/features/integration-client/` | A link button, a drawer, and component tests |

## Gaps to close with the first mirror

| Where | Gap | Standard |
|---|---|---|
| `sheet.queue.ts` enqueue functions | An enqueue that does not catch turns a Redis error into an unhandled rejection when callers use `void` | Catch and log inside the enqueue function (G06) |
| `enqueue…ResyncAll` | A job state check that treats only `completed` and `failed` as finished | Running = `waiting | active | delayed`; remove any other state |
| Per-record `jobId` | `${action}-${id}` or `${action}-${slug}` | Both are deterministic (J03). Use the id; add the slug to the payload only when the id is an `Int` |
| `sheet.worker.ts` | A worker that imports `config/prisma` to write failures | Put failure writes in the service (A04); the worker calls the service |
| Worker `failed` handler | `void handleWorkerFailed(...)` with no catch | Catch and log in the handler |
| `sheet.utils.ts` row lookup | A fallback from the slug to other columns | Slug only for a new mirror |
| Routes | A status GET behind the update key | Read key for the status GET |
| Shared sheet schema | Plain TS types and `state: z.string()` | Zod schemas + DTOs and a state `z.enum` (H01, G12) |
| `<X>SheetSyncFailure.action` | `VarChar(16)` free text | A new model uses a Prisma enum (G12) |
| `sheet.utils.ts` | No `'` prefix for formula-like text with `USER_ENTERED` | Escape user text (S18) |
| `src/lib/google-sheets.ts` | Does not exist yet. A client with no request timeout | Create it with the first mirror, with a timeout (C04). Keep it a class: tests `spyOn` its prototype |
| FE `sheet.schema.ts` | A file that only re-exports shared schemas | Import from `@ticketing/shared` directly (FD01) |
| FE `use.sheet.ts` | `queryKey` in the hook, `enabled` flag, `useEffect` to reset polling, `useMutation` hooks not named `useAction*` | Query factory in `sheet.queries.ts` (FA06), `skipToken` (FD10), `useAction*` names (FD10) |
| FE services | No response parse with the shared schema | Parse the response (FD02) |
| FE drawer | `STATE_LABEL: Record<string, string>` | Typed with the shared enum (FU07) |

## Facts not verified

- The Google Sheets quota (60 requests per minute per user) comes from the old skill text and the
  Google documentation, not from a test in this repo.
- No test proves that `concurrency: 1` is enough when two API instances run two worker processes.
  Today one worker process runs (`src/worker.ts`). Two worker processes would break the
  serialization; ask before you scale the worker.
