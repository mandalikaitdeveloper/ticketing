# L225 — Run verify-greps in the local frontend final verify

Date: 2026-12-21 · Area: frontend · Source: verify · Status: active
Keywords: verify-greps, frontend-verify, final-verify, DS-S01, radius, CI

## Symptom

PR #215 failed the CI job `frontend-gate` at step [6g] DS-S01. The legend swatches in
`workload-card.tsx:56-57` used `rounded-[2px]`. The local final verify was green.

## Cause

The local final verify ran the commands of the `AGENTS.md` frontend Definition of done. That list
does not name `verify-greps.ts`, but `frontend-verify` step 6 and CI do. The UI component
`chart.tsx` had the same hit, and only `--include-ui` shows it.

## Rule

In the frontend final verify, run verify-greps.ts with the merge base before the push.

## Guard

`frontend-verify` step 6 names the command and the `--include-ui` flag. The `AGENTS.md`
Definition of done does not list it yet: none yet for that list (follow-up on a `docs/` branch).

## Evidence

CI run 50879278692 (`frontend-gate`, step verify-greps). Fix commits 01040b59 and the
`chart.tsx` commit on `feature/it-dashboard-layout`.
