# Architecture Decisions

One short record per decision that shapes more than one module. A record has: context,
decision, consequences, and revisit triggers. Skills hold the "how"; these records hold the
"why". Open decisions stay in `AGENTS.md` → Open decisions until the user decides them.

The first three records describe the stack that existed when this flow was adopted
(2026-10-19). They record the code as it is, not a new choice.

| Record | Status | Decision |
|---|---|---|
| [0001 Stack and repo shape](0001-stack.md) | Accepted (recorded 2026-10-19) | Hono + Prisma API and TanStack Start web app in one Bun + Turborepo monorepo; the wire contract is `@drp/shared` |
| [0002 Local services](0002-local-services.md) | Accepted (recorded 2026-10-19) | Host Postgres and Redis, a separate BullMQ worker process, S3-compatible object storage; CI uses service containers |
| [0003 Background jobs](0003-jobs.md) | Accepted (recorded 2026-10-19) | Redis + BullMQ; queue names in one registry; Redis locks for long runs |
| [0004 Brand per deployment](0004-brand-per-deployment.md) | Accepted (2026-10-23) | The web app reads the brand name and initial from build-time `VITE_BRAND_*` through `src/lib/brand.ts`; neutral `DRP` fallback |
| [0005 Dependency direction and injection](0005-dependency-direction.md) | Accepted (2026-11-05) | Functional services take `db: Prisma.TransactionClient = prisma`; no repository ports, use-case classes, or DI container; R011 checks `tx` in `$transaction` callbacks |
| [0007 DRP foundation](0007-drp-foundation.md) | Accepted (2026-11-17) | DRP is a satellite app of ERP-FLAMBOYAN: foundation modules only, identity and DRP permissions from the ERP ID token, `openid-client`, 12 h session, `@drp/*` rename, one baseline migration |
| [0008 paseto 4 for the session tokens](0008-paseto-v4.md) | Accepted (2026-11-19) | `paseto` 4.0.1 with v3.local through one `LocalProtocol`; the key imported once as an HKDF `CryptoKey`; claims, TTLs, and token format unchanged |
| [0009 BullMQ 6 Job Schedulers and the `drp` key prefix](0009-bullmq-v6.md) | Accepted (2026-11-19) | Cron work as BullMQ 6 Job Schedulers with the old ids; every DRP queue and worker uses the key prefix `drp`; `bullConnection` keeps RESP2. Amends 0003 |
| [0010 TanStack Table 9 for the shared DataTable](0010-react-table-v9.md) | Accepted (2026-11-19) | `useTable` with one explicit feature set and the `DataTableColumnDef` alias; pins use logical `start`/`end` sides in storage, state, DOM, and CSS; no render-time `setOptions` |
| [0011 Ticketing foundation](0011-ticketing-foundation.md) | Accepted (2026-12-16) | Rename the DRP foundation to Ticketing: `@ticketing/*`, `ticketing:` permission keys, cookie, queue prefix, databases; remove the four DRP business modules and the ERP Integration API client. Amends 0004, 0007, 0009 |
| [0012 Person directory and role derivation](0012-person-directory-and-roles.md) | Accepted (2026-12-16, start bundle of `docs/plans/2026-12-16-ticket-roles-department.md`) | A local `persons` directory that each login updates, a role derived from three ERP keys and never stored (decisions 2 and 6 replaced by 0023), one department per ERP division slug, no approval step. Amends 0007 |
| [0013 Ticket change contract](0013-ticket-change-contract.md) | Accepted (2026-12-16, start bundle of slice S2) | One status validator, one locked write shape with a version check, one append-only history table, and an idempotency key on the document row; S3, S5, S6, and S10 reuse them |
| [0014 Attachment storage and delivery](0014-attachment-storage-and-delivery.md) | Accepted (2026-12-16, start bundle of slice ticket-reply-attachment) | See the ADR |
| [0015 Working time and assignment validator](0015-working-time-and-assignment-validator.md) | Accepted (2026-12-16, start bundle of slice ticket-assignment) | See the ADR |
| [0023 Per-action and data-scope permission keys](0023-per-action-permission-keys.md) | Accepted (2026-12-17) | One key per action and scope in the ERP manifest, ERP Jabatan presets equal to FRM-IT-03 §IV, no role in code, a key snapshot in `person_permissions`. Replaces 0012 decision 6 |
| [0024 Planned start of a ticket assignment](0024-ticket-planned-start.md) | Accepted (2026-12-18, issue #183) | Nullable `tickets.planned_start_at`, a boundary `start_mode` (`now` or `scheduled`), validator action `change_start` from `new` only, the proposal anchored on the start, and the scheduled calendar bar on the planned day. Amends 0015 and 0019 |
| [0025 Helpers of a ticket assignment](0025-ticket-helpers.md) | Accepted (2026-12-18) | The PIC stays `tickets.assignee_id`; helpers in `ticket_helpers`; relation `team` for read and reply, `assigned` for work and close; validator action `change_helpers`; helper notifications. Amends 0015, 0019, 0020, 0023 |
| [0026 Trusted proxies and the client address](0026-trusted-proxies-client-address.md) | Accepted (2026-12-21, plan `docs/plans/2026-12-21-rate-limit-proxy-ip.md`) | `clientIp` in one lib file; opt-in `TRUSTED_PROXIES` (presets and CIDR, default empty); right-most untrusted `X-Forwarded-For` entry for a trusted peer; SSO login and callback limit by env |
| [0027 Web security headers and public health answer](0027-web-security-headers-and-public-health.md) | Accepted (2026-12-21) | Nonce CSP and header set from a Start server entry (`src/server.ts`) plus `getRouter()` `ssr.nonce`; `/health` returns only `{"status":"healthy"}` |
| [0028 Responsive Fiori merge](0028-responsive-fiori-merge.md) | Accepted (2026-12-24, user decision) | Identity from DESIGN.md at every width; Fiori Web floorplans from `lg`; below `lg` Fiori Android interaction patterns in web form (object-cell cards, filter `Sheet`, sticky bottom bar, full-screen form dialogs, 44px targets); no Horizon theme or SAP theme file. Rule DS-L08 |
| Organization or tenant isolation | **Open** | See `AGENTS.md` → Open decisions. Input: `docs/product-context.md` |
