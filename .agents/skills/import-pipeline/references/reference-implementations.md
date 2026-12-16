# Import Pipeline — Reference Implementations and Gaps

> **Status:** Ticketing has no import feature yet. No file in this skill points at a Ticketing import. The
> example in this skill is the `demand-forecast` import (CSV rows: SKU, distribution center,
> period, quantity). `docs/product-context.md` → Implementation Status says it has no module yet.

## Canonical

| Part | Ticketing file | Note |
|---|---|---|
| Shared contract | No Ticketing reference yet; follow the template (`templates/import.schema.md`) | Zod schemas for every response (preview, enqueue, status, result), `z.uuid()` ids, state enum with 4 values, required-header list, `row_number` on issues |
| Execute, status, worker | No Ticketing reference yet; follow the template | Token-fenced lock released in `finally`, request marker, payload hash, state mapping, fixed `failed_reason`, resumable chunks |
| BullMQ job with a Redis lock | `apps/api/src/queues/activity-log.queue.ts`, `apps/api/src/queues/activity-log.processor.ts`, `apps/api/src/modules/auth/cleanup/` | Lock functions with a token, worker `completed` and `failed` handlers, registration in `src/worker.ts` |
| Module layout and list query | `apps/api/src/modules/application/activity-log/` | Schema re-export, service, controller, route |
| Row preview + bulk upsert | No Ticketing reference yet; follow the template | One row → one entity, header map, `errors` + `warnings` per row, batched DB checks, `ON CONFLICT` bulk upsert |
| FE service, queries, wizard | No Ticketing reference yet; follow the template | For the feature layout copy `apps/web/src/features/activity-log/`. Shared schema parse in the service, `skipToken`, polling stop on terminal state and 401/403/429 |
| FE permission + invalidation | No Ticketing reference yet; follow the template | Dedicated import key on all four routes and the route guard; invalidation once per `import_id` |

## Gaps to close with the first import

Backend:
1. **Helpers.** `src/lib/get.file.ts`, `src/lib/csv.ts`, and `src/lib/utils/import.cache.ts` do
   not exist yet. Create them with the first import (single-writer files, flow §6.3).
2. **Response types.** Use Zod schemas and parse each response, not TypeScript types alone.
3. **Lock.** Use a token-fenced lock with a request marker. Do not use the simple `"1"` lock
   that a worker `failed` handler can delete on every failed attempt.
4. **State values.** Map BullMQ states to 4 values (`queued`, `active`, `completed`, `failed`).
5. **`failedReason`.** Return a fixed message, never `job.failedReason` raw (E04).
6. **Permission keys.** One key on all four routes; use `PERMISSIONS.*`, not string literals.
   A real key also goes into the regenerated ERP manifest (ADR 0011).
7. **Size status.** Use `GetUploadedFile(c, 413)`, so a size error returns 413.
8. **Result retention (J10).** No import writes its result to Postgres. Add a result table when
   users need the result later.
9. **Row cap.** Set `IMPORT_MAX_ROWS`; do not rely on the 10 MB file limit only.

Frontend:
1. **No local mirrors (FD01).** Import types and header arrays from `@ticketing/shared`.
2. **`skipToken` instead of `enabled` (FD10).**
3. **Polling.** One interval in the query factory; stop on terminal state and on 401/403/429.
4. **Runtime parse.** Parse every response with the shared schema in the service.
5. **Route guard.** Use the execute key, not the read key.
6. **Components.** Use `@/components/ui/input` and `@/components/ui/progress`. No native
   `<input type="file">`, `<progress>`, or raw `<button>` option cards. No `useEffect` that
   copies the status into step state (FT05).
7. **Error surface.** Show errors inline or through `errorAtom`, not both.

Do not fix a gap inside an unrelated task. Name it in the plan as a follow-up.
