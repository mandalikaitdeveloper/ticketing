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
   Set `ERP_ORIGIN` to the origin of `ERP_OIDC_ISSUER` in `apps/api/.env`. Without it the CSP blocks the logout.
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

The web server sets its own security headers on every page (ADR 0027): `Content-Security-Policy` with a nonce, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Strict-Transport-Security`, `Permissions-Policy`, and `Cross-Origin-Opener-Policy`. After a deploy, check them:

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

## Reverse proxy and the client address

Caddy sits in front of the API. Without a setting, the API sees the address of Caddy for every request. All users then share one rate-limit bucket, and one burst of logins locks everybody out (QA finding #1). Fix it once per server:

1. Find the subnet of the Docker network that Caddy uses: `sudo docker network inspect <network> --format '{{range .IPAM.Config}}{{.Subnet}}{{end}}'`.
   On the test server, the network is `proxy` and the subnet is `172.18.0.0/16`.
2. Add one line to `apps/api/.env` with that subnet only, for example `TRUSTED_PROXIES=172.18.0.0/16`.
   Use `loopback` instead when Caddy runs on the host itself.
3. Restart the API and the worker: `pm2 restart ticketing-api-<env> ticketing-worker-<env> --update-env`.
4. Leave the Caddyfile as it is. Caddy discards the `X-Forwarded-For` of the client and writes the client address itself. Do not set `trusted_proxies` in Caddy unless a CDN or another proxy sits in front of it.

What the line does: the API reads `X-Forwarded-For` only when the connection comes from an address in the list. `loopback` is 127.0.0.0/8 and ::1. `uniquelocal` is 10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16, and fc00::/7. Do not use `uniquelocal` on a server: it trusts every private host, also other hosts of the cloud network and other Docker networks. The subnet of the Caddy network keeps working when the container is recreated, because the address stays inside the subnet. `linklocal` (169.254.0.0/16, fe80::/10) is also a preset. A CIDR range such as `172.18.0.0/16` works too. The default is empty: the API then trusts no header. A wrong entry or a `/0` range stops the API and the worker at start, and the message names the entry.

Warning: any address in the list can set the client address. Make the API port reachable from Caddy only. Keep `HOSTNAME=127.0.0.1`, or close the port with a firewall. The test server allows ports 4000 and 4001 only from the Caddy subnet (`sudo ufw status`). A proxy in the list must overwrite the `X-Forwarded-For` of the client. Do not list a proxy that passes the client header on.

Check the result: send `curl -H 'X-Forwarded-For: 6.6.6.6' https://<host>/api/auth/sso/login`. Then `redis-cli -n <REDIS_DB> --scan --pattern 'ratelimit:req:sso-login:*'` shows your own address, not `6.6.6.6` and not the address of Caddy. (`GET /health` still prints the address of the peer until it uses the same function.)

The IP limit of login and callback has three variables in `apps/api/.env`, all optional: `SSO_RATE_LIMIT_MAX` (default 120), `SSO_RATE_LIMIT_WINDOW_SEC` (60), and `SSO_RATE_LIMIT_BLOCK_SEC` (60). Users behind one office NAT share one bucket, so raise `SSO_RATE_LIMIT_MAX` when many users of one office log in at the same time. The block applies in production only.

## Processes

`ecosystem.config.cjs` starts three processes. `TICKETING_ENV` is part of each name.

| Name | Folder | Command |
|---|---|---|
| `ticketing-api-<env>` | `apps/api` | `bun src/server.ts` |
| `ticketing-worker-<env>` | `apps/api` | `bun src/worker.ts` |
| `ticketing-web-<env>` | `apps/web` | `bun .output/server/index.mjs` |

The file holds no secret. Each app reads the `.env` file of its own folder.
