# L232 — AGY review needs a long background timeout

Date: 2026-12-23 · Area: tooling · Source: review · Status: active
Keywords: agy, timeout, background, review, gemini, killed

## Symptom

The DESIGN review round 1 of `fe-fiori-foundation` ran `agy --mode plan --sandbox ... --model gemini-4-neon-high` as a background Bash command with `timeout: 600000`. The harness killed it at 10 minutes. The reply file stopped inside its `Coverage:` line with `error: interrupted`.

## Cause

A high-effort AGY reviewer reads many files one call at a time. A 350-line plan diff plus 30 reference files took more than 10 minutes. The launch used a 10-minute timeout from habit, and no transport row named a minimum.

## Rule

Launch an AGY reviewer in the background with a timeout of 1800000 ms or more.

## Guard

`orchestrator/references/transports.md` §2, below the reviewer table: run an AGY reviewer in the background with a timeout of 1800000 ms or more (L232).

## Evidence

`docs/reviews/2026-12-24-fe-fiori-foundation-design-r1.md` (the verdict and all findings arrived; only the coverage line was cut).
