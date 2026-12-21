# L222 — Start the security evidence label line with exactly Re-review:

Date: 2026-12-21 · Area: security · Source: verify · Status: active
Keywords: check:security, evidence, Re-review, label, security-quality, EVIDENCE

## Symptom

The O7 baseline of `feature/remove-integration-api` failed `check:security` with `EVIDENCE Evidence is missing Re-review:` and `security-quality: FAIL (0 finding(s), 1 evidence error(s))`. The be evidence file did have a re-review line.

## Cause

The line began `Re-review (after …):`. `scripts/check-security-quality.ts:255` matches `^Re-review\s*:` only, so a qualifier before the colon hides the label.

## Rule

Start each security evidence label line with the bare label, such as Re-review:, with no qualifier before the colon.

## Guard

The script check itself fails the scan. None yet for the author: fold candidate is the evidence block of `backend-security-review` and `frontend-security-review`. Put a qualifier after the colon instead: `Re-review: after the continuation, …`.

## Evidence

Ledger row `O7 baseline` of `docs/plans/2026-12-21-remove-integration-api.md`. Fix commits b6acca67 and 52a25055; the rerun printed `security-quality: PASS (132 changed files, 2 security scope(s))`.
