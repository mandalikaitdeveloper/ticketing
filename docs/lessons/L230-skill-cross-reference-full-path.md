# L230 — Cite another skill's file by its full path

Date: 2026-12-23 · Area: tooling · Source: verify · Status: active
Keywords: check:workflow, workflow-check, missing-reference, skill, references

## Symptom

The CI job `workflow` of PR #218 failed. `bun run check:workflow` printed `Missing reference: frontend-ui/references/responsive.md`, so `ci-ok` failed.

## Cause

`.agents/skills/frontend-ui/SKILL.md` cited `references/responsive.md` of `frontend-design` in backticks. `scripts/check-workflow.ts` resolves a backticked `references/...` path inside the citing skill. The docs job did not run `check:workflow` before the push.

## Rule

Cite another skill's file with its full .agents/skills path; run check:workflow before you push a skill edit.

## Guard

`branch-finish` §2 runs `bun run check:workflow` when the branch changes `.agents/skills/` (L230). CI job `workflow` stays the last check.

## Evidence

Fix commit on branch `docs/fiori-responsive-rules` (PR #218): the full path `.agents/skills/frontend-design/references/responsive.md`; `check:workflow` then printed `workflow-check: 0 error`.
