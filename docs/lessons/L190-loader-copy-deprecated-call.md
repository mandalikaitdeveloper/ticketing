# L190 — Loader copy deprecated call

Date: 2026-12-17 · Area: frontend · Source: review · Status: active
Keywords: loader, copy, deprecated, call

## Symptom

A new route loader carried `ensureQueryData`, which TanStack Query marks as deprecated (FD05).

## Cause

Most existing routes still use `ensureQueryData`. A copy of an old route copies the old call.

## Rule

Copy a route loader from a route that calls .query, and grep your added lines for ensureQueryData.

## Guard

Checklist line in `.agents/skills/frontend-route/SKILL.md`; `frontend-verify` step 6d flags the call. Related: L089.

## Evidence

FE takeover runs, 2026-12-17: review finding on a copied loader.
