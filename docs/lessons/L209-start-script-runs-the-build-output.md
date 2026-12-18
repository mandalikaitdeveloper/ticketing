# L209 — A start script names the file that the build really writes

Date: 2026-12-18 · Area: frontend · Source: review · Status: active
Keywords: start script, vite build, nitro, .output, dist/server, deploy, pm2, package.json

## Symptom

`bun run --cwd apps/web start` failed with `Module not found "dist/server/index.mjs"` after a successful build. PR #181 found it while it wrote the PM2 file.

## Cause

The script came from the DRP foundation. The Nitro node-server preset writes `apps/web/.output/server/index.mjs`, and no check ran `start` after `build`.

## Rule

After a build or preset change, run the start script once and check that the server answers.

## Guard

`scripts/__tests__/deploy.test.ts` checks the PM2 web path. None for the `start` script.

## Evidence

`docs/plans/2026-12-18-web-start-output-path.md` (RED and GREEN output); PR #181 worker report.
