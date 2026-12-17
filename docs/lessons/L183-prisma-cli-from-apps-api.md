# L183 — Run the Prisma CLI only from apps/api

Date: 2026-12-17 · Area: tooling · Source: execution · Status: active
Keywords: prisma, bunx, cwd, apps/api, version, migrate, generate

## Symptom

On `bugfix/rev01-gaps-c5-c10`, `bunx prisma` run from the repo root downloaded Prisma 8 instead of the pinned Prisma 7 of `apps/api`.

## Cause

Only `apps/api` has Prisma in its `node_modules`. From another folder, `bunx` resolves no local binary and fetches the latest Prisma from the registry. That version and `apps/api/prisma.config.ts` do not match.

## Rule

Run bunx prisma only with apps/api as the working directory; elsewhere it fetches another Prisma version.

## Guard

Comment on the `cd apps/api` line in `.agents/skills/backend-database/SKILL.md` → Local setup.

## Evidence

Final report of the `bugfix/rev01-gaps-c5-c10` worker, 2026-12-17 (PR #141).
