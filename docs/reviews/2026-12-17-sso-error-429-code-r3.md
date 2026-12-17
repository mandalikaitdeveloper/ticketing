# CODE review r3: sso-error-429-erp-label

Reviewed commit: e65cb38 · Reviewer: codex CLI, model gpt-6-luna, effort medium, read-only · Round: 3 of 5 (delta `a4ff0ab..e65cb38`)
Previous rounds: [r1](2026-12-17-sso-error-429-code-r1.md), [r2](2026-12-17-sso-error-429-code-r2.md). Scope: the fixes for the independent self-check F1–F4 (test and docs only; no production source changed).

## Attempt 1 (BLOCKED, unread)

The reviewer looked for `auth.labels.ts` under `apps/api/src/features/` (a path it built itself) and answered BLOCKED. The file lives in `apps/web/src/features/auth/`. The author side caused it: the spec used a relative path. The round counts as unread.

## Attempt 2 (spec with absolute paths and the label text)

Verdict: APPROVED
Summary: F1–F4 are fixed in the delta. The block test covers login and callback after the block is active, and the docs match the route and the label.

Findings: none.

Coverage: the delta `a4ff0ab..e65cb38`; the plan and bug record; the self-check F1–F4; the r1 and r2 records; the SSO tests; the route and the limiter; the frontend label; auth README and ui.md; PRD §3.4. The PRD change touches only the C8 summary sentence and the C8 row.
Limitations: it ran no tests or gates; it judged the test by reading the code and the author evidence.

## Author evidence for the delta

- New tests pass: `bun run --cwd apps/api test src/test/auth/sso` exit 0.
- Non-vacuous: a mutant that swaps `navigationLimit` for the plain `ipLimit` fails all four redirect tests (`/tmp/frm-wave1/sso/f2-mutant.log`).
- The first run of the block tests passed, because the wrapper already handled the block branch (`RATE_LIMIT_BLOCKED` is also an `AppError` 429). So the tests close a coverage gap and do not fix a defect.
- `apps/api gate` exit 0 after `bunx prisma generate` (the client was stale after the merge of `main`).

## Disposition

No finding. The loop ends at `APPROVED`. Candidate lesson: a review spec names every file by absolute path (the reviewer builds a wrong path from a relative one).
