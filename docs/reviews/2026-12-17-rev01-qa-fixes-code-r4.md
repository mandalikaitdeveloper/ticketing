# CODE review r4: bugfix/rev01-qa-fixes (delta, continuation 3)

Reviewer: codex:gpt-6-luna, effort medium, `codex exec -s read-only`, new session. Reviewed commit: `97ffac1` (delta `cd01be1..97ffac1`). Stage: CODE. Builder: claude:sonnet-5-5.
Verdict: CHANGES_REQUESTED (0 high, 0 medium, 2 low). Both accepted and fixed in the commit after `97ffac1`.

The reviewer confirmed: the fix is at the root cause, the 404 lookup runs first, the 409 matches `deleteReply`, the kind check runs under the ticket lock, the RED test reproduces the symptom (200 against 409), and "no DB guard" is sound (a CHECK cannot see the reply row; a trigger is needed).

| ID | Severity | Finding | Disposition |
|---|---|---|---|
| R4-1 | low | The route test does not prove that a repeat delete (AC50) adds no version, no history row, and no object delete | Accepted. The "plain reply file" case now repeats the delete and asserts version, `attachment_deleted` count, and `fake.deletes` |
| R4-2 | low | The security Coverage text names `lockTicketForAdmin` only, and says A06 "not found" | Accepted. Coverage names `lockOwnTicket` for this action; A06 and A08 state the fixed gap |

## Lesson candidates

- A rule that names a delete for a reply ("BR17: plain reply and its files") needs a test for each delete route of the same item set. `deleteReply` had the kind check; `deleteAttachment` did not, and no test crossed the two.
