# L177 — Spawn env tests in apps/api

Date: 2026-12-17 · Area: tooling · Source: imported from DRP-MWSH L171 (2026-11-16) · Status: active
Keywords: env.test, Bun.spawn, cwd, child, envalid, env.ts, positiveInt

## Symptom

In DRP, the first RED run of `refresh-token-retention.env.test.ts` did not fail for the expected reason. The child `bun -e` process ran from the repo root, so it did not load `apps/api/.env.test`. The env validation then failed on other missing settings.

## Cause

Bun loads `.env` files from the working directory of the process. A child started from the repo root sees no `apps/api/.env` or `.env.test`, so `src/config/env.ts` validates a different environment than the test runner.

## Rule

In an env validation test, spawn the child bun with cwd apps/api so Bun loads apps/api/.env.test.

## Guard

`.agents/skills/backend-testing/SKILL.md` → "Environment and isolation", list "Rules:"; the pattern is in `apps/api/src/test/auth/refresh-token-retention.env.test.ts` and `apps/api/src/test/auth/token-ttl.env.test.ts` (`cwd: API_DIR`).

## Evidence

DRP-MWSH lesson L171: commit `40dfb8733` (`feat(auth): T6 add refresh token cleanup service`). The skill line came to Ticketing with the DRP foundation (2026-12-16). It cited the DRP id; this file gives it a Ticketing id.
