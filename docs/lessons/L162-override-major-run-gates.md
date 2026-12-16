# L162 — Run every gate before a dependency override crosses a major

Date: 2026-12-16 · Area: tooling · Source: verify · Status: active
Keywords: overrides, audit, minimatch, archunit, major, bun-audit

## Symptom

A root `overrides` entry moved `minimatch` from 10.2.6 to 11.0.13 to clear a `bun audit` advisory. `check:arch` then failed in `apps/api` and `apps/web` with `TypeError: minimatch_1.minimatch.makeRe is not a function`.

## Cause

`archunit` 2.5.4 asks `minimatch` `^10` and calls an API that 11.x does not export. A root override is global, so it ignores the range of each dependent. The plan checked only that the dependents were dev tools.

## Rule

Before an override crosses a major version, read each dependent's range and run its gate.

## Guard

`check:arch` in the api and web gates catches the break, as it did here. none yet for the plan step. Follow-up: a `chore` plan row that lists each dependent's range before an override crosses a major.

## Evidence

Plan `docs/plans/2026-12-16-fix-audit-advisories.md` → N2a and ledger row T1; commit `fb4b2d0` keeps `minimatch` at 10.2.6.
