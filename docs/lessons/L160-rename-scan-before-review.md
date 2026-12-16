# L160 — Run the whole-tree name scan before the first code review

Date: 2026-12-16 · Area: process · Source: verify · Status: active
Keywords: rename, scan, grep, token, ac1, code-review

## Symptom

In the Ticketing rename (2026-12-16), the AC1 whole-tree scan of T15 still listed 37 lines after both CODE reviews were approved. Examples: test names with a permission key, comments with the old product word, and fixture hosts.

## Cause

Each task renamed only its own token list. The whole-tree scan was planned last, after the reviews, so the reviewers approved code that still held old names.

## Rule

In a rename, run the final whole-tree name scan before the first CODE review, not only per-task token greps.

## Guard

none yet. Follow-up: put the whole-tree scan in the contract-lock Verification of a rename plan (`feature-plan`).

## Evidence

Ticketing rename plan ledger row T15 fix; the scan output in the T15 commit message.
