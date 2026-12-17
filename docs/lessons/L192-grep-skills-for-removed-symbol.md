# L192 — Grep skills for removed symbol

Date: 2026-12-17 · Area: process · Source: review · Status: active
Keywords: grep, skills, for, removed, symbol

## Symptom

`frontend-security-review` still named `isSuperAdminAtom` and the `"*"` wildcard bypass after RBAC removed them (`homeFor`, `effectiveKeys`).

## Cause

L055 makes the plan grep tests for a removed symbol. It does not name the skill files, so stale skill text stayed.

## Rule

When a change removes a symbol, grep .agents/skills for it and fix each hit in the same plan.

## Guard

Checklist line in `.agents/skills/feature-plan/SKILL.md` (a task that removes or renames a symbol greps `.agents/skills/` and `docs/`), and the fixed line in `frontend-security-review`.

## Evidence

RBAC and FE takeover runs, 2026-12-17. The evidence template of both security skills already holds `Re-review:` and `Status: PASS`.
