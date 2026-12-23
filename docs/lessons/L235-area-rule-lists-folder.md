# L235 — A file list missed a control the rule covered

Date: 2026-12-23 · Area: process · Source: execution · Status: active
Keywords: plan, files, folder, scope, worker, stopped, shell

## Symptom

The Codex worker of `fe-fiori-foundation` stopped at T7 with `Outcome: failed (T7 scope gap)`. BR13 needs 44px shell targets, but `components/layout/menu-search-trigger.tsx` (36px in the drawer) was not in the T7 file list.

## Cause

The plan listed the shell files that the audit named (`topbar`, `sidebar`, `sidebar-nav`, `menu-search`). BR13 covers every shell control, and the folder has more control files. Two review rounds checked the listed paths, not the missing ones.

## Rule

When a task applies a rule to every control of an area, list its folder, not remembered files.

## Guard

`feature-plan/SKILL.md` → Task rules, `Files` row: a rule over every control of an area lists the folder (L235).

## Evidence

Worker report `/tmp/fe-fiori/fe-1-out.txt` (not kept); plan ledger rows `launch T6–T13` and `T7 scope fix` (7a51f321).
