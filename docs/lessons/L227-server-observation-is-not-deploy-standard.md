# L227 — A server observation is not the deploy standard

Date: 2026-12-24 · Area: docs · Source: user · Status: active
Keywords: caddy, nginx, proxy, deploy, server, infrastructure, adr

## Symptom

The user asked "kenapa tiba tiba ada caddy?" and said that every VPS uses nginx.
`docs/deploy.md` and ADR 0026 told the operator to set up Caddy, and ADR 0026 said "Staging and production run Caddy".

## Cause

On 2026-12-21 the agent saw `via: 1.1 Caddy` on one server and wrote the deploy docs around it.
The `pengiriman-gudang` repo installed that Caddy (T130) as a proxy for a VPS shared with other apps. Nobody asked the user.
The claim about production was not checked, and the docs named the production host `ticket.mandalika.web.id` as staging.

## Rule

Write an observed server setup as observed, with host and date; ask the user before docs make it standard.

## Guard

ADR 0026 → Amendment 2026-12-24 records nginx on the host as the user's decision. `docs/deploy.md` → Reverse proxy (nginx) follows it.
No script check: none yet.

## Evidence

Server check 2026-12-24 in plan `docs/plans/2026-12-24-nginx-reverse-proxy.md` → Design.
