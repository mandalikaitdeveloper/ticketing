# RBAC — Registry, ERP Source, Enforcement, Known Gaps

One permission model, enforced twice: the **backend is the security boundary** (`requirePerm`),
the **frontend is UX** (hide what the user cannot do; `frontend-auth`). Both read the same registry.

```
docs/integration/ticketing-permissions.json  ← the Ticketing keys, generated from CATALOG (ADR 0011)
        │  uploaded by the ERP admin
        ▼
ERP-FLAMBOYAN app catalog + Jabatan editor  ← who holds each key (ERP ADR 0006)
        │  ID token claim `app_permissions`
        ▼
SsoSession.permissions (snapshot)  →  access token `perms`
packages/shared/src/rbac/permissions.ts      ← Ticketing copy of the keys (CATALOG)
        │
        ├── apps/api/src/lib/permissions.ts       (re-export)
        │     └─ requirePerm(key) on every route — THE security boundary (S01 exceptions: me/, SSO protocol)
        └── apps/web (re-export + UI helpers)
              └─ route guard · <Can> · sidebar filter · 403 handling   (frontend-auth)
```

## The registry

```ts
const CATALOG = {
  ticketing: {
    activityLogRead: { key: "ticketing:activity-log:read", description: "Lihat log aktivitas", group: "Log Aktivitas" },
    integrationRead: { key: "ticketing:integration:read", description: "Lihat client & API key integrasi", group: "Integrasi" },
    // ...
  },
} as const;

export const PERMISSIONS;                 // PERMISSIONS.ticketing.activityLogRead === "ticketing:activity-log:read"
export type PermissionKey;                // union of every key
export function getAllPermissions();      // [{ key, description, module, group }]
export function getAllPermissionKeys();
```

- Keys are flat and colon-namespaced: `ticketing:<feature>:<action>`.
- Never invent a key outside the registry. The `PermissionKey` type blocks raw strings on both sides.
- The ERP app catalog must hold the same keys: regenerate `docs/integration/ticketing-permissions.json`
  (`bun run --cwd packages/shared manifest`), and the ERP admin uploads it. A key that only Ticketing
  knows is never in an ID token, so no user can use it.
- Tests: `packages/shared/src/rbac/permissions.test.ts` (unique keys, flat leaves).

## Who grants a key

Ticketing stores no division, position, role, or account, and has no RBAC endpoint. An admin grants a
Ticketing key to a Jabatan in the ERP Jabatan editor. The user gets the key at the next Ticketing login
(the session holds a snapshot). A person that ERP suspends loses the Ticketing session through the
back-channel logout.

## `is_system` semantics

| Context | Behavior |
|---|---|
| Backend `requirePerm` / `requireAnyPerm` / `hasPerm` | `is_system: true` → skip the key check |
| Source | The `is_system` claim of the ERP ID token (an ERP system Jabatan) |
| Frontend | `is_system` (or the wildcard `*`) derives one "super admin" state that the route guard, `<Can>`, and the sidebar read (`frontend-auth`) |

## Checklist for a new gated feature (backend side)

- [ ] Keys in `CATALOG` with a `group`, and the regenerated ERP manifest (read, create/update or write, delete, and a key per sensitive action).
- [ ] `requirePerm` on every route, sub-routes included (preview, status, export, report, actions).
      S01 exceptions: authenticated-only under `me/`, SSO protocol under `modules/auth/` (`../SKILL.md`).
- [ ] Keys written in `docs/modules/<module>/api.md` before the BE and FE tracks start.
- [ ] Route tests: 401, 403 (`is_system: false`), success with the exact key. An authenticated-only
      route under `me/` (S01 exception): 401 and own-session scope, no 403.
- [ ] The frontend gates the route, the write actions, and the sidebar entry (`frontend-auth`).

## Common mistakes (each one shipped once)

| Mistake | Consequence | Fix |
|---|---|---|
| Backend gated, no frontend layer | Read-only users see pages and buttons that always 403 | `frontend-auth` checklist |
| Gating navigation on a key not in the registry | Users with the real keys lose the whole menu group | Only `PERMISSIONS.*`; the type blocks raw strings |
| 403 fixture minted with `is_system: true` | The test gets 200 after the bypass | 403 fixtures are always `is_system: false` |
| New sub-route (preview, status) without `requirePerm` | Data leak past authorization | Gate every route (BSEC001) |
| Frontend route guard treated as security | The guard is best-effort UX | The backend 403 is the boundary |

## Known gaps (accepted; do not "fix" silently)

- Permission changes in ERP reach a user at the next Ticketing login (the session holds a snapshot of
  the claims). There is no real-time revocation of keys. A suspended person loses the session at
  once through the back-channel logout.
- `authenticate` asks the database about a session at most once per 30 s (Redis cache).
