# QA final review r7 — confirmation round of the r6 rejections (codex gpt-6-luna, medium, read-only, 2 parallel slices; run by the orchestrator on 9388c8b)

## Slice A

REVISE

| row | holds? | severity | file:line | reason |
|---|---|---|---|---|
| BB13 | Yes | — | [ticket-detail.test.tsx](/Users/mandalika/orca/workspaces/ticketing/qa-fe-report/apps/web/src/test/ticket/ticket-detail.test.tsx:154) | **[Certain]** The cited FE test asserts the exact text in AC30. The row’s PASS is correct. |
| BB118 | No | Medium | [2026-12-17-ticket-fe-takeover.md](/Users/mandalika/orca/workspaces/ticketing/qa-fe-report/docs/qa/2026-12-17-ticket-fe-takeover.md:206) | **[Certain]** AC68 requires Tiket Saya to show T-21, T-22, T-20 in that order, and T-21’s label. The FE test only asserts the label, not the ticket order. The BE test proves the API order. Under the report’s rule, the screen clause remains unproven, so PASS should be PARTIAL. |
| BB124 | Yes | — | [reply.post.service.test.ts](/Users/mandalika/orca/workspaces/ticketing/qa-fe-report/apps/api/src/test/ticket/reply/reply.post.service.test.ts:136) | **[Certain]** AC7 requires a 409 `INVALID_STATUS_TRANSITION` and no reply. The cited BE test asserts both. The row’s PASS is correct. |
| BB125 | Yes | — | [reply-gaps.test.tsx](/Users/mandalika/orca/workspaces/ticketing/qa-fe-report/apps/web/src/test/ticket/gaps/reply-gaps.test.tsx:78) | **[Certain]** AC12 is a screen clause. The cited FE test checks both replies’ sender names and role labels. No API clause needs proof for this row. PASS is correct. |
| BB250 | No | Medium | [2026-12-17-ticket-fe-takeover.md](/Users/mandalika/orca/workspaces/ticketing/qa-fe-report/docs/qa/2026-12-17-ticket-fe-takeover.md:343) | **[Certain]** The BE test proves the API returns the 20 newest notifications in descending order. The FE test receives 20 already ordered items; it does not prove the screen shows them newest first or excludes the five oldest. PASS should be PARTIAL. |
## Slice B

REVISE

| row | holds? | severity | file:line | reason |
|---|---|---|---|---|
| BB10 | No | Medium | [2026-12-17-ticket-fe-takeover.md](/Users/mandalika/orca/workspaces/ticketing/qa-fe-report/docs/qa/2026-12-17-ticket-fe-takeover.md:98) | **[Certain]** The API test proves the 20/5 split and total of 25. The cited browser cases show pages from a 97-ticket list, so they do not prove that the screen shows 20 rows, total 25, and 5 rows on page 2 for the AC scenario. Under the report’s rule, PASS is unsupported; mark PARTIAL and name the missing screen evidence. |
| BB1 | No | Medium | [2026-12-17-ticket-fe-takeover.md](/Users/mandalika/orca/workspaces/ticketing/qa-fe-report/docs/qa/2026-12-17-ticket-fe-takeover.md:89) | **[Likely]** The backend test proves the API result clauses. The cited FE tests cover key retry behavior and list/detail rendering, while the browser summary only says a ticket was created. They do not establish the AC’s specific submitted title, type, category, and description through the screen. PASS therefore lacks proof for the screen clause; mark PARTIAL unless the browser evidence records those inputs. |
| rbac AC5 | Yes | — | [2026-12-17-ticket-fe-takeover.md](/Users/mandalika/orca/workspaces/ticketing/qa-fe-report/docs/qa/2026-12-17-ticket-fe-takeover.md:658) | **[Certain]** AC5 is API-only. The cited route test verifies 201 for the holder of both keys, 404 for Dani with only `reply-own`, and one stored reply. PASS is supported. |
## Disposition

Round r7 re-checked the eight rows that QA rejected in [r6](2026-12-17-ticket-fe-takeover-qa-final-r6.md). Reviewed commit `9388c8b`.

| Row | r7 verdict | Disposition |
|---|---|---|
| BB13 (ticket AC30) | holds | Rejection stands: `ticket-detail.test.tsx:154` asserts the text |
| BB124 (reply AC7) | holds | Rejection stands: the BE test asserts the 409 and no reply |
| BB125 (reply AC12) | holds | Rejection stands: a pure screen AC with its FE test |
| rbac AC5 | holds | Rejection stands: `work.route.test.ts:210` asserts 201, 404, and one stored reply |
| BB118 (work AC68) | overturned | **Accepted.** PARTIAL: the order T-21, T-22, T-20 in Tiket Saya is not shown on the screen |
| BB250 (notification AC32) | overturned | **Accepted.** PARTIAL: the panel order and the exclusion of the five oldest are not shown on the screen |
| BB10 (ticket AC24) | overturned | **Accepted.** PARTIAL: 20 rows, total 25, and 5 rows on page 2 are not shown for this scenario (r2-63 and r2-64 use a 97-ticket list) |
| BB1 (ticket AC1) | overturned | **Accepted.** PARTIAL: the submitted values and the resulting values are not shown on the screen |

QA changes nothing else. The four changes only lower rows, so no new review round runs. After them: BB 147 PASS, 108 PARTIAL, 0 GAP, 1 N/A; WB 21 PASS, 47 PARTIAL, 0 GAP; BE ACs 289 PASS, 28 GAP (all low). No high or medium finding is open; the Result stays PASS.
