# L161 — Type-check every task that edits a TypeScript file

Date: 2026-12-16 · Area: process · Source: verify · Status: active
Keywords: typecheck, verification, plan, docs-track, tsc

## Symptom

T13 (docs track) rewrote `apps/api/scripts/sync-postman.ts` and added its test. Its Verification ran the test and `postman:validate` only. The T15 type check failed with TS5097, TS2741, and TS2559.

## Cause

The plan treated T13 as a docs task, so its Verification had no type check although it changed TypeScript files.

## Rule

Put the type check in the Verification of every task that edits a .ts file, docs tracks included.

## Guard

none yet. Follow-up: a `feature-plan` checklist line for the type check of every task that edits a `.ts` file.

## Evidence

Ticketing rename plan ledger row T15 fix.
