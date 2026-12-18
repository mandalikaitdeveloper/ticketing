# Security review: ticket-software-types (BE, tasks T1 to T3)

Date: 2026-12-18 · Reviewer: claude:opus-5.5 (the builder, self-review of positions ARC and BE) · Base: `575e824`, commit `6b7b476`.

Scope: apps/api (`ticket/ticket.service.ts` `suggestTarget`; `prisma/schema.prisma`; migrations `20261218101352_ticket_type_procurement`, `20261218101400_category_software_list`; tests), packages/shared (`enums.ts`)
Skill: backend-security-review
Findings: none of severity high or medium; one low note F1 (accepted, see Findings)
Remediation: none needed for the note
Re-review: the checklist below was run on `git diff 575e824..6b7b476 -- apps/api packages/shared`; the `bun run check:security` output is in the Scan section

Status: PASS

## Routes reviewed

No route is new, removed, or regated. `type` keeps its validation through `zChoice(TICKET_TYPE, "Jenis permintaan")` on every request that carries it (create, edit, change type, list, queue, calendar). The calendar keeps its gate: a Requester with any type filter gets 403 (AB18).

## Business rules and tests (L007)

| Rule | Test |
|---|---|
| BR35, AB17 (only the five keys) | shared `ticket.schema.test.ts` "accepts the type procurement and refuses a label or an unknown key"; route "ticket AC68, AB17: ... 422 on type and creates no ticket" |
| BR39 (procurement starts as `new`, change type to it) | route "ticket AC68: a procurement ticket is 201 ..."; "ticket AC72: service to procurement ..." |
| BR40 (no proposal, target still required) | `ticket.suggestion.service.test.ts` "ticket AC71"; route "ticket AC71" (suggestion and assign without `target_at`) |
| BR41 (filters, access rule unchanged) | route "ticket AC73"; `ticket.queue.service.test.ts` "ticket AC73"; `it-calendar.route.test.ts` "ticket AB18" |
| BR42 to BR44 (category move) | `ticket-software-types.migration.test.ts` (AC74 to AC78 and the edge cases) |

RED evidence: shared enum test and `suggestTarget` AC71 failed before the code (plan ledger). Mutation check (L009): step 2 removed from the move file made the "erp next to Aplikasi" case fail; the file was restored.

## Findings

- **F1 (low, accepted):** step 2 of the category move writes `tickets.category_id` without a `ticket_changes` row and without a version bump, in the edge case where an IT Admin added "ERP" before the release. The write runs once, at deploy, with no actor and no input. The rule BR43 asks that every "Aplikasi" ticket shows "ERP"; the rename path gives the same visible result without any ticket write. A client that holds the old version gets no 409 for this change, but the category is not a field that the stale-write check protects alone (the edit carries the four fields and compares the version, which does not change). Disposition: accepted and documented in `docs/modules/ticket/data.md` → Category move.

## Remediation

None needed.

## Re-review

- Authorization (S01, S05): no route or gate changed.
- SQL (D04, D09): the migrations are static SQL with no value from input. `suggestTarget` gained a set lookup; no query changed.
- Input (S06): the enum list is the only accepted set; labels and unknown keys answer 422 before the service.
- Data exposure and logs (S03, S26): no new field, no new log line.
- Configuration: no variable, no dependency, no CORS change. `bun audit` is not needed.
- Fraud and integrity: the type does not change any status path or approval (BR39). The target stays an IT Admin input (BR40).
- Resource limits: the move touches at most the category rows and, in the edge case, the "Aplikasi" tickets, once.

### Abuse-case walk (changed paths)

| Path | 1 tamper | 2 repeat | 3 low-priv | 4 other scope | 5 amount | 6 posted | 7 file/CSV |
|---|---|---|---|---|---|---|---|
| create, edit, change type with `type` | ok: 422 for a label or an unknown key (AB17) | ok: the idempotency key is unchanged | ok: the gates are unchanged | ok: scopes unchanged | n/a | n/a | n/a |
| target suggestion | n/a: the type comes from the stored row | ok: read only | ok: IT Admin gate unchanged | ok | n/a | n/a | n/a |
| calendar type filter | ok: 422 for an unknown key | ok: read only | ok: 403 for a Requester (AB18) | ok | n/a | n/a | n/a |
| category move (migration) | n/a: no input | ok: a second run gives the same rows (test) | n/a: deploy step | n/a | n/a | n/a | n/a |

### Coverage (owasp.md)

- Idempotency: not found. No create path changed; the move is repeatable.
- Race conditions: not found. The move runs at deploy before the API starts.
- N+1: not found. No loop.
- A01 Access control / API1 / API5 / API7: not found. No route or scope changed.
- A02 Misconfiguration / API8: not found.
- A03 Supply chain: n/a. No dependency changed.
- A04 Cryptography: n/a.
- A05 Injection: not found. Static SQL only.
- A06 Insecure design / API6: not found. The type needs no approval by user decision (S1 Q11, BR39).
- A07 Authentication / API2: n/a.
- A08 Data integrity: found, low (F1): accepted.
- A09 Logging and alerting: not found. No log changed.
- A10 Exceptional conditions: not found. No error path changed.
- API3 Object properties: n/a. No field added.
- API4 Resource consumption: not found.
- API9 Inventory: n/a. No route added.
- API10 Third-party APIs: n/a.

## Scan

`bun run check:security -- --base "$(bun scripts/branch-base.ts --merge-base)" --head HEAD` (base `97e2216`, run on the commit that added this file):

```
security-quality: PASS (35 changed files, 1 security scope(s))
```

The scan runs again on the final commit before the PR.
