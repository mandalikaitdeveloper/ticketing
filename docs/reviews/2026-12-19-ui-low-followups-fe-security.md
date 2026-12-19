# Security review: ui-low-followups (FE, task T4)

Date: 2026-12-19 · Reviewer: claude:opus-5.5 (orchestrator, self-review of position FE) · Base: `6d90415`, commit `8cd944c`.

Scope: apps/web (`features/it-calendar/components/calendar-bar.tsx`, `components/ui/form/multi.select.tsx`, `components/ui/dialog.tsx`; tests)
Skill: frontend-security-review
Findings: none
Remediation: none needed
Re-review: the checklist below was run on `git diff 6d90415..8cd944c -- apps/web`; the `bun run check:security` output is in the Scan section

Status: PASS

## Checklist walk

- Permission layers: no route guard, `<Can>`, sidebar entry, or permission check changed.
- Token storage, refresh, redirects, `return_to`: not touched.
- XSS and print: the bar title, the PIC name, and the chip labels render as React text nodes. No `dangerouslySetInnerHTML`, no HTML string, no print path. The calendar test for AC43 (markup in the title stays text) still passes.
- `VITE_` env: no change.
- Error leakage: no error path changed.
- Client trust and integrity: the chip remove control changes only the form value. The server validates `helper_ids` as before. Disabled and loading states keep the remove button disabled (`multi-select.test.tsx`), so a removal before the options load cannot drop a saved helper.
- Dialog footer: CSS classes only. The scroll indicator stays `pointer-events-none`; no new handler.
- Uploads and downloads: not touched.
- Dependencies: none changed; `bun audit` is not needed.
- Later source commits `562ac60` and `56d2424` (CODE review r1 and r3): CSS classes on `DialogFooter` and the two calendar dialogs, the removal of a dead fallback in `calendar-bar.tsx`, and one test. No handler, data path, or permission changed; the checklist result stays the same.

## Scan

`bun run check:security -- --base "$(bun scripts/branch-base.ts --merge-base)" --head HEAD` (base `6d90415`, run on the commit that added this file):

```
security-quality: PASS (8 changed files, 1 security scope(s))
```
