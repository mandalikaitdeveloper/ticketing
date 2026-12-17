# 0012 Person directory and role derivation

Status: Accepted (2026-12-16, start bundle of `docs/plans/2026-12-16-ticket-roles-department.md`). Decisions 2 and 6 are replaced by [ADR 0023](0023-per-action-permission-keys.md) (2026-12-17): no role is derived and no guard checks a role. The rest stands. Design choices D1 to D5 answered by the user the same day. Builds on
0007 and 0011 (ERP owns people and keys). Amends the statement of 0007 that Ticketing keeps no
person data beyond the session snapshot.

## Context

After an ERP login, Ticketing knows only the `SsoSession` snapshot. The rows are deleted 30 days
after the session ends. Slices S2 to S6 need a person that a ticket can point to, the department
of that person, a list of IT Staff, and a role. The module docs are
`docs/modules/department/` (BR1 to BR22).

Several modules use the same decisions: `auth` writes the directory, `me` reports the role, the
ticket slices point to a person, and `apps/web` shows the role and the menu. So the decisions
belong in one record.

## Decision

1. **Local person directory.** One `persons` row for each ERP `sub` that holds at least one
   Ticketing key. The SSO callback updates it at each login, in the same transaction as the
   session. A first login without any key creates no row.
2. **Role is derived, never stored.** The ERP keys are the only authority. One pure function,
   `deriveRole`, in `packages/shared/src/rbac/roles.ts` gives `it_admin`, `it_staff`,
   `requester`, or none. The order is IT Admin, IT Staff, Requester. An `is_system` account
   without a role key gets `it_admin`. The ERP division is never an input. The person row stores
   three key flags so that a list can filter by the IT Staff key.
3. **One department for each ERP division slug.** Ticketing creates it when it writes the first
   person row with that slug. The IT Admin sets the display name. A department has no head and
   no approver.
4. **No access-ended mark.** The ERP logout token has only `sid` and `sub`, and ERP sends it also on a
   normal logout. Ticketing cannot tell a suspend from a logout, so it hides no person. The IT Staff
   list shows each person that holds the IT Staff key at the last login, with `last_login_at`.
   The IT Admin judges. A person leaves the list at the next login without the key.
5. **Write path.** `apps/api/src/lib/person-directory.ts` holds one write (`recordLogin`). It takes plain values and a `Prisma.TransactionClient`. `auth` calls it. No
   module imports another top-level feature (A02, `cross-module.md`).
6. **No approval.** Access and project tickets go straight to `new`. The role keys are three:
   Requester, IT Staff, IT Admin. No head, approver, or settings key exists.

## Consequences

- Every later slice reads `persons` and `departments` and does not call `auth`. A ticket keeps the
  name of a person with an ended access.
- A wrong key grant in ERP gives a role in Ticketing, and Ticketing cannot detect it (AB8).
- A person row is a copy of personal data. A retention job for a person with no ticket and no key is
  open and belongs to the first slice that adds a ticket FK (S2).
- `src/lib/person-directory.ts` writes a business table from `lib`. This reads A08 at its limit.
  The file keeps no product rule and imports no module. The code review must accept this use of
  the documented cross-feature mechanism.
- A person who left the company stays in the IT Staff list until an ERP admin removes the keys and
  the person logs in again. After a suspend that never happens. Accepted by the user (Q12).
- `role` joins the `.strict()` `/me` answer. The only client is `apps/web`.

## Amendment 2026-12-16

An `is_system` account gets a person row at each login, also without any Ticketing key. Reason: S5
needs a person for the history actor (assign, reassign, reject), and the user said an ERP login
always means an account. The account stays IT Admin (BR14), never acts as a Requester, and is not
in the IT Staff list unless it holds the IT Staff key. A non-system login without any key still
gets no row (Q8). No schema change: `Person.is_system` exists. Status stays Accepted.

## Revisit when

- ERP adds a reason claim to the logout token, or a person feed (SCIM). Then add an automatic mark.
- An organization or tenant boundary is approved (`AGENTS.md` → Open decisions).
- A person table passes a few thousand rows (add a trigram index and a retention job).
- A ticket slice needs a person lookup that two features share (move the reader to `src/lib/`).
