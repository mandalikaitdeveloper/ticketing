# L182 — A Standard or Full PR in team mode merges only after QA PASS

Date: 2026-12-17 · Area: process · Source: review · Status: active
Keywords: merge, QA, sign-off, team mode, Standard, POLICY, override

## Symptom

PR #130 (`bugfix/frm-audit-gaps`, Standard tier) was merged with no QA report and no T13 ledger row. The QA report that came later (`docs/qa/2026-12-17-frm-audit-gaps.md`, finding Q6) found a medium defect (Q1) that the merged code still had.

## Cause

The merge checked `ci-ok` and the CODE review, but not item 4 of `POLICY.md` → Manual merge rule (QA PASS with sign-off in team mode on Standard and Full). The CODE reviewer ran no test and did not read the whole log path.

## Rule

In team mode, merge a Standard or Full PR only after QA PASS, or record the user override.

## Guard

`POLICY.md` → Manual merge rule item 4 states the requirement. A user override is a PR comment that names the missing QA sign-off (example: PR #133 comment). No script check yet.

## Evidence

PR #130 merged 2026-12-17T04:48Z; `docs/qa/2026-12-17-frm-audit-gaps.md` → Q6; PR #133 merge note.
