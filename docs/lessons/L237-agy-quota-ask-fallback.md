# L237 — Ask on AGY quota stop

Date: 2026-12-24 · Area: review · Source: execution · Status: active
Keywords: agy, quota, 429, resource_exhausted, reviewer, fallback

## Symptom

The CODE branch round 2 reviewers stopped with `AGY_ERROR` `RESOURCE_EXHAUSTED (code 429): Individual quota reached`, exit 3, and no reply. The same session had run 13 AGY slices before it.

## Cause

The roster named one AGY reviewer and no fallback. Parallel slices spend the individual quota fast. A swap to Codex for all files would have let Codex review its own code.

## Rule

When AGY returns 429 quota, ask the user: wait for the reset, or name another-family reviewer.

## Guard

The 429 line in `.agents/skills/orchestrator/references/transports.md` → Reviewers.

## Evidence

`docs/reviews/2026-12-24-fe-fiori-foundation-code-branch-r2.md` (the split: Codex for the Claude-written files, AGY for the Codex-written files).
