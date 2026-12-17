# L199 — Review spec binding rows

Date: 2026-12-17 · Area: review · Source: review · Status: active
Keywords: review, spec, binding, rows

## Symptom

`rbac/ui.md` line 60 says the table fixes only the permission keys. The reviewer read the row order as a rule.

## Cause

The spec gave the whole doc as binding. The reviewer had no way to tell a fixed row from a provisional one.

## Rule

A review spec states which doc rows are binding and which are provisional.

## Guard

Bullet in `.agents/skills/orchestrator/references/review-loop.md` → Procedure step 2.

## Evidence

RBAC design review, 2026-12-17.
