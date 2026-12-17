# CI Workflow

`.github/workflows/sop-gate.yml` (workflow name `SOP Gate`) is the only CI workflow. It runs on
every push to `main` and on every ready pull request into `main`. It also runs on every ready
pull request into a slice integration branch `feature/s<N>-integration` (§Integration branches). A path filter decides which
heavy jobs a pull request needs. One aggregate job, `ci-ok`, is the check to read before a
merge. This file describes the workflow as it is; change the workflow first, then this file.

Each side has its own gate job: `backend-gate` (`apps/api`), `frontend-gate` (`apps/web`), and
`shared-gate` (`packages/shared` and the BE↔FE parity). A red check names the side that failed.

CI runs the same gates as `backend-verify` and `frontend-verify`. Local development uses host
services. The GitHub runner uses service containers, because it has no host services.

## Rules

- The Bun version comes from root `package.json` → `packageManager`
  (`oven-sh/setup-bun` with `bun-version-file`). Every job installs with
  `bun install --frozen-lockfile`.
- Tests use a real Postgres and a real Redis. Never skip them in CI.
- A draft PR runs no job. Mark the PR ready for review to start the run (`ready_for_review`).
- A push to `main` runs every job, so every `main` commit is fully checked.
- On a pull request, `changes` runs `scripts/ci-changes.ts` on `git diff <base>...<head>` and
  starts only the heavy jobs that the change needs (§Path filter). `workflow`,
  `positions`, `SECURITY QUALITY`, and `ci-ok` run on every ready PR.
- Concurrency: one run per PR (or ref). A new push cancels the running PR run; a push to `main`
  is never cancelled.
- `ci-ok` must be green on the PR head before a merge. It fails when a needed job failed, was
  cancelled, or was skipped although the filter said it was needed. GitHub Free does not enforce it
  on this private repository; `POLICY.md` → Manual merge rule does.
- The repo uses no Git hooks (`docs/ai-development-flow.md` §8.2). CI and `branch-finish` run
  the checks that hooks used to run.

## Integration branches

Each delivery slice has an integration branch `feature/s<N>-integration`. The ARC, BE, FE, and QA
pull requests of the slice merge into it; only the final pull request goes to `main` (user
decision 2026-12-16).

- A ready pull request into an integration branch runs the same jobs as one into `main`. A push to
  an integration branch runs nothing: it comes only from a merged pull request that CI checked.
- `ci-ok` on an integration pull request shows the real state. A contract lock leaves its known
  red items until the first BE and FE tasks fix them (`docs/ai-development-flow.md` §6.2 step 4).
- A later slice's integration branch starts from the earlier one. It keeps the earlier red items
  until the earlier slice's fixes are merged forward into it.
- GitHub reads the workflow of a pull request from its merge commit, so an integration branch
  needs this trigger in its own `sop-gate.yml`. After the trigger reaches `main`, merge `main`
  into each existing integration branch once. A new integration branch starts from one that has it.
- `POLICY.md` → Manual merge rule governs `main`. The final pull request of a slice needs a green
  `ci-ok`.

## Path filter

`scripts/ci-changes.ts` owns the rules; `scripts/__tests__/ci-changes.test.ts` tests them. Every
rule is a denylist: a path runs a job unless the table names it as docs or as the other app
only. A new path anywhere else runs the jobs, so no change skips CI by mistake.

| Changed path | `backend-gate` | `frontend-gate`, `shared-gate` | `backend-integration` | `frontend-ui` | `backend-migration` |
|---|---|---|---|---|---|
| `.github/workflows/**`, root `package.json`, `bun.lock`, `tsconfig.base.json`, `turbo.json`, `packages/shared/**`, `scripts/ci-changes.ts` (fail-safe) | run | run | run | run | run |
| `docs/**/*.md`, `.agents/**`, `.claude/**`, `.gemini/**`, root `*.md` | skip | skip | skip | skip | skip |
| `apps/web/**` | skip | run | skip | run | skip |
| `apps/api/**` | run | run | run | skip | run |
| Any other path (for example `scripts/**` or a new root config) | run | run | run | run | skip |

The outputs of `scripts/ci-changes.ts` map to the jobs: `api` → `backend-gate` and
`backend-integration`; `gate` → `frontend-gate` and `shared-gate`; `web` → `frontend-ui`;
`migration` → `backend-migration`. `frontend-gate` uses `gate`, not `web`: the web typecheck
reads the API route types (`@ticketing/api/client`), so an `apps/api` change can break it.
`shared-gate` uses `gate` because the parity check reads both apps.

Only Markdown under `docs/` is exempt: code and tests read other `docs/` files (for example
`docs/design.rules.json`), so they fall to "Any other path". Markdown under `apps/` or
`packages/` follows its app row. `scripts/ci-changes.ts` lists files with `--no-renames -z`. A
rename counts both the old and the new path. A path with special characters stays unquoted.

Every `apps/api/**` change runs `backend-migration`: the migration tests also read and import
service source, for example a query-plan test of a service.

The workflow listens to `edited`, so a retarget from a feature branch to `main` or to an integration branch starts a run.
An `edited` run is a full run: no job reads the event action, and `ci-ok` checks the real
results. A title or body edit therefore runs the gate again. That costs minutes but skips no
check. Never add an `if:` that skips jobs or `ci-ok` on `edited`: a skipped `ci-ok` can read as
passed while it cancels the real run (`cancel-in-progress`). Every action is
pinned to a full commit SHA, with its tag in a comment.

Docs, skills, and agent config still get the `workflow` job: `check:workflow` and the skill
script tests (`test:scripts` covers `.agents/skills`). `SECURITY QUALITY` runs for every PR.

To add a job:

1. Give the job `needs: changes` and an `if:` on a new output of `scripts/ci-changes.ts`.
2. Add the output and its test cases.
3. Add the job to `ci-ok` → `needs` and to its `passed_or_not_needed` lines.
4. Update the table above.

## Jobs

| Job (check name) | Services | Steps | Local equivalent |
|---|---|---|---|
| `changes` | none | `bun scripts/ci-changes.ts` with `CI_BASE_SHA` (PR base) and `CI_HEAD_SHA`; writes `gate`, `api`, `web`, `migration` | `GITHUB_EVENT_NAME=pull_request CI_BASE_SHA=$(git merge-base origin/main HEAD) bun scripts/ci-changes.ts` |
| `workflow` | none | `bun run check:workflow` → `bun run test:scripts` → `bun run typecheck:scripts` | the same three commands |
| `positions` (PR only) | none | Checks out the PR **base** (full history), fetches `refs/pull/<n>/head` as data, runs the base `scripts/check-positions.ts --base --head --head-ref --pr-author` with a read-only `GITHUB_TOKEN`. The checker reads the pusher of the head SHA from the GitHub activity API, never `github.actor`. Installs nothing from the PR. Skips once with a note when the base has no checker (`docs/team.md` → Position guard) | `bun run check:positions -- --base "$(git merge-base origin/main HEAD)" --head HEAD` (advisory, by commit email) |
| `backend-gate` (if `api`) | none (`DATABASE_URL` is a placeholder for Prisma generate) | `bunx prisma generate` (apps/api) → `bunx turbo run gate --filter=@ticketing/api` (`NODE_OPTIONS=--max-old-space-size=4096`): conventions + arch + typecheck | `NODE_OPTIONS=--max-old-space-size=8192 bun run --cwd apps/api gate` |
| `frontend-gate` (if `gate`) | none (`DATABASE_URL` is a placeholder for Prisma generate) | Node 24 → `bunx prisma generate` (apps/api) → `bunx turbo run gate --filter=@ticketing/web` (`NODE_OPTIONS=--max-old-space-size=4096`): conventions + arch + typecheck + `test:logic` → `verify-greps.ts --base <PR base or push before>` (frontend canonical greps 6a–6i on added lines only) | `NODE_OPTIONS=--max-old-space-size=8192 bun run --cwd apps/web gate`; `bun .agents/skills/frontend-verify/scripts/verify-greps.ts --base origin/main` |
| `shared-gate` (if `gate`) | none | `bunx turbo run gate --filter=@ticketing/shared`: conventions + typecheck + tests → `bun scripts/check-parity.ts --strict` | `bun run --cwd packages/shared gate`; `bun scripts/check-parity.ts --strict` |
| `SECURITY QUALITY` (`security-quality`) | none | `bun run check:security` with `GITHUB_BASE_SHA` and `GITHUB_SHA`: changed-file scans of `apps/api/src/` and `apps/web/src/`, plus the security evidence file check (`docs/ai-development-flow.md` §7) | `bun run check:security` |
| `backend-integration` (if `api`) | `postgres:16` (`ticketing_test`, user `ticketing`, trust auth), `redis:7` | `bun run test:setup` (migrate `ticketing_test`; without `apps/api/.env.test` it uses the CI URL, with the file it uses `scripts/prisma-test-target.sh` and the file's local URL) → `bun run test` in `apps/api` with `NODE_ENV=test` and a CI-only `PASETO_LOCAL_KEY` | `bun run --cwd apps/api test:setup && bun run --cwd apps/api test` |
| `frontend-ui` (if `web`) | none | `bun run test:ui` in `apps/web` | `bun run --cwd apps/web test:ui` |
| `backend-migration` (if `migration`) | `postgres:16` on port 55439 (`ticketing_test`, user `ticketing`) | `bunx prisma generate` → `bunx prisma migrate deploy` → `bun run test:migration` in `apps/api` | `bun run --cwd apps/api test:migration` on a disposable `_test` database |

What CI does not run:

- `bun run --cwd apps/web build` (the Vite build) and `bun run --cwd apps/api build`.
- `bun audit`. Run it locally when dependencies change (`chore` job, flow §2.0).
- Any browser or E2E test.

## After a workflow change

- Keep the check name `ci-ok` stable. `POLICY.md` → Manual merge rule names it.
- Give each side its own gate job, so a red check names the side that failed (L173).
- Pull service images from `public.ecr.aws/docker/library/`, not Docker Hub, which refuses runner
  pulls (L165).
- Add every new job to `ci-ok` (§Path filter → To add a job). A job outside `ci-ok` is not
  checked before a merge.
- Record a new or renamed job in this file and in `POLICY.md` in the same change.
- Check the action versions when you change the file. Current: `actions/checkout@v5`,
  `oven-sh/setup-bun@v2`, `actions/cache@v5`. A new `oven-sh/setup-bun` step also raises the count in `scripts/__tests__/check-bun-version.test.ts`.
- `branch-finish` reads the result with `gh pr checks <number>`.
- If the repository moves to GitHub Pro or becomes public, make `ci-ok` the required check on
  `main` (`POLICY.md`).
