# CODE review r2 (delta) — ticket-fe-takeover

Reviewer: codex (gpt-6-luna, effort medium), read-only. Delta `1a67e36..` the dispatch 1 commits (21 files, L002): one production change in `ticket-edit-dialog.tsx` (the `TYPE_CATEGORY_LOCKED` refusal in the `Alert` component) and the tests that close the open audit rows.

Verdict of the round: CHANGES REQUESTED, one low finding. Fixed; no second round needed (no high or medium finding).

| # | File | Finding | Disposition |
|---|---|---|---|
| 1 | `ticket-queue.test.tsx:113` | The test name says that choosing Baru drops the status, but the test only chooses Ditolak | Accepted. The old case now has an exact name. A new case starts with `status=rejected`, chooses Baru, and expects no `status` in the search. Mutation: `update({ status })` in `queue-filters.tsx` fails the new case; restored, 15 of 15 green. |

The reviewer found no issue in `ticket-edit-dialog.tsx`: the Alert shows only after the 409 code, clears on the next submit, and the generic root error stays for other failures.
