# 0007 DRP foundation: a satellite app of ERP-FLAMBOYAN

Status: Accepted (2026-11-17). Plan: `docs/plans/2026-11-17-drp-foundation.md`.

## Context

This repo started as a copy of ERP-FLAMBOYAN (`erp-mwsh` at 2eefdfac4, no history). DRP
(Distribution Requirements Planning) is a separate product. It needs only a foundation, and it
is the first satellite app of the ERP OpenID Connect provider (ERP ADR 0006). The user decided
that ERP is the source of truth for people, divisions, Jabatan, and the DRP permissions (plan
Q13, model B). The agent recommended DRP-local permissions; the user accepted the release
coupling instead.

## Decision

- **Kept modules.** `activity-log`, `integration-client` with the integration API auth (no
  resource route), `me` (`GET /` only), `auth` reworked as the SSO session (`docs/modules/auth/`),
  the dashboard as a greeting.
- **Removed modules.** `inventory`, `suppliers`, `warehouse`, `outlet`, `forecast`, `purchase`,
  `qc`, `prodev`, all `master` children, `rbac`, `user`, `me/address`, `me/signature`, `me/sso`,
  the OIDC provider (`modules/oidc/`), the integration resources, the password login, and their
  contract folders, queues, seeds, tests, and docs.
- **Identity and permissions from ERP.** The DRP session holds a snapshot of the ID token:
  `sub`, `email`, `name`, `erp_is_system`, `erp_division`, `erp_position`, and
  `app_permissions` (ERP BR18). DRP has no `Account`, `User`, `Division`, `Position`, or `Role`.
  `requirePerm` reads the session permissions; `is_system` keeps its bypass.
- **Permission keys.** `drp:activity-log:read`, `drp:activity-log:clean`,
  `drp:integration:read`, `drp:integration:manage` replace `activity_log:*` and
  `system:integration:*`. The same keys exist in the ERP registry; DRP keeps a copy in
  `packages/shared/src/rbac/permissions.ts`.
- **OIDC client library.** `openid-client` v6 (built on `jose` 6, like the ERP provider);
  probed on Bun before use; fallback: `jose` only.
- **Session.** 12 hours absolute (`SSO_SESSION_MAX_AGE_SEC`), PASETO access token and rotated
  refresh token as before; logout ends the DRP and the ERP session (RP-Initiated Logout); ERP
  back-channel logout ends DRP sessions.
- **Rename.** Product name DRP; package scope `@drp/*`; root package `drp`; default databases
  `drp` and `drp_test`; brand fallback `DRP` (updates ADR 0004); ports API 4000, web 4001.
- **Database.** One baseline migration from the reduced schema. It applies only to an empty
  database.
- **Docs.** Start clean: remove the history (plans, reviews, QA reports, legacy docs, root
  history files) and the docs of removed modules. Keep lessons, conventions, testing, DESIGN,
  ADRs 0001–0005, and this record. ADR 0006 is replaced by this record in DRP (it stays valid
  in ERP).

```mermaid
flowchart LR
    U["User"] -->|"login"| ERP["ERP-FLAMBOYAN<br/>accounts, Jabatan,<br/>drp:* keys"]
    ERP -->|"ID token (app_permissions)"| DRP["DRP API<br/>SsoSession snapshot"]
    ERP -.->|"back-channel logout"| DRP
    DRP -->|"PASETO access token"| WEB["DRP web"]
```

## Consequences

- A new DRP permission key needs an ERP code change and release first.
- When ERP is down, nobody can start a DRP session.
- A permission change in ERP reaches DRP only because ERP ends the sessions on a Jabatan change
  (ERP BR13), and at the latest after 12 hours.
- DRP has no local way to block a person; ERP is the only place.
- The activity log names ERP emails; no foreign key exists.
- `authenticate` checks the session on every request, not only the token. A positive answer is
  cached for 30 s in Redis. Each path that ends a session deletes the cache key and writes an
  ended-session marker. An ended or suspended session gets 401 on the next request (be security
  M1). This replaces the token-only check of the first design (N11).
- Logout is a form POST. `POST /api/auth/logout` ends the DRP session and returns the ERP
  end-session URL. The web posts the query fields as a hidden form to ERP, so `id_token_hint`
  never sits in a browser URL (Q22).
- The refresh token lives only in the `HttpOnly` cookie. No response body carries it and no
  request body supplies it.
- The task removed `requireActive` (`middleware/active.ts`) and the RBAC seed. A session cannot
  be "inactive" without ending, and there is no local account or role to seed (N11).

## Revisit triggers

- A second satellite app needs permissions that change faster than ERP releases.
- DRP needs data per person (preferences, assignments): add a local profile keyed by `sub`.
- ERP adds an end-session or permission API that makes the snapshot unnecessary.
