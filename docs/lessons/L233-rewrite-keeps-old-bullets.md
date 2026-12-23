# L233 — A section rewrite dropped an approved bullet

Date: 2026-12-23 · Area: docs · Source: review · Status: active
Keywords: rewrite, bullet, dropped, regression, review, fix, design

## Symptom

DESIGN review r2 of `fe-fiori-foundation` found a high regression. The r1 fix rewrote section D1 of the plan and dropped the bullet that moves field boundaries to `border-input`. Without it, the `--input` token change fixes no field (BR1, AC1).

## Cause

The author rewrote the whole `## Design` section in one replace to apply 13 findings. Nobody compared the old and the new bullet lists, so a bullet that no finding touched was lost.

## Rule

After you rewrite a doc section for a fix, check each old bullet: kept, moved, or removed on purpose.

## Guard

`orchestrator/references/review-loop.md` step 5 (Fix): after a rewrite of a doc section, check each old bullet against the new text (L233).

## Evidence

`docs/reviews/2026-12-24-fe-fiori-foundation-design-r2.md` finding F1; fix commit 5aa799ae.
