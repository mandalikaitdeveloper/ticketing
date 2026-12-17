# L200 — Worker outcome first line

Date: 2026-12-17 · Area: process · Source: execution · Status: active
Keywords: worker, outcome, first, line

## Symptom

An orchestrator watcher waited for `Outcome:` in the last message. It missed a report whose last message lacked the line.

## Cause

The spec put the Outcome line last, and a worker added text after it or dropped it.

## Rule

A worker report starts with the exact line Outcome: <state> (<label>).

## Guard

Final report paragraph in `.agents/skills/orchestrator/references/worker-spec.md`.

## Evidence

RBAC and FE takeover runs, 2026-12-17.
