# L221 — Launch a read-only Codex reviewer with approval_policy=never

Date: 2026-12-21 · Area: tooling · Source: review · Status: active
Keywords: codex, reviewer, read-only, approval_policy, BLOCKED, rejected, 0.179

## Symptom

The first DESIGN+PLAN review of `bugfix/single-it-dashboard` ended `BLOCKED` with zero findings. Codex rejected its own approval requests and read no file of the slice.

## Cause

The launch used the reviewer row of `orchestrator/references/transports.md` §2 without an approval policy. In codex-cli 0.179.0, `exec` defaults to `approval: on-request` and rejects each approval request at once, because no user can answer. A simple read still runs; a command the model escalates is refused.

## Rule

Launch a read-only codex exec reviewer with -c approval_policy=never; else it immediately rejects approval requests.

## Guard

The Codex reviewer row and the resume form of `orchestrator/references/transports.md` §2, and `.agents/prompt-review.md` rule 2, carry the flag. The probe row of 2026-12-22 in the same file records the check.

## Evidence

`docs/reviews/2026-12-21-single-it-dashboard-design-plan-r1.md` (lines 5 and 67). Ledger rows of `docs/plans/2026-12-21-single-it-dashboard.md` and `docs/plans/2026-12-21-remove-integration-api.md` record the full command. Probe 2026-12-22: `docs/plans/2026-12-22-codex-reviewer-approval-policy.md` → Design.
