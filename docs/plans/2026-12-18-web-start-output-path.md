# Plan mini (Bug): web start script points at a missing file

Job type: `bugfix` · Tier: Bug · Branch: `bugfix/web-start-output-path` (from `dev`, PR into `dev`)
Reviewer: Codex CLI `gpt-6-luna`, effort medium (a skill reference changes). QA report: n/a — no endpoint, screen, or form change.

## Bug report

- Symptom: after `bun run build`, `bun run --cwd apps/web start` fails: `error: Module not found "dist/server/index.mjs"`.
- Root cause: `vite build` with the Nitro node-server preset writes the server to `apps/web/.output/server/index.mjs` (found in PR #181). The `start` script, the web README, and the `frontend-dev-flow` setup reference still name `dist/server/index.mjs` from the DRP foundation.
- Fix: point all three at `.output/server/index.mjs`. `ecosystem.config.cjs` already uses that path.

## Tasks

| # | Change | Verification |
|---|---|---|
| T1 | `apps/web/package.json` `start`, `apps/web/README.md`, `.agents/skills/frontend-dev-flow/references/setup.md` | RED: `bun run start` → Module not found. GREEN: `PORT=4091 bun run start` → "Listening on http://localhost:4091/", HTTP 200 |
| T2 | Lesson L209 | `bun .agents/skills/lessons-learned/scripts/lessons.ts check` |

## Ledger

| Date | Who | Step | Result |
|---|---|---|---|
| 2026-12-18 | orchestrator | T1 RED, fix, GREEN | Module not found → HTTP 200 |
