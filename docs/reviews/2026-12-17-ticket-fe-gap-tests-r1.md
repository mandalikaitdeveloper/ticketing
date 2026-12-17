# FE gap tests for the QA report (dispatch 16)

Source: `docs/qa/2026-12-17-ticket-fe-takeover.md` on branch `qa/ticket-fe-report` (copy at `/tmp/rbac/fe-int/qa-report.md`), Gaps table and findings Q1 to Q3. Base `fa4be3d`. Branch `feature/ticket-fe`.
Author: Claude Code (Sonnet 5.5), FE position. Three subagents wrote the low-gap files (one owner per file, L195, L196); I wrote Q1 and Q2 and the AC59 fix. Reviewer: Codex CLI `gpt-6-luna`, effort medium, read-only.

## AC id → test file › title

All paths are under `apps/web/src/test/`. Each title starts with the AC id.

| AC | Test file › title | Result |
|---|---|---|
| ticket AC57 (Q1) | `ticket/ticket-discard-dialog.test.tsx` › AC57: Batal with typed text asks 'Buang isian tiket?' and Buang drops the text and lands on the ticket list | pass; real router and real `useBlocker` |
| ticket AC57 (Q1) | same › AC57: a menu link with typed text asks the same question and Buang lands on the linked page | pass |
| ticket AC57 | same › AC57: with no typed text, Batal leaves at once and no question shows | pass |
| ticket AC58 (Q1) | same › AC58: Batal in the dialog closes it, keeps the create page, and keeps the typed text | pass |
| assignment AC63 (Q2) | `ticket/ticket-reject-reason.test.tsx` › AC63: the reason `<script>alert(1)</script>` / `<img src=x onerror=alert(1)>` / markup with a link shows as typed text and no element or script is made from it | pass (3 cases) |
| assignment AC30 | same › AC30: Rina reads the reason 'Duplikat TKT-40' of the rejected ticket in the detail | pass |
| assignment AC67 | same › AC67: an assigned ticket with no allowed action shows no cancel action to Rina; AC67: after the rejection with a reason Rina reads the reason and still has no cancel action | pass (2) |
| ticket AC38 | `ticket/gaps/ticket-create-gaps.test.tsx` › AC38: a title that was typed and not sent is gone after the page loads again, and nothing is stored | pass |
| ticket AC55 | same › AC55: the create form shows the warning about passwords in the description; AC55: the edit form shows the warning about passwords in the description | pass (2) |
| assignment AC21 | `ticket/gaps/assignment-gaps.test.tsx` › AC21: for a project ticket no target is suggested, and a send without a target is blocked | pass |
| assignment AC40 | same › AC40: changing priority and target together saves both, raises the version, and the history shows the old and the new values | pass |
| assignment AC43 | same › AC43: changing only the priority of a new ticket with an assignee sends no reassign and the history holds old and new | pass |
| assignment AC51 | same › AC51: after A1 assigns, one new history row names A1, the time, the staff, the priority, and the target | pass |
| assignment AC59 | same › AC59: the detail shows Tinggi and 'Senin, 11 Jan 2027, 18.00', and Rina has no control to change them; `ticket/gaps/ticket-list-target-gaps.test.tsx` › AC59: the list shows Tinggi and 'Senin, 11 Jan 2027, 18.00' for an assigned ticket, with no control to change them | pass after the fix below |
| work AC6 | `ticket/gaps/work-gaps.test.tsx` › AC6: Riwayat keeps the server order, T-9 closed on Tuesday above T-5 closed on Monday | pass |
| work AC29 | same › AC29: Rina replies on an in_progress ticket, the post is sent and the status stays in_progress; AC29: a reply on a resolved ticket is refused with 409, the message shows and the detail reloads | pass (2), FE half |
| work AC37 | same › AC37: the thread of 5 entries shows kind, sender name, and role in time order to Rina, S1, and A1 | pass; distinct times 10.00 to 10.20 asserted |
| reply AC5 | `ticket/gaps/reply-gaps.test.tsx` › AC5: a text of 2000 characters is sent, and 2000 plus 2 spaces is sent trimmed to 2000; AC5: a text of 2001 characters shows the shared message and sends nothing | pass (2) |
| reply AC12 | same › AC12: two replies of Rina show the sender name and the role label on each row | pass |
| reply AC42 | same › AC42: a reply posted at 2026-12-16 03:00 UTC shows 10.00 (Asia/Jakarta) | pass |
| reply AC60 | same › AC60: Buka on foto.png opens a dialog with the name and the image from the link, and no address in the text | pass |
| reply AC61 | same › AC61: Tutup closes the dialog, the thread stays, and no request is sent | pass |
| summary AC15 | `ticket/gaps/summary-dashboard-gaps.test.tsx` › AC15: with no ticket, Jumlah per Status shows 7 rows of 0 and Total 0, with no NaN bar | pass |
| dashboard AC25 | same › AC25 (nearest reachable case): when every S7 summary service fails, the three S12 tiles still show their data | pass, **partial**: see below |
| department AC18 | `department/department-columns-gaps.test.tsx` › AC18: each row shows the slug and the display name only, with no head or backup column | pass |
| auth AC8 | `auth/sso-rate-limit-gaps.test.tsx` › AC8: /auth/sso-error with no reason (rate-limited login or callback) shows the generic text | pass, FE half |

## Defect found by a gap test: AC59

The AC row says Rina sees "Senin, 11 Jan 2027, 18.00". The list and the detail wrote the target with `ParseDate` ("11 Jan 2027, 18.00", no weekday). The agent that wrote the test kept it out of the suite while it failed. I wrote the full test for the detail and the list; both failed on an assertion (text not found). Fix (`c10912b`): `ticket-detail-page.tsx` and `table/columns.tsx` use `formatWaitMoment`, the helper that already writes the weekday for the close wait text. The queue and the worklist (staff screens) keep `ParseDate`: AC59 names Rina's screens only.

## Honest limits

- **AC25 is not reachable as written.** The AC row says the page shows the three S12 cards without S7. S7 is merged and the page always renders four S7 cards, so the "S7 absent" state does not exist in this build. The test covers the nearest case (all four S7 services fail; the three S12 tiles keep their data). QA should treat AC25 as N/A in this build.
- **FE half only.** AC8, AC21, AC29, AC30, AC37, AC40, AC43, AC51, AC63, AC67 and the reply ACs mock the service modules. Each file starts with a `Scope:` comment that names the API half and its BE evidence file. The 302 and `Retry-After` of AC8, the 422 of AC21, version +1 (AC40, AC43), and the 409 of AC29 are not tested here.
- **AC8** starts from the real `validateSearch` of the route and renders the real page. A render through the full router fails in jsdom: the root route mounts devtools.
- **AC5** types 2001 characters with `fireEvent.change`, which skips the textarea `maxLength`; it proves the shared message, not the browser limit.
- **Q3** (the 21 low gaps) is closed by this record, except AC25 as above.

## Sensitivity (L009)

I broke the code once for each of my tests and the tests failed on an assertion: `DiscardDialog` `onKeep` replaced by `onDiscard` (AC58 failed); the reject reason rendered with `dangerouslySetInnerHTML` (the 3 AC63 cases failed). Both were reverted (`git diff` was empty for the source files). The agents changed one expectation per test and saw it fail.

## Review

| Slice | Files | Round 1 | Round 2 |
|---|---|---|---|
| S1 | `ticket-discard-dialog.test.tsx`, `ticket-reject-reason.test.tsx` | REVISE (3 medium: say that the test proves the FE half) | – |
| S2 | `ticket-create-gaps`, `assignment-gaps`, `ticket-list-target-gaps`, plus the AC59 source change | REVISE (4 medium: same) | – |
| S3 | `work-gaps`, `reply-gaps` | REVISE (8 medium: 7 say "FE half"; 1 real: AC37 used identical times) | – |
| S4 | `summary-dashboard-gaps`, `department-columns-gaps`, `sso-rate-limit-gaps` | REVISE (2 medium) | – |
| delta | the fixes of rounds 1 | – | REVISE (1 medium: AC25 checked the data of one tile only) |

Dispositions:

- **Scope statements (S1-F1 to F3, S2-F1 to F4, S3-F1 to F3 and F5 to F8, S4-F2): accepted.** A `Scope:` comment names the FE half and the BE evidence at the top of each file. The AC id prefix of every title stays, because QA cites it.
- **S3-F4 (AC37 identical times): accepted.** Entries now have the times 10.00 to 10.20 and the test asserts the time per row.
- **S4-F1 (AC25 mocked the feature hooks): accepted.** The summary and dashboard service modules are mocked and the real hooks run.
- **S4-F2 (run AC8 through the full router): rejected.** The root route mounts devtools that throw in jsdom; the comment in the file says so.
- **Round 2 F1 (AC25 asserted one tile): accepted.** The test asserts the late count, the workload summary ("3 tiket terbuka", "1 Staf IT"), and the first-response average. The workload names sit in a table that this card does not show in its tile, so I used the summary text.
- **Round 3 was not run.** The round 2 fix is a test assertion that passes; the cap is 5 rounds.

## Candidate lessons

- A gap test for an AC that names a format ("Senin, 11 Jan 2027, 18.00") can find a defect that every earlier test missed, because the earlier tests asserted a loose pattern. Assert the AC text, not a pattern.
- An AC that depends on a state the build no longer has (S12 without S7) needs an N/A mark in the QA report, not a test that renders something nearby.
- State the FE half in the file header whenever the service is mocked: a reviewer then stops asking for the API proof.
