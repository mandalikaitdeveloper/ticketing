# Review: int-overflow-500, CODE review, round 1

Date: 2026-12-18 · Branch: `bugfix/int-overflow-500` · Reviewer: codex:gpt-6-luna, effort medium, read-only · Commit reviewed: `85fb45d` (7 code files, one slice)
Binding rows (L199): ticket README BR12 and AC22; notification README BR18 and AC37; notification `api.md` line 55; it-calendar README AC28 and `api.md` Query rules.

Verdict: APPROVED, 0 findings

Reviewer notes: every out-of-range guard runs before a ticket or notification query, including the lock reads, the reply fast paths, and the pre-lock priority read. The guard does not change the order of the 403, 404, and 422 checks for an in-range value. The clamp `Math.min(up_to_id, MAX_PG_INT)` keeps AC30 and the 200 answer. The helper adds no `src/lib/` to `src/modules/` import. The route test table sends valid bodies and asserts the code of each route.
