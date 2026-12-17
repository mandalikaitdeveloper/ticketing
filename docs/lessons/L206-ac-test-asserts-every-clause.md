# L206 — A test titled with an AC id asserts every clause of the row

Date: 2026-12-18 · Area: backend · Source: review · Status: active
Keywords: AC id, test title, clause, false pass, QA, coverage, review, counter

## Symptom

In `bugfix/be-qa-gaps-2` (PR #171), CODE review r1 found nine tests that proved less than the AC row in their title. Examples: a counter test checked the number but not which tickets it counted.

## Cause

The title named the AC, so the QA report counted the row as proven. The assertions covered only the first clause of the row.

## Rule

A test titled with an AC id asserts every clause of the row, or its title names only the proven part.

## Guard

None yet. A QA final review checks each BB row against its test (`docs/qa/template.md`). For a counter, leave one fixture ticket out at a time and read the counter again.

## Evidence

`docs/reviews/2026-12-18-be-qa-gaps-2-code-r1.md` (findings S1-1, S1-2, S1-3, S2-01, S4-1, S4-2).
