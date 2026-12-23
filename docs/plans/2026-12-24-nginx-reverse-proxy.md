# Plan: nginx reverse proxy

Date: 2026-12-24 · Branch: `docs/nginx-reverse-proxy` (flow §2.0) · Tier: Fast · Job: docs
Modules: `-`

## Brief

- Goal: the deploy docs tell the operator to run Caddy in Docker. The user runs nginx on every VPS and does not want a Caddy setup.
- Expected result: `docs/deploy.md` and `apps/api/.env.example` describe nginx on the host as the only reverse proxy, with a working example config. No live setup step names Caddy.
- Non-goals: none beyond the history records below. The production migration ran on 2026-12-24 with the user's go-ahead (Record). The records of 2026-12-21 (plans, reviews, QA) and the body of ADR 0026 and ADR 0027 stay as history. No code change.

## Design

Server check of 2026-12-24 (SSH, read-only): staging (`staging-ticket.mandalika.web.id`, 43.173.51.240) runs Caddy 2.10 in Docker
(`/opt/proxy`, network `proxy`). The `pengiriman-gudang` repo installed it (T130, commit `d7018f1`) as a proxy shared with DRP
and HRIS staging. Production `ticket.mandalika.web.id` (149.41.203.131) also answers `Server: Caddy`. ERP servers run nginx.

- `docs/deploy.md`: replace the section "Reverse proxy and the client address" with an nginx setup: host install, certbot, the site
  config, `HOSTNAME=127.0.0.1`, web `HOST=127.0.0.1`, `TRUSTED_PROXIES=loopback`, firewall, and the forged-header check.
  The config overwrites `X-Forwarded-For` with `$remote_addr` (ADR 0026 → Consequences: every proxy must overwrite the header).
  `client_max_body_size 17m` on `/api`: a ticket post holds up to 16 MiB (`body-limit.shared.ts` `MAX_UPLOAD_BYTES`); the
  margin lets the API answer its own JSON 413. An optional storage location covers MinIO on the same host (path-style bucket).
  The security-header note names nginx and warns against `add_header` for those headers.
- `apps/api/.env.example`: the `TRUSTED_PROXIES` comment names nginx on the host and `loopback`.
- ADR 0026 and ADR 0027: one amendment each that points to the nginx setup. The earlier text stays.

## Tasks

| # | Track | Owner | Layer | Files | REQUIRED SKILL | Verification | Depends |
|---|---|---|---|---|---|---|---|
| T1 | docs | ARC | docs | `docs/deploy.md`, `apps/api/.env.example` | – | `grep -ni caddy docs/deploy.md apps/api/.env.example` prints nothing (exit 1) | – |
| T2 | docs | ARC | docs | `docs/architecture/0026-trusted-proxies-client-address.md`, `docs/architecture/0027-web-security-headers-and-public-health.md` | – | Each ADR has an amendment dated 2026-12-24; links resolve | T1 |
| T3 | docs | ARC | docs | `docs/lessons/` | `lessons-learned` | `bun .agents/skills/lessons-learned/scripts/lessons.ts check` exits 0 (L226, L227) | T1 |

## Execution Context

- Plan approved: user, 2026-12-24 ("hapus caddy dari repo saya … saya akan menggunakan nginx"; Plan stop, flow §5)
- Execution mode: 1 (after the Plan stop; flow §5)
- Transport: inline. When the Main executor is not this session, hand the plan mini to that
  executor's session; it runs inline there. A plan mini never goes to the `orchestrator`
- Main executor: claude:claude-opus-5-5 (this session)
- Code reviewer: none (flow §2.0: docs outside the agent-steering paths)
- Review cap: –
- Finish: stop before push (default)
- Team mode: team, from `docs/team.md`
- Positions: SA=mikaeladityan.99@gmail.com; ARC=mikaeladityan.99@gmail.com; BE=n/a; FE=n/a; QA=n/a

## Ledger

Format: `docs/ai-development-flow.md` §7. Each position adds a `self-review <code>` row before
its hand-off.

| Stage | Task | Agent:model | Commit in → out | Command | Exit | Evidence |
|---|---|---|---|---|---|---|
| build | T1 | claude:claude-opus-5-5 | 0d262bc7 → 2e55fba2 | `grep -ni caddy docs/deploy.md apps/api/.env.example` | 1 | No match |
| build | T2 | claude:claude-opus-5-5 | 2e55fba2 → c9c450fd | `grep -n "Amendment 2026-12-24" docs/architecture/0026-*.md docs/architecture/0027-*.md` | 0 | One amendment in each ADR |
| build | T3 | claude:claude-opus-5-5 | c9c450fd → 7e864245 | `bun .agents/skills/lessons-learned/scripts/lessons.ts check` | 0 | `lessons: ok`; 6 warnings for L051, L058, L114, L124, L171, L172 existed before |
| verify | – | claude:claude-opus-5-5 | 7e864245 | `bun run check:workflow` | 0 | `workflow-check: 0 error` |
| self-review ARC | T1–T3 | claude:claude-opus-5-5 | 7e864245 | read the diff against the plan | – | nginx rules match ADR 0026 item 3 (overwrite); body limit covers `MAX_UPLOAD_BYTES`; history records untouched |

## Record

Fast: docs only, no build or tests (flow §2.0). `check:workflow` 0 error; `lessons.ts check` ok.

Production migration, 2026-12-24, with the user's go-ahead ("ya ganti semuanya nginx … pastikan menggunakan pm2 dan backup"):

- Before: Caddy 2.6.2 from apt on the host, installed 2026-12-21. Its `header` block overrode the app headers (`X-Frame-Options: SAMEORIGIN` instead of `DENY`; `Permissions-Policy camera=(self)`), against ADR 0027.
- Done: nginx 1.24 and certbot 2.9 from apt, site `ticketing-production` as in `docs/deploy.md`, `server_tokens off`, HTTP/2. Caddy stopped, purged, its config, data, and system user removed. HTTPS was down 14 seconds.
- ufw: 27378 (SSH), 80, 443/tcp only; the 443/udp rule of Caddy removed. `.env` already had `HOSTNAME=127.0.0.1`, web `HOST=127.0.0.1`, and `TRUSTED_PROXIES=loopback`.
- PM2: `pm2-ubuntu` was missing, so the apps would not start after a reboot. `pm2 startup systemd` and `pm2 save` fixed it (unit enabled).
- Checks: `Server: nginx`; HTTP 301 to HTTPS; app headers intact (`X-Frame-Options: DENY`); `/health` 200; SSO login 302 to ERP; a 2 MB body reaches the API (JSON 415); Let's Encrypt certificate until 2027-03-23; `certbot renew --dry-run` success; TLS 1.1 refused, 1.2 and 1.3 accepted; from outside only 80, 443, and 27378 are open.
- Client address: a forged `X-Forwarded-For: 6.6.6.6` gave the bucket `ratelimit:req:sso-login:<real client IP>`.
- Backup: cron 02:00 runs `~/db-backup/backup.py` (pg_dump, sha256 check, upload to R2, 7-day rotation). Last run 2026-12-24 02:00 OK. A restore of the newest dump into a scratch database gave the same 18 tables and 21 migrations as live; only rows written after 02:00 differed. The scratch database was dropped.
- Open: the server shows `System restart required` (kernel 6.8.0-155, libc6). SSH `PasswordAuthentication yes`. Backups share the R2 bucket and key of the attachments.

QA report: n/a — documentation only, no app behavior changes.

Lessons: L226, L227, L228, L229
