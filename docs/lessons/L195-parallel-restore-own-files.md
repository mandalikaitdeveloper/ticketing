# L195 — Parallel restore own files

Date: 2026-12-17 · Area: process · Source: execution · Status: active
Keywords: parallel, restore, own, files

## Symptom

Parallel subagents restored files with `cp` from a backup. One agent overwrote the edits of another.

## Cause

A `cp` restore replaces the whole file, including lines that another agent wrote after the backup.

## Rule

Restore only your own files: a session uses git checkout -- <own path>, a worker git apply -R; never cp.

## Guard

Paragraph in flow §6.3 (`docs/ai-development-flow.md`). Related: L110 (git checkout is blocked for workers; use it only in the main session).

## Evidence

RBAC and FE takeover runs, 2026-12-17.
