# L173 — Give each side its own CI gate job

Date: 2026-12-17 · Area: tooling · Source: user correction · Status: active
Keywords: ci, sop-gate, backend-gate, frontend-gate, shared-gate, turbo, filter, check name

## Symptom

From contract lock `e68cf73` on, every SOP Gate run failed the `sop-gate` check (for example run 49918058828). The only error was a web typecheck error in `apps/web/src/test/auth/session.fixture.ts`. The user read the red `sop-gate` check as a broken CI workflow.

## Cause

One job, `sop-gate`, ran `bunx turbo run gate` for `apps/api`, `apps/web`, and `packages/shared`. The check name did not say which side failed. Only the job log showed the package.

## Rule

Give each side its own CI gate job, so a red check names the side that failed.

## Guard

`.github/workflows/sop-gate.yml` has `backend-gate`, `frontend-gate`, and `shared-gate`, each with `turbo run gate --filter=<package>`. `ci-ok` needs all three. `docs/testing/ci.md` → Jobs lists them.

## Evidence

Plan `docs/plans/2026-12-17-ci-split-gate-per-side.md`; model: RUST-TURBO `.github/workflows/ci.yml` (jobs `backend` and `frontend`).
