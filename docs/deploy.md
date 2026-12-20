# Deploy

This file tells you how to set up a server and how to deploy and roll back Ticketing.
The branch model is in `docs/ai-development-flow.md` §2.0.1. This file does not repeat it.

## How the code reaches a server

1. A work branch merges into `dev`.
2. `SOP Gate` passes on `dev`. The `staging` job of `.github/workflows/promote.yml` adds a commit on `staging`.
3. The test server pulls `staging` and runs `deploy.sh`.
4. After the test, the user starts the `production` job of the same workflow with a `staging` commit.
5. The job adds a commit on `main` with the same tree. The production server pulls `main` and runs `deploy.sh`.

`staging` and `main` hold only the files that build and run the app (`scripts/release-manifest.ts`).
Nobody edits them. Nobody opens a pull request into them.

## Server setup (once per server)

Warning: use one folder and one branch per server. The test server tracks `staging`. The production server tracks `main`.

1. Install `git`, `bun` (the version in `package.json` → `packageManager`), Node.js, and PM2.
   - `npm install -g pm2`
2. Make sure PostgreSQL 14 or later and Redis 7 or later are reachable.
3. Clone one branch only.
   - Test server: `git clone --branch staging --single-branch <repository-url> ticketing`
   - Production server: `git clone --branch main --single-branch <repository-url> ticketing`
4. Create `apps/api/.env` from `apps/api/.env.example`. Fill every variable. Set a different `REDIS_DB` and database per environment.
5. Create `apps/web/.env` from `apps/web/.env.example`. Set `PORT` for the web server. Set the `VITE_` variables.
   `vite build` reads the `VITE_` variables, so change them before you deploy.
6. Keep the `.env` files out of git. The files are in `.gitignore`.
7. Run `./deploy.sh` from any folder. Use `./deploy.sh --dry-run` first to read the steps.
8. Run `pm2 startup` once. Run the command that it prints. PM2 then restarts the apps after a reboot.

Two environments can share one host. Clone twice, into two folders. Give each clone its own ports in the `.env` files.
`TICKETING_ENV` goes into the PM2 names (`ticketing-api-staging`, `ticketing-api-production`), so the names do not clash.

## Deploy

Run `./deploy.sh` on the server. The script does these steps:

1. `git fetch` and a hard reset to `origin/<branch>`. The branch is the current branch, or the value of `--branch`.
2. `bun install --frozen-lockfile`.
3. `bunx prisma migrate deploy` and `bunx prisma generate` in `apps/api`.
4. `bun run build`.
5. `pm2 startOrReload ecosystem.config.cjs --update-env`, then `pm2 save`.

Options:

| Option | Effect |
|---|---|
| `--dry-run` | Print each step. Run nothing. |
| `--branch <name>` | Deploy `origin/<name>` instead of the current branch. |
| `--force` | Allow a branch other than `staging` or `main`. |

The script never prints a `.env` value. `TICKETING_ENV` is `staging` for `staging` and `production` for `main`.
Check the result with `pm2 status` and with a request to the web port.

### Health check and security headers

`GET /health` on the API is public. A healthy server answers 200 with the body `{"status":"healthy"}` and nothing else. A failed database or Redis check gives 503 with the standard error body. Read the status code. The body has no IP, uptime, or dependency flag. The cause is in the API log.

The web server sets its own security headers on every page (ADR 0026): `Content-Security-Policy` with a nonce, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Strict-Transport-Security`, `Permissions-Policy`, and `Cross-Origin-Opener-Policy`. After a deploy, check them:

```bash
curl -sI https://<web host>/auth/signed-out | grep -iE 'content-security-policy|x-frame-options|x-content-type-options|strict-transport-security'
```

The reverse proxy (Caddy) must pass these headers through. Do not strip or replace them, and do not cache HTML pages: each page has its own nonce. Open the app after a deploy with the browser console open. A message that starts with `Refused to ...` is a CSP violation. Static files under `/assets` carry no security headers. A `header` rule in Caddy can add `X-Content-Type-Options: nosniff` for them.

## Release to production

1. Deploy `staging` on the test server. Test the app.
2. Open GitHub → Actions → **Promote** → **Run workflow**. Choose the branch `dev`.
3. Leave `staging_sha` empty to copy the head of `staging`. Or enter the `staging` commit that you tested.
4. Wait for the `production` job. It adds one commit on `main`.
5. Run `./deploy.sh` on the production server.

## Roll back

Warning: a rollback does not undo a database migration. Write each migration so that the previous release still works with it.

1. Find the `staging` commit of the last good release. `git log origin/main` shows each `Source: staging@<sha>` line.
2. Run the **Promote** workflow with that commit in `staging_sha`. The job adds a new commit on `main` with the old tree.
3. Run `./deploy.sh` on the production server.

To fix the test server, fix `dev`. The `staging` job then adds a new commit. Do not rewrite `staging` or `main`.

## Processes

`ecosystem.config.cjs` starts three processes. `TICKETING_ENV` is part of each name.

| Name | Folder | Command |
|---|---|---|
| `ticketing-api-<env>` | `apps/api` | `bun src/server.ts` |
| `ticketing-worker-<env>` | `apps/api` | `bun src/worker.ts` |
| `ticketing-web-<env>` | `apps/web` | `bun .output/server/index.mjs` |

The file holds no secret. Each app reads the `.env` file of its own folder.
