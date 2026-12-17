# L193 — Fe ownership names app folder

Date: 2026-12-17 · Area: process · Source: execution · Status: active
Keywords: fe, ownership, names, app, folder

## Symptom

The T15b gate lived in `apps/web/src/app/(application)/route.tsx`. The plan owned only `src/features/`, so the task had no write path.

## Cause

The ownership row copied the feature folder pattern. The route guard sits in the app folder.

## Rule

In a plan, the fe ownership row names apps/web/src/app/ as well as src/features/.

## Guard

The `fe` rule in `.agents/skills/feature-plan/SKILL.md` → Ownership rules and the `fe` row of `templates/plan.md` own `apps/web/src/app/`.

## Evidence

RBAC FE plan, task T15b, 2026-12-17. Related: L039.
