# L184 — Verification names the test file

Date: 2026-12-17 · Area: process · Source: review · Status: active
Keywords: verification, plan, existing test, test file, missing test, origin guard

## Symptom

QA finding Q1 of `docs/qa/2026-12-17-rev01-followups.md`: the plan T5 Verification named "the origin-guard route test for production". No such test existed. The suite runs with `NODE_ENV=test`, where `origin.ts` returns at once, so the guard never ran in a test.

## Cause

The plan author described a test by its purpose and assumed it existed. Nobody opened a file, so the gap stayed hidden until the QA white box read the tests.

## Rule

When a Verification cites an existing test, name its file and open it before you write the line.

## Guard

Rule 10 of `.agents/skills/feature-plan/SKILL.md` → Rules.

## Evidence

`docs/qa/2026-12-17-rev01-followups.md` → Findings Q1; fix `9e90a69` (`origin.production.test.ts`), PR #146.
