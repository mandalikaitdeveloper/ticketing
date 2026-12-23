# L236 — Contrast target measured on two surfaces only

Date: 2026-12-23 · Area: frontend · Source: browser · Status: active
Keywords: contrast, token, input, ring, muted, surface, wcag

## Symptom

The sap-fiori inspector reported `field-boundary` 2.99:1 at 1280px on the ticket assignment page. The search field and the two filter selects sit on the lg filter row `bg-muted/50`.

## Cause

ADR 0028 and `docs/DESIGN.md` → Accessibility targets measured `--input #6892AE` and `--ring #5E93B4` only on `card` and `background`. The DESIGN filter row recipe puts fields on `bg-muted/50`, a darker surface that nobody measured.

## Rule

Measure a boundary or ring token against every surface a field sits on, muted included.

## Guard

The line in `.agents/skills/frontend-design/references/visual-alignment.md` → Accessibility targets. The palette arch test locks the new values (`apps/web/src/test/arch/palette.arch.test.ts`).

## Evidence

Plan `docs/plans/2026-12-24-fe-fiori-foundation.md` note N5 and its visual ledger row. Inspector report `.design-board/fe-fiori-foundation-visual-2026-12-24/admin/report-assignment.md` (gitignored scratch).
