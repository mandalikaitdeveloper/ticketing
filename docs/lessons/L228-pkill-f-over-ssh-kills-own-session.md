# L228 — pkill -f over SSH kills its own session

Date: 2026-12-24 · Area: shell · Source: execution · Status: active
Keywords: pkill, pgrep, ssh, exit-255, certbot

## Symptom

`ssh … 'sudo -n pkill -f "certbot renew --dry-run"; …; sudo -n certbot renew --dry-run …'` ended with exit 255 and no output.
The stale certbot process still ran after it.

## Cause

`pkill -f` matches the full command line of every process. The remote `bash -c` of the SSH call held the same text, so pkill killed that shell before the target.

## Rule

Over SSH, never pkill -f text from your own command; kill the pgrep PIDs of the full binary path.

## Guard

none yet. The working form was `for p in $(pgrep -f "^/usr/bin/python3 /usr/bin/certbot"); do sudo -n kill $p; done`.

## Evidence

Production migration of plan `docs/plans/2026-12-24-nginx-reverse-proxy.md` → Record.
