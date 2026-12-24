# Deploy

This file tells you how to set up a server and how to deploy and roll back Ticketing.
The branch model is in `docs/ai-development-flow.md` §2.0.1. This file does not repeat it.

Write an observed server setup as observed, with host and date. Ask the user before docs make it standard (L227).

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

Over SSH, never `pkill -f` text from your own command; kill the `pgrep` PIDs of the full binary path (L228).

1. Install `git`, `bun` (the version in `package.json` → `packageManager`), Node.js, and PM2.
   - `npm install -g pm2`
2. Make sure PostgreSQL 14 or later and Redis 7 or later are reachable.
3. Clone one branch only.
   - Test server: `git clone --branch staging --single-branch <repository-url> ticketing`
   - Production server: `git clone --branch main --single-branch <repository-url> ticketing`
4. Create `apps/api/.env` from `apps/api/.env.example`. Fill every variable. Set a different `REDIS_DB` and database per environment.
5. Create `apps/web/.env` from `apps/web/.env.example`. Set `PORT` for the web server and `HOST=127.0.0.1`. Set the `VITE_` variables.
   Set `ERP_ORIGIN` to the origin of `ERP_OIDC_ISSUER` in `apps/api/.env`. Without it the CSP blocks the logout.
   `vite build` reads the `VITE_` variables, so change them before you deploy.
6. Keep the `.env` files out of git. The files are in `.gitignore`.
7. Run `./deploy.sh` from any folder. Use `./deploy.sh --dry-run` first to read the steps.
8. Run `pm2 startup` once. Run the command that it prints. PM2 then restarts the apps after a reboot.
9. Set up nginx as the reverse proxy (section [Reverse proxy (nginx)](#reverse-proxy-nginx)).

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

nginx must pass these headers through. Do not add `add_header` lines for them, and do not cache HTML pages: each page has its own nonce. Open the app after a deploy with the browser console open. A message that starts with `Refused to ...` is a CSP violation. Static files under `/assets` carry no security headers. A `location /assets/` block with `add_header X-Content-Type-Options nosniff;` and the `proxy_pass` of the web server can add one for them.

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

## Reverse proxy (nginx)

nginx runs on the host. It is the only process on ports 80 and 443, and it forwards to the API and the web server on `127.0.0.1`. Ticketing uses no other proxy.

Warning: without the client address setting, the API sees `127.0.0.1` for every request. All users then share one rate-limit bucket, and one burst of logins locks everybody out (QA finding #1).

Set it up once per server:

Warning: when another proxy holds port 80 or 443, nginx cannot start. Stop and remove that proxy before step 4. HTTPS is down until step 5 ends (about 15 seconds on the production server, 2026-12-24).

1. Install nginx and certbot: `sudo apt install nginx certbot python3-certbot-nginx`.
2. Write the site file `/etc/nginx/sites-available/ticketing-<env>` from the example below. Replace `<host>` and the ports.
3. Enable the site: `sudo ln -s /etc/nginx/sites-available/ticketing-<env> /etc/nginx/sites-enabled/`.
4. Test and load the config: `sudo nginx -t && sudo systemctl reload nginx`.
5. Get the certificate: `sudo certbot --nginx --redirect -d <host>`. Certbot adds `listen 443 ssl`, the certificate lines, and the redirect from port 80. It also renews the certificate.
   Then change both `listen ... 443 ssl` lines to `443 ssl http2`, and run step 4 again.
   Check that `systemctl is-active certbot.timer` prints `active`, and that `sudo certbot renew --dry-run` succeeds.
   After an install under `policy-rc.d`, enable each new service and timer, such as `certbot.timer`, and check it (L229).
6. In `apps/api/.env`, set `HOSTNAME=127.0.0.1` and `TRUSTED_PROXIES=loopback`.
7. In `apps/web/.env`, set `HOST=127.0.0.1`.
8. Restart the apps: `pm2 restart ticketing-api-<env> ticketing-worker-<env> ticketing-web-<env> --update-env`.
9. Open only SSH, 80, and 443 in the firewall: `sudo ufw allow 'Nginx Full'`. Do not open the app ports (4000, 4001).

```nginx
# certbot (step 5) adds the HTTPS listen lines, the certificate, and the redirect from port 80.
server {
    listen 80;
    listen [::]:80;
    server_name <host>;

    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $remote_addr;   # overwrite the client value, never append
    proxy_set_header X-Forwarded-Proto $scheme;

    # API: /api/* and /health. A ticket post with 3 files of 5 MiB is up to 16 MiB.
    location /api/ {
        client_max_body_size 17m;
        proxy_pass http://127.0.0.1:4000;
    }
    location = /health {
        proxy_pass http://127.0.0.1:4000;
    }

    # Web server: every other path.
    location / {
        proxy_pass http://127.0.0.1:4001;
    }
}
```

Rules for the config:

- `X-Forwarded-For` must be `$remote_addr`. Do not use `$proxy_add_x_forwarded_for`: it passes a value that the client wrote, and the API then trusts a forged address (ADR 0026).
- `client_max_body_size` must stay above 16 MiB on `/api/`. The default of nginx is 1 MiB, and a larger attachment upload then fails with an HTML 413 from nginx. The extra 1 MiB lets the API send its own JSON 413. Before you call the limit enough or change it, grep `bodyLimit` and `MAX_UPLOAD_BYTES` in `apps/api/src` and read every hit (L226).
- Keep `proxy_set_header` lines at the `server` level. A `location` with its own `proxy_set_header` line drops all lines of the `server` level.
- When attachments go to MinIO on the same host with a path-style bucket on this host name, add `location /<bucket>/ { proxy_pass http://127.0.0.1:9000; }`. Keep `Host $host`: the presigned link is signed for this host name.

What `TRUSTED_PROXIES` does: the API reads `X-Forwarded-For` only when the connection comes from an address in the list. `loopback` is 127.0.0.0/8 and ::1, which is nginx on the same host. `uniquelocal` is 10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16, and fc00::/7. Do not use `uniquelocal` on a server: it trusts every private host, also other hosts of the cloud network and Docker networks. `linklocal` (169.254.0.0/16, fe80::/10) is also a preset. A CIDR range such as `10.0.0.5/32` works too, for a proxy on another host. The default is empty: the API then trusts no header. A wrong entry or a `/0` range stops the API and the worker at start, and the message names the entry.

Warning: any address in the list can set the client address. Keep `HOSTNAME=127.0.0.1` so that only processes on the host reach the API port. A proxy in the list must overwrite the `X-Forwarded-For` of the client. Do not list a proxy that passes the client header on.

Check the result:

1. `curl -sI http://<host>/` answers `301` with `Server: nginx` and a `Location` on `https://`.
2. `curl -H 'X-Forwarded-For: 6.6.6.6' https://<host>/api/auth/sso/login` sends a forged address.
3. `redis-cli -n <REDIS_DB> --scan --pattern 'ratelimit:req:sso-login:*'` shows your own address, not `6.6.6.6` and not `127.0.0.1`.

The IP limit of login and callback has three variables in `apps/api/.env`, all optional: `SSO_RATE_LIMIT_MAX` (default 120), `SSO_RATE_LIMIT_WINDOW_SEC` (60), and `SSO_RATE_LIMIT_BLOCK_SEC` (60). Users behind one office NAT share one bucket, so raise `SSO_RATE_LIMIT_MAX` when many users of one office log in at the same time. The block applies in production only.

## Processes

`ecosystem.config.cjs` starts three processes. `TICKETING_ENV` is part of each name.

| Name | Folder | Command |
|---|---|---|
| `ticketing-api-<env>` | `apps/api` | `bun src/server.ts` |
| `ticketing-worker-<env>` | `apps/api` | `bun src/worker.ts` |
| `ticketing-web-<env>` | `apps/web` | `bun .output/server/index.mjs` |

The file holds no secret. Each app reads the `.env` file of its own folder.
