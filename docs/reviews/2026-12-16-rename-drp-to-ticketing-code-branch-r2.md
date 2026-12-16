# Review: rename-drp-to-ticketing — CODE branch r2 (delta)

Reviewed commit: `c8511f3` (delta `39ec187..c8511f3`) · Reviewer: AGY CLI 1.5.28, model `gemini-4-neon-high`, effort `high`, `agy --mode plan --sandbox`
Author: Claude Code (`claude-opus-5-5`) · Prompt: `/tmp/rename-drp-to-ticketing/code-branch/r2.spec.txt` (template `/tmp/rename-drp-to-ticketing/code-r2-template.txt`)

## Reviewer reply (verbatim)

Verdict: REVISE
Summary: [Certain] All 21 deduplicated round-1 findings (S1-F1..F7, S2-F1..F9, S3-F1..F7) are fixed as dispositioned in `c8511f3`. One medium regression was introduced by the S1-F5 rewrite in `apps/api/scripts/sync-postman.ts`, which split the N8 origin phrase `DRP foundation` across lines 5 and 6 and breaks the line-based AC1/N8 scan, plus one low finding-count typo in the new `review CODE branch r1` ledger row.

Findings:
- id: F1
  severity: medium
  rule: AC1 / N8
  path: /Users/mandalika/Documents/Mandalika/ticketing/apps/api/scripts/sync-postman.ts:5-6
  evidence: "The S1-F5 comment rewrite wrapped `DRP foundation` across two lines: line 5 ends with `There is no default UID: the default of the DRP` and line 6 starts with `foundation pointed at its own collection (ADR 0011, plan AC10).`. Plan N8 (`/Users/mandalika/Documents/Mandalika/ticketing/docs/plans/2026-12-16-rename-drp-to-ticketing.md:138-148`) runs line-based `git grep -n -i drp` excluding only N8(a)/(b) paths (`sync-postman.ts` is not excluded; only `sync-postman.test.ts` is) and filters out lines matching `DRP foundation`. Because line 5 contains `DRP` without `foundation` on the same line, the AC1/N8 scan will now fail on `apps/api/scripts/sync-postman.ts:5`."
  fix: "Keep `DRP foundation` on one line, for example: line 5 `// collection named by POSTMAN_COLLECTION_UID. There is no default UID: the default of the` and line 6 `// DRP foundation pointed at its own collection (ADR 0011, plan AC10).`, then re-run the N8 scan."
- id: F2
  severity: low
  rule: Plan ledger / evidence integrity
  path: /Users/mandalika/Documents/Mandalika/ticketing/docs/plans/2026-12-16-rename-drp-to-ticketing.md:226
  evidence: "The newly added `review CODE branch r1` ledger row records `REVISE: 13 medium, 14 low`, whereas `/Users/mandalika/Documents/Mandalika/ticketing/docs/reviews/2026-12-16-rename-drp-to-ticketing-code-branch-r1.md` contains 13 medium and 10 low findings across the three slices (Slice 1: 3 medium, 4 low; Slice 2: 5 medium, 4 low; Slice 3: 5 medium, 2 low; or 12 medium, 9 low unique after deduplicating S2-F3/S3-F1 and S2-F8/S3-F6)."
  fix: "Update `13 medium, 14 low` in `docs/plans/2026-12-16-rename-drp-to-ticketing.md:226` to `13 medium, 10 low` (or `12 medium, 9 low unique`)."
Coverage: Checked all 808 lines of `/tmp/rename-drp-to-ticketing/code-branch/r2.delta.diff`, the full round-1 review and dispositions ([2026-12-16-rename-drp-to-ticketing-code-branch-r1.md](file:///Users/mandalika/Documents/Mandalika/ticketing/docs/reviews/2026-12-16-rename-drp-to-ticketing-code-branch-r1.md)), the full plan and updated ledger ([2026-12-16-rename-drp-to-ticketing.md](file:///Users/mandalika/Documents/Mandalika/ticketing/docs/plans/2026-12-16-rename-drp-to-ticketing.md)), both security evidence files ([be-security.md](file:///Users/mandalika/Documents/Mandalika/ticketing/docs/reviews/2026-12-16-rename-drp-to-ticketing-be-security.md), [fe-security.md](file:///Users/mandalika/Documents/Mandalika/ticketing/docs/reviews/2026-12-16-rename-drp-to-ticketing-fe-security.md)), and cross-checked changed/referenced files at `c8511f3` ([sync-postman.ts](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/api/scripts/sync-postman.ts), [sync-postman.test.ts](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/api/scripts/sync-postman.test.ts), [backend-verify.ts](file:///Users/mandalika/Documents/Mandalika/ticketing/.agents/skills/backend-verify/scripts/backend-verify.ts), [test-environment.ts](file:///Users/mandalika/Documents/Mandalika/ticketing/apps/api/src/test/test-environment.ts), [rbac.md](file:///Users/mandalika/Documents/Mandalika/ticketing/.agents/skills/backend-auth/references/rbac.md), [frontend-auth/SKILL.md](file:///Users/mandalika/Documents/Mandalika/ticketing/.agents/skills/frontend-auth/SKILL.md), [orchestrator/SKILL.md](file:///Users/mandalika/Documents/Mandalika/ticketing/.agents/skills/orchestrator/SKILL.md), [transports.md](file:///Users/mandalika/Documents/Mandalika/ticketing/.agents/skills/orchestrator/references/transports.md), [packages/shared/package.json](file:///Users/mandalika/Documents/Mandalika/ticketing/packages/shared/package.json), [L160](file:///Users/mandalika/Documents/Mandalika/ticketing/docs/lessons/L160-rename-scan-before-review.md), [L161](file:///Users/mandalika/Documents/Mandalika/ticketing/docs/lessons/L161-typecheck-every-ts-task.md)). Round-1 finding status: S1-F1 fixed; S1-F2 fixed; S1-F3 fixed; S1-F4 fixed; S1-F5 fixed (but introduced F1); S1-F6 fixed; S1-F7 fixed; S2-F1 fixed; S2-F2 fixed; S2-F3 fixed; S2-F4 fixed; S2-F5 fixed; S2-F6 fixed; S2-F7 fixed; S2-F8 fixed; S2-F9 fixed; S3-F1 fixed; S3-F2 fixed; S3-F3 fixed; S3-F4 fixed; S3-F5 fixed; S3-F6 fixed; S3-F7 fixed.
Limitations: Read-only review per instructions; no shell commands, N8 `git grep` scan, `git log`, tests, typechecks, or verification gates were executed, relying on static inspection of `r2.delta.diff`, the checked files at `c8511f3`, and the author-reported verification results.

## Dispositions (author)

| Finding | Severity | Disposition | Fix commit |
|---|---|---|---|
| F1 origin phrase split across two lines in `sync-postman.ts` | medium | Accepted: one line; N8 scan rerun prints only the `bun.lock` hash false positive | `589ffcd` |
| F2 ledger finding count | low | Accepted: 13 medium, 10 low (12 and 9 unique) | `589ffcd` |
