# L231 — AGY model ids carry the effort

Date: 2026-12-23 · Area: tooling · Source: execution · Status: active
Keywords: agy, effort, model, gemini, invalid-model-selection

## Symptom

`agy --model gemini-4-neon-high --effort low --print ...` printed `error: invalid model selection (--model "gemini-4-neon-high" --effort "low"): --model gemini-4-neon-high conflicts with --effort=low`.

## Cause

AGY 1.6.3 lists models with the effort in the id (`agy models`: `gemini-4-neon-low`, `-medium`, `-high`, `-xhigh`). The transport rows still said to add `--effort <level>`.

## Rule

With AGY 1.6.3, pick the effort through the model id suffix and omit the --effort flag.

## Guard

`orchestrator/references/transports.md` §2 and `.agents/prompt-review.md` → Ask the reviewer first say: pick the suffixed model id and omit `--effort` (L231).

## Evidence

AGY write probe and DESIGN reviews of `docs/plans/2026-12-24-fiori-responsive-rules.md` (2026-12-24), run with `--model gemini-4-neon-high` and no `--effort`.
