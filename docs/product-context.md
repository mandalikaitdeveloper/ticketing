# Ticketing Product Context

This document is the canonical product and domain context for Ticketing. Read it before you
design, specify, plan, or build a change that touches the product domain. The technical
conventions stay the authority for implementation detail. This document sets the product
identity, the vocabulary, and the boundaries that every change must keep.

## Product Identity And Deployment Scope

Ticketing is the IT service desk web app. Employees of other departments ask the IT team for
help. The IT team assesses, assigns, works on, and closes each request. Ticketing is a
satellite app of ERP-FLAMBOYAN.

Ticketing has no built-in organization, brand, or tenant. A deployment or an organization that
uses Ticketing is not the product identity, an authorization scope, or data to hard-code. The
web brand name comes from build-time configuration
(`docs/architecture/0004-brand-per-deployment.md`).

A change that adds an organization boundary, data ownership per deployment, or isolation
between deployments needs its own approved spec.

## Source Documents

| Document | Owns |
| --- | --- |
| FRM-IT-03 Rev.00 (Dokumentasi Web Ticketing IT, 15 Dec 2026) | Flow, roles, statuses T1–T16, priority and target rules, notification events, IT work calendar, QA test cases. Part B (architecture) is input only, not a decision. The changes against Rev.00 and the QA case map are in [`docs/prd/frm-it-03-rev01.md`](prd/frm-it-03-rev01.md). |
| FRM-IT-02 (Sprint Plan) | Schedule and effort. It needs a revision: FRM-IT-03 §III lists the differences. |

Each rule in FRM-IT-03 has a mark. `K` is a company decision and binding. `R` is a
recommendation that holds until the company changes it. A design that changes a `K` rule needs
the user's approval first.

## Relation To ERP-FLAMBOYAN

ERP-FLAMBOYAN is the source of truth for people, divisions, Jabatan, and the Ticketing
permissions (`docs/architecture/0007-drp-foundation.md`, renamed by `docs/architecture/0011-ticketing-foundation.md`).

- Ticketing has no password login, no local account, and no stored role. The person directory is a
  copy of ERP data for the people that hold a Ticketing key. It is not an account. The rights come
  from the permission keys at each request.
- A user starts a Ticketing session through the SSO of ERP-FLAMBOYAN (OpenID Connect,
  authorization code with PKCE). Ticketing is its own SSO client in ERP.
- The session keeps a snapshot of the ERP ID token claims: identity, `is_system`, division
  (`erp_division`), Jabatan (`erp_position`), and the permission keys (`app_permissions`).
- ERP can end Ticketing sessions through back-channel logout.
- A new Ticketing permission key goes into the Ticketing manifest. The ERP admin uploads it and
  gives the key to a Jabatan.

## Domain Vocabulary

| Term | Meaning |
| --- | --- |
| Ticketing | The product that this document defines. |
| ERP-FLAMBOYAN (ERP) | The ERP product. It is the OpenID Connect provider and the source of truth for people and permissions. |
| Satellite app | A separate internal app that signs users in through ERP. Ticketing is a satellite app. |
| Ticket (Tiket) | A problem report or a help request to the IT team. Shown as `TKT-<number>`. |
| Requester (Pemohon) | An employee outside the IT department who creates a ticket. The mockup used "Pelapor"; do not use that word. |
| IT Staff (Staf IT) | A member of the IT team who works on the tickets assigned to them. |
| PIC (penanggung jawab) | The one IT Staff member of a ticket who runs the work actions (start, request info, resolve, close). Stored as the ticket's assignee. |
| Helper (Pendamping) | An extra IT Staff member of a ticket. Reads, replies, and counts in Antrean Saya, the calendar, and the workload; never changes the status. |
| IT Admin (Admin IT) | The IT service manager. Assesses, assigns, and monitors every ticket, and changes the settings. |
| Request type (Jenis permintaan) | `incident` (Error Sistem), `service` (Permintaan Perubahan), `access` (Permintaan Akses), `project` (Pengembangan Baru), `procurement` (Pengadaan: software, licences, or hardware). No type needs approval: every new ticket starts as `new`. |
| Category (Kategori) | The system or topic of a ticket. The starting list is ERP, POS, HRIS, DRP, Lainnya. The IT Admin adds or deactivates categories. |
| Priority (Prioritas) | `high` (Tinggi), `medium` (Sedang), `low` (Rendah). Empty ("Belum ditetapkan") until the IT Admin assigns the ticket. |
| Target time (Target waktu) | The date and time a ticket must be resolved. Stored per ticket. There is no target for the first response. |
| Working day (Hari kerja) | Monday to Friday, except the dates in the holiday list. |
| Waiting for requester (Menunggu pemohon) | IT needs an answer from the requester. The target time stops while a ticket waits. |
| Priority drop (Prioritas turun) | After 5 working days without an answer, the priority goes down one level, until `low`. |
| Bell (Lonceng) | The in-app notification. It is the only notification channel. |
| IT work calendar (Kalender kerja IT) | A view of the assigned tickets for every user. It shows title, department, IT Staff, status, and dates. |
| Division | The ERP unit of a person (`erp_division`, a slug). Ticketing maps each slug to one department. |
| Department (Departemen) | One department for each ERP division slug. Ticketing creates it at the first login of a person with that slug. It has a slug and a display name that the IT Admin sets. It has no head and no approver. |
| Person (Orang) | A local record of an ERP account that holds a Ticketing key. Ticketing keys it on the ERP `sub` and updates it at each login. Tickets and assignments point to it. It is the person directory. |
| Jabatan | The position of a person in ERP. Ticketing shows it and does not manage it. A Jabatan with `is_system` passes every permission check. |
| Activity log | Record of the actions in the app. It does not replace a permission check or a business rule. |
| Board (Papan) | An optional kanban of one ticket for the IT side: free columns and cards. Only a reader of the ticket through an IT key sees it (`ticket:read-all`, or `ticket:read-assigned` as PIC or helper); a person who reads the ticket only as its Requester never does (`docs/modules/ticket/board/`). |
| Column (Kolom) | A named step of a board. A board has 1 to 10 columns. |
| Done column (Kolom selesai) | The one column of a board whose cards count as done for the progress. |
| Card (Kartu) | One piece of work on a board: title, notes, optional target date, optional card assignee. |
| Card assignee (Pelaksana kartu) | The PIC or a helper named on a card. Not the PIC of the ticket; do not call it "penanggung jawab". |

## Ticket Statuses

| Code | Label | Who acts |
| --- | --- | --- |
| `new` | Baru | IT Admin, then the assigned IT Staff |
| `in_progress` | Diproses | IT Staff |
| `waiting_requester` | Menunggu pemohon | Requester |
| `resolved` | Selesai | IT Staff or IT Admin (close) |
| `closed` | Ditutup | Nobody. Read only. |
| `rejected` | Ditolak | Nobody. Read only. |
| `cancelled` | Dibatalkan | Nobody. Read only. |

The valid transitions are T1–T16 in FRM-IT-03 §VII, with these changes: T1 always ends in `new`, T4 starts only from `new`, and T2, T3, and T16 do not exist. The user removed approval on 2026-12-16 (`docs/modules/department/README.md` → Deviation from FRM-IT-03). Only the IT Admin rejects a ticket (T5). The server refuses every other transition.
A closed ticket never opens again.

## Domain Boundaries And Source Of Truth

The wire contract between backend and frontend lives in `packages/shared` as Zod schemas, DTOs,
and enums. The Hono and Prisma backend in `apps/api` owns database access and every mutation.
The TanStack Start frontend in `apps/web` uses the contract and keeps no local copy of a wire
schema.

An approved feature spec can add behavior to a domain. It must not contradict this document,
FRM-IT-03 `K` rules, or the canonical source of a domain without a deliberate and approved
change.

## Authorization And Audit Boundary

The permission keys come from the ERP ID token. One key exists for each action and each data scope
(`docs/modules/rbac/`, `docs/architecture/0023-per-action-permission-keys.md`). Three ERP Jabatan
presets (Pemohon, Staf IT, Admin IT) equal FRM-IT-03 §IV. Ticketing derives no role. A person who
holds several presets gets the union of the rights. An `is_system` account passes every key except
an actor key, so it never acts as a Requester or an assignee. No key means no access: Ticketing
answers 403. The ERP division is not a condition for a key.

The frontend guard is a UX control. The backend stays the authority for authentication,
authorization, ticket ownership, and every mutation. The IT team does not create tickets.

## Implementation Status

The code base is a copy of the DRP foundation (2026-12-16), renamed to Ticketing by ADR 0011
(`docs/architecture/0011-ticketing-foundation.md`).
The four ERP catalog modules of the DRP foundation are removed.

### Implemented domains (from the DRP foundation; renamed and tested in Ticketing, QA report pending)

- Auth: the SSO session with ERP-FLAMBOYAN, token refresh, logout, and back-channel logout
  (`docs/modules/auth/`).
- Me: the read-only session identity and the profile screen.
- Activity log: list, filter, and clean.
- Integration client: clients and API keys, and the auth of the integration API.
- Dashboard: a greeting screen.

### Target domains (no module yet)

- Version 1: roles and the person directory, departments (the display name), tickets, assignment
  with priority and target time, work and closing, default targets. Access and project tickets
  have no approval step.
- Version 2: priority drop after 5 working days, close without answer, holidays, bell,
  IT work calendar, new dashboard cards, category settings.
- Out of scope for both versions: email or WhatsApp notifications, report export, live chat,
  internal IT notes in the thread, satisfaction rating, multi-level approval.
- Extension beyond FRM-IT-03 (user, 2026-12-25): the ticket board (`docs/modules/ticket/board/`).
  It is a working note of the IT team, hidden from the Requester. It is not an internal note in the
  thread, and it does not change a ticket status, the target time, or the history.

Do not describe a target domain as available behavior before its spec, contract,
implementation, and tests have landed.

## Documentation Authority

- This document is the authority for the Ticketing identity, the vocabulary, the domain
  boundaries, and the limit between implemented and target claims.
- `docs/architecture/` holds the decisions that shape more than one module.
- `CLAUDE.md`, `.claude/CLAUDE.md`, `AGENTS.md`, `docs/ai-development-flow.md`, and
  `docs/conventions/` define the workflow and the technical standards.
- When a feature contradicts this document, update and approve this document first.
