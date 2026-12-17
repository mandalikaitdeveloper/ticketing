# CODE review r1: audit-148-platform (BE)

Date: 2026-12-18 · Reviewer: codex:gpt-6-luna (medium effort, read-only) · Builder: claude:claude-sonnet-5-5 · Base `0b1dc0e`, head `0166296`.
Binding rows: the item rows A04–A11, G14, T06 of issue #148 (see the plan `2026-12-18-audit-148-platform.md`).

Five slices of at most 10 files: S1 activity-log and queues, S2 integration-client, auth, lib, and new tests, S3 to S5 the T06 test edits.

| Slice | Verdict | Findings |
|---|---|---|
| S1 | REVISE | S1-F1 (medium) |
| S2 | APPROVED | none |
| S3 | REVISE | S3-F1 (medium) |
| S4 | REVISE | S4-F1 (medium) |
| S5 | APPROVED | none |

## Dispositions

- **S1-F1 (medium), accepted:** a failed `clean` attempt released the lock while BullMQ retries, so a new request could run beside the retry. Fixed in `c325fa5`: the processor releases the lock only on success, and the worker releases it only after the last failed attempt. Test: `processor.test.ts` → `clean lock across retries (A06)`. RED evidence: before the fix, `expect(await redisClient.get(CLEAN_LOCK_KEY)).toBe("processor-job")` received `null`.
- **S3-F1 and S4-F1 (medium), rejected with evidence:** both say a time bound (`created_at >= fileStart()`) can delete rows of another test file that runs in parallel. The `test` script of `apps/api` is `bun test --serial` (`apps/api/package.json`), so no two files run together (AGENTS.md → Testing policy). The three tables have no owner column, so a time bound is the narrowest filter. The full suite passed: 2842 pass, 0 fail. The first full run (30 failures) showed the real risk: SSO tests that count all rows. That was fixed by scoping their reads to the same bound (`d466989`).
