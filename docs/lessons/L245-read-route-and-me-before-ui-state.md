# L245 — Read the route file and the /me schema before a design names URL state or a viewer check

Date: 2026-12-25 · Area: docs · Source: review · Status: active
Keywords: ui.md, design, hash, tab, search param, me, person id, viewer, route

## Symptom

The ticket-kanban `ui.md` named a search param `?tab=papan`. It also named a tab check "is the viewer the PIC or a helper". The DESIGN review (r1 F5) and the PLAN review (r1 F12) found both wrong.

## Cause

The design followed the screen pattern from memory. The ticket route selects tabs by the URL hash (`apps/web/src/app/(application)/ticket/$number.tsx:41-47`). `/me` holds `sub`, not the person id. So the web app cannot compare the viewer with the PIC (`packages/shared/src/me/me.schema.ts:4-15`).

## Rule

Before ui.md names a URL param or a viewer-identity check, read the route file and the /me schema.

## Guard

None yet. Fold candidate: `feature-design` step 3 ("Find the elements"). It reads the route file of each touched screen and the `/me` schema first.

## Evidence

`docs/reviews/2026-12-25-ticket-kanban-design-r1.md` (F5), `docs/reviews/2026-12-25-ticket-kanban-plan-r1.md` (F12); fixes in `bfdc6269` and `06ef1c9b`.
