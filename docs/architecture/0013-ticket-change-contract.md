# 0013 Ticket change contract

Status: Accepted (2026-12-16, start bundle of the S2 plan `docs/plans/2026-12-16-ticket-request.md`;
design of slice S2, `docs/modules/ticket/`). Builds on 0012 (person directory) and on the rules D12 to D14,
S11, S17, and T08 of `.agents/skills/backend-dev-flow/references/rules.md`.

## Context

Slices S2, S3, S5, S6, and S10 each change a ticket: create, reply, assign, work, close, and
the automatic priority drop. Several actors write the same row. A client can send a request
twice. Each slice would invent its own status check, its own conflict answer, its own history
row, and its own double-submit guard. S2 builds the first use of all four, so the first
choice becomes the pattern. The module docs are `docs/modules/ticket/` (BR9, BR22 to BR24,
BR26, BR29).

## Decision

1. **One status validator.** One pure table in the ticket module lists each action, the statuses
   it starts from, and the status it ends in. The function `transition(action, from)` returns the
   end status or answers 409 `INVALID_STATUS_TRANSITION`. S2 holds three rows: create, edit,
   cancel. A later slice adds its rows with its endpoint and its tests. A row without an
   endpoint is not written. The status enum holds all seven statuses from S2.
2. **One write shape for a change of a ticket.** One transaction. It locks the ticket row with
   `SELECT ... FOR UPDATE` (D14). Then it runs the checks in a fixed order: ownership (404),
   version (409 `STALE_VERSION`), validator (409 `INVALID_STATUS_TRANSITION`), field rules (422).
   Then it writes the ticket with `version + 1` and one history row. The stale version wins over
   the wrong status, because each change raises the version.
3. **One history table.** `ticket_changes`, append only (S17). A row holds `type`, the ticket
   `version` after the change, the actor, and `before` and `after` as `Json`. The unique index
   `(ticket_number, version)` lets the database refuse two rows for one version. A later slice
   adds its change types with `ALTER TYPE ... ADD VALUE`.
4. **Idempotency on the document row.** A request that posts a document carries an
   `idempotency_key` (UUID). The document row holds the key and the SHA-256 of the request, with
   a unique index on the actor and the key (S11). A replay answers 200 with `replayed: true` and
   the first result. Another body answers 409 `IDEMPOTENCY_CONFLICT`. A parallel replay raises
   P2002 on the index and takes the replay path. Both replay paths answer with the ticket as it is
   now (same number, current values), because a ticket is mutable and the first result is the
   resource, not a snapshot. No second table and no retention job exist.

## Consequences

- S5, S6, and S10 change the validator table and the enum of change types. They do not change the
  write shape or the order of checks.
- A request that arrives with an old version always gets `STALE_VERSION`, also when the status is
  wrong too. The web reloads the ticket on both 409 codes.
- An edit never changes `idempotency_key` or `request_hash`. A replay after an edit compares with the hash of the create request, and answers 200 with the ticket as it is now.
- The number is the business code of a ticket. It never changes and is never reused, also after a cancel (L048).
- The ticket row is the idempotency record, so a replay works for the life of the ticket. S3 adds
  the same two columns to its reply table. The helper moves from the ticket module to `src/lib/` at
  that second use (AGENTS.md → Coding guidelines 3).
- Each enum value costs one migration and one parity change in the slice that adds it. S2 avoids this for
  the status enum and pays it for the change types.
- A history row holds a copy of the text that the Requester typed. A password in the text is
  stored twice. The form warns against it (BR30), and no other control exists.
- The lock holds one row for a short time. Two requests for the same ticket run one after the
  other. This is the intended effect.

## Revisit when

- A change touches two tickets in one transaction. Then the lock order needs a written rule (D14).
- The validator table passes a screen of rows, or a rule needs data outside the status pair. Then
  split the table by actor kind.
- A second feature needs the idempotency helper. Move it to `src/lib/`.
- ERP or a legal rule needs a system actor in the history. Then `actor_id` becomes nullable.
