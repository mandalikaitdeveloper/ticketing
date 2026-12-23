# L229 — policy-rc.d also blocks package timers

Date: 2026-12-24 · Area: tooling · Source: execution · Status: active
Keywords: policy-rc.d, apt, certbot, certbot.timer, nginx, systemd

## Symptom

After the nginx and certbot install on production, `systemctl is-active certbot.timer` printed `inactive`.
Without the timer, the Let's Encrypt certificate would expire after 90 days.

## Cause

The agent wrote `/usr/sbin/policy-rc.d` with `exit 101`, so nginx would not start while Caddy held port 80. That file blocks every service start of the install, also `certbot.timer`.

## Rule

After an install under policy-rc.d, enable each new service and timer, such as certbot.timer, and check it.

## Guard

`docs/deploy.md` → Reverse proxy (nginx) step 5: check that `certbot.timer` is active and that `certbot renew --dry-run` succeeds.

## Evidence

Production migration of plan `docs/plans/2026-12-24-nginx-reverse-proxy.md` → Record; fixed with `systemctl enable --now certbot.timer`.
