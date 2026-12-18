# CODE review r1 — web start output path

Reviewed commit: `d90f14e` (branch `bugfix/web-start-output-path`, base `origin/dev`) · Reviewer: Codex CLI `gpt-6-luna`, effort medium, read-only · 2026-12-18

Verdict: REVISE.

## Disposition

- **F1 (medium), README still says to deploy `dist/`:** accepted. Fixed in `4ed0aa6`: the note names `.output/` and points at `deploy.sh` and `docs/deploy.md`.

## Raw reply

Verdict: **REVISE**

- **F1 — Medium — [apps/web/README.md:62](apps/web/README.md:62)**  
  The README updates the start command, but still says to deploy the `dist/` directory. That conflicts with the Nitro `.output/server/index.mjs` path and leaves the deployment instructions pointing to the old output directory. Update the deployment text to match the actual build output.

No other in-scope reference to `dist/server/index.mjs` remains. The Vite config includes the Nitro plugin and the repository’s PM2 configuration names `.output/server/index.mjs`. The skill reference and L209 lesson and index row match the reported incident. **[Likely]** The configured output path is right; this review did not run a build or start the server.

**Coverage:** Reviewed the diff against `origin/dev...HEAD`, `apps/web/vite.config.ts`, the in-scope path references, the skill setup reference, and L209 plus its index row.

**Limitations:** Could not independently reproduce the build or server startup.