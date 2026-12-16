# Export CSV — Reference Implementations and Drift

> **Status:** Ticketing has no export or report feature yet. No dataset has the typed report
> endpoints. The example dataset in this skill is the `replenishment-plan` list (UI: "Rencana
> Replenishment"), which has no module yet (`docs/product-context.md` → Implementation Status).

## Canonical

| Part | Ticketing file | Note |
|---|---|---|
| Shared report contract | No Ticketing reference yet; follow the template (`templates/export.schema.md`) | Generic union + strict per-dataset query; no paging fields. `packages/shared/src/report/` does not exist yet |
| BE service, controller, route | No Ticketing reference yet; follow the template | For the module layout and list query, copy `apps/api/src/modules/application/activity-log/` |
| BE `csvResponse` | `apps/api/src/lib/api.response.ts` | `text/csv; charset=utf-8` and `Content-Disposition` |
| BE with a dedicated export key | No Ticketing reference yet; follow the template | Add the key to `packages/shared/src/rbac/permissions.ts`; a real key also goes into the regenerated ERP manifest (ADR 0011) |
| BE with a reversible escape | No Ticketing reference yet; follow the template | A reversible marker keeps a formula-like cell importable |
| FE `apiFetchBlob` | `apps/web/src/lib/api.ts` | Returns a `Blob`, throws `ApiClientError` |
| FE report buttons | `apps/web/src/components/ui/table/report-actions.tsx` | `GenericReportActions` |
| FE service, builder, hook | No Ticketing reference yet; follow the template | For the feature layout, copy `apps/web/src/features/activity-log/` |
| FE separate CSV and print keys | No Ticketing reference yet; follow the template | Two `<Can>` blocks, one per key |

## Drift

Ticketing has no export drift to track, because no export exists. Known gaps to close with the first
export:

1. **No shared CSV writer.** `src/lib/` has no CSV writer. The first export adds one
   (single-writer file, flow §6.3) with formula escaping, BOM, and CRLF.
2. **No report helpers.** `packages/shared/src/report/report.schema.ts`, `src/lib/table-report.ts`,
   and the web hooks and `lib` files named in `references/frontend.md` do not exist yet.
3. **Rate limit (S15).** `rateLimiter` exists in `src/middleware/rate.limit.ts`. No export route
   uses it yet.
4. **Client helper.** `apps/web/src/components/ui/table/export.ts` → `exportToCSV` has no
   caller, no formula escaping, and uses LF line ends. Treat it as review only.
5. **Filenames.** New code uses Indonesian kebab-case (`rencana-replenishment.csv`).

No XLSX export exists. Do not fix drift inside an unrelated task. Name it in the plan as a
follow-up.
