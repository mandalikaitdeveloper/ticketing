# L187 — A Bash cd changes the next call

Date: 2026-12-17 · Area: shell · Source: execution · Status: active
Keywords: cd, cwd, bash, --cwd, absolute

## Symptom

In a Claude Code session, a Bash `cd apps/api` changed the working directory of the next call. Later commands then ran in the wrong folder.

## Cause

The Bash tool keeps the directory after a successful `cd` that ends inside the working directories. A later call that assumes the repo root resolves relative paths in the wrong place.

## Rule

In Claude Code, never run a bare cd in Bash; use bun run --cwd or an absolute path.

## Guard

Flow §8 (`docs/ai-development-flow.md`), line after the Failures table: use `bun run --cwd <dir>` or an absolute path.

## Evidence

FE and RBAC takeover runs, 2026-12-17. L183 covers Prisma only; this rule covers every command.
