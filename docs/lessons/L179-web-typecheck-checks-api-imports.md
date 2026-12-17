# L179 — The web typecheck checks apps/api imports with stricter flags

Date: 2026-12-17 · Area: tooling · Source: verify · Status: active
Keywords: typecheck, web, apps/api, noUnusedLocals, verbatimModuleSyntax, frontend-gate

## Symptom

`bun run --cwd apps/web typecheck` failed with 3 errors in `apps/api` files: TS6133 (`bool` in `config/env.ts`, `ResponseHolidayDeleteDTO` in `holiday.service.ts`) and TS1484 (`ZodSchema` in `lib/validator.ts`). The same errors were on `origin/main`.

## Cause

The web app imports the API route types (`@ticketing/api/client`), so its stricter tsconfig (`noUnusedLocals`, `verbatimModuleSyntax`) checks `apps/api` source too. The API typecheck is looser and passed. CI runs `frontend-gate` only when a PR changes `apps/web`, so backend-only PRs merged the errors unseen.

## Rule

Before the first apps/web commit, run the web typecheck once; it also checks apps/api imports.

## Guard

None yet. Candidate: run the web typecheck in `backend-verify` when `apps/api/src/` changes, or align the API tsconfig flags.

## Evidence

Commit 26d2044 (T9b) on `bugfix/rev01-followups`; ledger of `docs/plans/2026-12-17-rev01-followups.md`.
