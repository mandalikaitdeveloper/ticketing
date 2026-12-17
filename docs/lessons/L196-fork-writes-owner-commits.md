# L196 — Fork writes owner commits

Date: 2026-12-17 · Area: process · Source: execution · Status: active
Keywords: fork, writes, owner, commits

## Symptom

A parallel docs fork committed while the main session worked. The two raced on the index.

## Cause

Two writers used one working tree and one index. `git add -A` took files of the other writer.

## Rule

A forked docs agent writes files only; the owner commits with explicit paths, never git add -A.

## Guard

Paragraph in flow §6.5 (`docs/ai-development-flow.md`).

## Evidence

RBAC and FE takeover runs, 2026-12-17.
