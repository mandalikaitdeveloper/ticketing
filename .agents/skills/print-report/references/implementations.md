# Print and Report — Implementations and Drift

> **Status:** Ticketing has no print or report feature yet. The example dataset is the
> `replenishment-plan` list (UI: "Rencana Replenishment"), which has no module yet
> (`docs/product-context.md` → Implementation Status).

## Canonical

| Side | Path | Why |
|---|---|---|
| BE table report | No Ticketing reference yet; follow the template. For the module layout copy `apps/api/src/modules/application/activity-log/` | Target: read-only `RepeatableRead`, count + cap, membership, ordered SQL, activity log |
| BE document data | No Ticketing reference yet; follow the template | Dedicated print permission and a server-built DTO |
| FE table report | No Ticketing reference yet; follow the template. For the feature layout copy `apps/web/src/features/activity-log/` | Uses the shared helpers with no local copy |
| FE document print | No Ticketing reference yet; follow the template | Uses `renderDocumentPrintHtml`; no local CSS or escape function |
| FE shared print builders | `apps/web/src/lib/utils/print-report.ts` (`renderCanonicalPrintHtml`, `renderDocumentPrintHtml`), `apps/web/public/print-host.html`, `apps/web/src/components/ui/table/report-actions.tsx` | These exist today; tests: `apps/web/src/test/lib/print-report.test.ts` |

## Drift

| Where | Drift | Standard |
|---|---|---|
| `apps/web/src/components/ui/print-report.tsx` (`PrintReport`) | No feature imports it; only its test does | Do not use it for new work. Popup HTML is the standard |
| `apps/web/src/components/ui/table/report-actions.tsx` | Inline prop type, not a named `Props` type | FT06 for new components |
| Missing helpers | `src/lib/table-report.ts` (API), `packages/shared/src/report/report.schema.ts`, `src/lib/utils/table-report.ts`, `src/hooks/use-table-report-actions.ts`, `src/hooks/use-table-report-selection.ts`, and `printTableReportInHost` do not exist | Create each one with the first report (single-writer areas, flow §6.3) |
| Print CSS | Literal slate colors outside the DS-P01 exception list. The palette gate does not see CSS strings | Review only. Keep print CSS inside `print-report.ts` |
| `preparedBy` | Built inline per page | Review only. No shared helper exists yet |
| `printTableReport` vs a document print | Table report opens the popup before the request; a document print loads data first (query) and opens on click | Both are valid: open in the click handler, never after an `await` |

## Facts not verified

- No browser run checked page breaks.
