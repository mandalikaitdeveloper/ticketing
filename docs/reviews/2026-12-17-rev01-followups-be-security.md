# Security review: rev01-followups (BE, tasks T5 to T8)

Date: 2026-12-17 · Reviewer: claude:claude-sonnet-5-5 (the builder, self-review of position BE) · Base: `ff521cc`, commits T5 to T8 (`9e501c5`, `93d34fc`, `5f29a7b`, `6e9fc2e`).

Scope: apps/api (`config/env.ts` NODE_ENV; `ticket/internal/attachment.shared.ts` and the file delete in `reply/reply.service.ts`; history `created_at` in `ticket.service.ts`, `reply.service.ts`, `work.service.ts`, `ticket-waiting.service.ts`; index migration `ticket_status_updated_index`)
Skill: backend-security-review
Findings: none of severity high or medium; three low notes F1 to F3 (accepted, see Findings)
Remediation: none needed for the notes
Re-review: the checklist and the walk below were run on the final diff `git diff ff521cc..HEAD -- apps/api`; the `bun run check:security` output is in the Scan section

Status: PASS

## Routes reviewed

No route is new and no gate changed. The file delete route keeps its S2 Requester gate and the own-ticket lock. The create, reply, and work post routes keep their gates; only the data of the attachment row changed.

## Business rules and tests (L007)

| Rule | Test |
|---|---|
| auth BR11, AC7 | `lib/env.defaults.test.ts` (child process: no NODE_ENV stops the start and names it; `development` starts) |
| automation BR25, AC37 | `ticket/clock-default.offset.test.ts` (history row time, first-response card, calendar bar start, N4 old row), run by `clock-default.test.ts` |
| reply BR31, AC68 | `ticket.create.files.service.test.ts`, `reply.post.service.test.ts`, `work.text.service.test.ts`, `attachment.delete.service.test.ts`, `migration/ticket-attachment-uploader.migration.test.ts` |
| ticket data note (index) | `migration/` index test (ARC, T8) |

## Findings

- **F1 (low, accepted, S01):** `deleteAttachment` now matches `uploader_id = caller` and no longer the derived rule (reply sender, or any requester for a create file). The ticket is still the caller's (own-ticket lock). Another uploader's file gives the same 404 as a missing file (no existence leak). Disposition: accepted; this is the intended BR31 behavior, tested in AC68. The migration backfill gave old rows the derived value, so no old file lost its owner.
- **F2 (low, accepted, S02):** `NODE_ENV` has no default. A deployment with no value now stops at the start (fail closed). `development` stays a deliberate choice. Disposition: accepted; this is the goal of BR11. Risk: an operator with no value sees a start error. The error names `NODE_ENV`. The entry points were run without it and all stopped.
- **F3 (low, accepted, S25):** history rows now carry the business clock. Under `TEST_CLOCK_AT` (allowed only at stage `test` or `local`, ADR 0021) the audit time of a new row differs from the real time. In production the offset is 0. Rows written before keep the real clock (N4). `deleteReply` keeps `deleted_at` on the real clock. Disposition: accepted by ADR 0021 amendment and AC37.

No finding of severity high or medium.

## Remediation

None needed. During the build, the test fixtures (`insertAttachment`, `setup.reset.test.ts`) needed an uploader because the column is now required. This follows the schema change and does not weaken a test.

## Re-review

Checklist walk on the final diff:

- Authorization (S01, S05): no route added or regated. The delete check is stricter and still scoped by the locked own ticket (IDOR: another person's file and a missing file give the same 404).
- SQL (D04, D09): no raw SQL added. The `createMany` of the waiting job still sits in one transaction with no `await` in a loop. `created_at: now` is a bound value. The migration adds one `CREATE INDEX` and no `DROP`.
- Input (S19): no input path changed. The uploader value comes from the session person, never from the request body.
- Data exposure and logs (S03, S26): the new column is not in `ATTACHMENT_SELECT` or any response. No new log line. The start error for a missing `NODE_ENV` prints the variable name only.
- Configuration: only the `NODE_ENV` default is removed. The origin guard and CORS code are unchanged, so a production server cannot fall back to the development branch by accident. No dependency change; `bun audit` is not needed.
- Fraud and integrity: the uploader is set in the same transaction as the post (`attachmentRows`). The FK uses `RESTRICT`. Idempotency, locks, and races are untouched.
- Resource limits: the new index `(status, updated_at)` adds a small write cost to `tickets` updates. Disposition: accepted, measured in T8 (page query 5.689 ms to 0.076 ms).
- T9b (`config/env.ts`, `lib/validator.ts`, `holiday.service.ts`): imports only, no behavior change.

### Abuse-case walk (changed paths)

| Path | 1 tamper | 2 repeat | 3 low-priv | 4 other scope | 5 amount | 6 posted | 7 file/CSV |
|---|---|---|---|---|---|---|---|
| file delete | ok: the uploader comes from the stored row | ok: guarded `updateMany` (`deleted_at IS NULL`) | ok: unchanged gate | ok: 404 for another uploader and another ticket | n/a | ok: validator `remove` still runs | ok: a deleted file has no name |
| create, reply, work post (file part) | ok: uploader is the session person | ok: unchanged | ok: unchanged | ok: unchanged | ok: unchanged limits | n/a | ok: unchanged checks |
| history rows | ok: time comes from the server clock | n/a | n/a | n/a | n/a | n/a | n/a |

### Coverage (owasp.md)

- Idempotency: not found. No effect path changed.
- Race conditions: not found. The delete keeps its lock and guarded update.
- N+1: not found. No query changed.
- A01 / API1 / API5: not found beyond F1 (stricter).
- A02 Misconfiguration / API8: F2 (fail closed).
- A03 Supply chain: n/a. No dependency changed.
- A04 Cryptographic failures: n/a. No token or key code changed.
- A05 Injection: not found. No raw SQL built from input.

## Scan

`bun run check:security -- --base "$(git merge-base origin/main HEAD)" --head HEAD` (base `a781edf`):

```
security-quality: PASS (32 changed files, 1 security scope(s))
```

Before the `Status: PASS` line existed, the first run failed with `EVIDENCE Evidence must contain exact Status: PASS`. The line was added after every finding had its disposition.

After T9b: `security-quality: PASS (37 changed files, 2 security scope(s))`.
