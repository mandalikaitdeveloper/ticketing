# CODE review r1 — assignee picker review

- Reviewed commit: `9c7a8201c41b70bb2707bc4c12f807b714b5f3af` (diff `6bf80b8..9c7a820`, which holds `571264a` and the test fixes)
- Reviewer: codex-cli 0.179.0, `gpt-6-luna`, effort `medium`, `codex exec -s read-only`; three slices (backend and contract, frontend source, frontend tests); no `git` (L215)
- First attempt: all three BLOCKED; the prompt asked for full rule catalogs and long files, and the reads were truncated (L004). The rerun gave one bundle per slice: the diff plus line-numbered source.

## Reply, slice be

Verdict: REVISE
Summary: **[Certain]** Endpoint authorization requires `ticket:assign`, and the route table covers 401/403. **[Certain]** The query silently truncates eligible staff at 100, so the picker can omit valid assignees.

Findings:
- id: F1
  severity: medium
  rule: -
  path: apps/api/src/modules/application/ticket/ticket.service.ts:825
  evidence: `take: 100` caps results without pagination or a limit error. When more than 100 people hold `ticket:work`, eligible staff beyond the sorted first 100 cannot be selected through this picker.
  fix: Return all eligible workers or add pagination and ensure the picker can reach every eligible worker.

Coverage: Bundle lines 1–600, read in four requested ranges.
Limitations: **[Certain]** I did not inspect beyond the bundle or verify runtime behavior, per the review constraints. Integrity classes: idempotency and race conditions are n/a because this endpoint only reads; the single Prisma query avoids N+1.
## Reply, slice fe-src

Verdict: REVISE
Summary: [Certain] `unlistedAssignee` is a deliberate fallback: it lets users clear a filter when its assignee is absent from the eligible list. I found one medium issue: the assignee list is capped at 100, so valid filtered staff beyond that page are treated as unlisted.

Findings:
- id: F1
  severity: medium
  rule: -
  path: apps/web/src/features/ticket/components/queue/queue-filters.tsx:27
  evidence: `useTicketStaffOptions` supplies an assignee list, then this check treats any ID missing from that list as unlisted after loading. The directory query uses `take: 100` at `apps/web/src/features/department/person/person.queries.ts:9`; the bundle does not show pagination or a completeness guarantee. An eligible staff member beyond the first 100 therefore gets a “Hapus filter staf IT” control.
  fix: Ensure the picker’s staff data is complete, or distinguish a confirmed ineligible assignee from an ID absent in a partial list before offering to clear the filter.

Coverage: bundle lines 1–600
Limitations: Did not inspect backend behavior, rule catalogs, or broader route and query context. Per instructions, ran no tests or git commands.
## Reply, slice fe-test

Verdict: APPROVED
Summary: [Certain] Bundle dapat dibaca lengkap. Saya tidak menemukan bug atau regresi tingkat medium atau tinggi pada perubahan tes yang ditinjau.

Findings:
- n/a

Coverage: bundle baris 1–600, seluruh rentang yang diminta dibaca.
Limitations: Hanya bundle yang diperiksa. Saya tidak membuka kode di luar bundle, menjalankan git, atau menjalankan tes.
## Dispositions

- be F1 and fe-src F1 (medium, the same cause): the picker lists at most 100 workers. The S1 directory picker has the same cap (`queryTake(100)`), so `571264a` adds no new limit. Accepted by the user on 2026-12-21 as a business rule: the IT team holds fewer than 100 people. Recorded in `docs/modules/ticket/assignment/api.md`. No code change.
- fe-src: the reviewer confirms that `unlistedAssignee` is a deliberate fallback, not a defect.
- fe-test: APPROVED.
- Candidate lesson: none new. L002 and L004 cover the blocked attempt; the bundle per slice repeats the fold review fix of 2026-12-21.
