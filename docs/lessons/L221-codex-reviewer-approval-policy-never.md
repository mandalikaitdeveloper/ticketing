# L221 — Launch a read-only Codex reviewer with approval_policy=never

Date: 2026-12-21 · Area: tooling · Source: review · Status: active
Keywords: codex, reviewer, read-only, approval_policy, BLOCKED, rejected, 0.179

## Symptom

The first DESIGN+PLAN review of `bugfix/single-it-dashboard` ended `BLOCKED` with zero findings. Codex rejected its own read commands (`cat`, `sed -n`) and read no file.

## Cause

The launch used the reviewer row of `orchestrator/references/transports.md` §2: `codex exec -s read-only` without an approval policy. In codex-cli 0.179.0, a non-interactive `exec` then asks approval for each shell command, and no user can answer.

## Rule

Launch a read-only codex exec reviewer with -c approval_policy=never; else it rejects its own reads.

## Guard

None yet. Fold candidate: the Codex reviewer row of `orchestrator/references/transports.md` §2. Every later round of both jobs used the full form `codex exec -s read-only -c approval_policy=never` and passed.

## Evidence

`docs/reviews/2026-12-21-single-it-dashboard-design-plan-r1.md` (lines 5 and 67). Ledger rows of `docs/plans/2026-12-21-single-it-dashboard.md` and `docs/plans/2026-12-21-remove-integration-api.md` record the full command.
