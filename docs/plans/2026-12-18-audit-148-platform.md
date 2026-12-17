# Plan mini — audit #148, platform items (T2)

Branch: `bugfix/audit-148-platform`. Tier: Bug (plan mini). Position: BE. Base: `main` 0b1dc0e.
Issue: #148 (items A04, A05, A06, A07, A08, A10, A11 part, G14, T06 part). A15 is not a code change.

## Approval

On 2026-12-18 the user said "selesaikan semuanya hingga merge" and "jangan ada konfirmasi karena saya
afk". That is the Plan stop approval. Mode 1 (Full execution).

## Orchestrator decisions under the user's AFK instruction (2026-12-18), reversible

1. A05: `enqueueClean` in the service releases the lock only when `queue.add` fails. The `logActivity`
   call stays in the controller after the service returns. A `logActivity` failure no longer releases
   the lock of a job that is already queued (rule 3: smallest change that meets the backend-jobs rule).
2. A06: `attempts: 3` + exponential backoff (60 000 ms) on `wipe`, the `retry` scheduler, and `clean`.
   The same delay as the neighbor schedulers. No other job option changes.
3. A07: `concurrency: 1`, `lockDuration: 600_000` as the issue says.
4. A08: `void` stays where the call is intentionally fire-and-forget, with a reason comment. Errors are
   logged with `logger.error`.
5. A10: `select` + `mapResponse`; `orderBy` gets the unique tie-break. The wire shape does not change.
6. T06: scope each `deleteMany` in a test file to the rows of that file. `src/test/setup.ts`
   (`resetDatabase`) stays global by design: it is the suite reset.

## Tasks

| # | Item | Skill | Verification |
|---|---|---|---|
| 1 | A04 tests | backend-testing | `bun test --serial` of the two route test files |
| 2 | A05 + A10 + A06 (clean) | backend-jobs, backend-endpoint | activity-log tests |
| 3 | A06 (wipe, retry) + A07 + A08 | backend-jobs | processor / queue tests |
| 4 | A11 tests (setStatus 404, Refresh token expired, me.service) | backend-testing | new service tests |
| 5 | G14 JSDoc + English comments | backend-dev-flow | gate |
| 6 | T06 scoped deletes | backend-testing | affected test files, then full suite |

7. Review fix: a retried `clean` job keeps its lock until the last attempt (code review r1, `c325fa5`).

## Item ledger

| Item | Result | Commit |
|---|---|---|
| A04 | done | `e03d97e` |
| A05 | done | `fd12302` |
| A06 | done (clean, wipe, retry scheduler; lock fix) | `fd12302`, `0125faa`, `c325fa5` |
| A07 | done | `0125faa` |
| A08 | done | `0125faa` |
| A10 | done | `fd12302` |
| A11 (setStatus 404) | done | `fd12302` |
| A11 (auth refresh expired, me.service) | done | `516573e` |
| G14 | done | `db80776` |
| T06 (storageCleanup, ssoSession, loggingActivity) | done | `872b64e`, `d466989` |
| A15 | not a code change (T4 records the OIDC exception) | none |
