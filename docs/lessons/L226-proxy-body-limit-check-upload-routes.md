# L226 — Proxy body limit must cover the largest upload route

Date: 2026-12-24 · Area: docs · Source: user · Status: active
Keywords: proxy, nginx, client_max_body_size, bodyLimit, upload, 413

## Symptom

In the nginx proposal to the user, the agent wrote: "`client_max_body_size` default (1 MB) cukup. Batas body terbesar di API adalah 32 KiB."
A ticket post with attachments is up to 16 MiB (`MAX_UPLOAD_BYTES`). Behind that config, an upload above 1 MiB would fail with an nginx 413.

## Cause

The agent grepped `bodyLimit|MAX_.*(SIZE|BYTES)` and read only the first 20 hits. The JSON routes (16 KiB, 32 KiB) filled them. `ticket/internal/body-limit.shared.ts` was cut off.

## Rule

Before you call a proxy body limit enough, grep bodyLimit and MAX_UPLOAD_BYTES in apps/api/src.

## Guard

`docs/deploy.md` → Reverse proxy (nginx) → Rules for the config: `client_max_body_size` must stay above 16 MiB on `/api/`.

## Evidence

Plan `docs/plans/2026-12-24-nginx-reverse-proxy.md` (T1). Found by the agent before the commit, after the user asked to remove Caddy.
