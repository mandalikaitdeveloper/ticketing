# L186 — Blanket approval keeps review records

Date: 2026-12-17 · Area: process · Source: review · Status: active
Keywords: self-review, ledger, blanket, start bundle, design review, plan review, orchestrator, Standard

## Symptom

QA finding Q3 of `docs/qa/2026-12-17-rev01-gaps-c5-c10.md`: the plan ledger of `bugfix/rev01-gaps-c5-c10` had no `self-review` row for SA, ARC, BE, or FE. `docs/reviews/` had no DESIGN or PLAN review record for the branch.

## Cause

The user gave a blanket instruction to finish all gaps. The orchestrator read it as the start bundle and launched code at once. The self-review rows and the doc review were skipped, because no user stop forced them.

## Rule

On a blanket start bundle, still write the self-review rows and a DESIGN and PLAN review record before code.

## Guard

A note in `.agents/skills/orchestrator/SKILL.md` → O1, O2.

## Evidence

`docs/qa/2026-12-17-rev01-gaps-c5-c10.md` → Findings Q3; the rows added later in PR #146 (`2988db2`).
