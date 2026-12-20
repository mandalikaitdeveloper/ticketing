# L216 — Keep the sign-off line bare

Date: 2026-12-21 · Area: process · Source: execution · Status: active
Keywords: sign-off, Result, team:queue, qa-passed, QA report, end stop

## Symptom

`bun run team:queue --mine` listed the target-start and multi-assignee rows under QA as waiting. Both QA reports already said `Result: PASS` with a sign-off, and both PRs were merged.

## Cause

`qaPassedWithSignOff` (`scripts/team-queue.ts`) accepts only `Sign-off: <name>, <YYYY-MM-DD>` with nothing after the date. Both reports ended the line with `, pending the user's end stop`. The row stayed `qa` instead of `qa-passed`. A session also proposed to write `implemented` into the PRD by hand, which the Status values forbid before a release.

## Rule

End the QA report Result line with Sign-off: <name>, <YYYY-MM-DD> and no text after the date.

## Guard

`docs/qa/README.md` → Findings and result, the QA sign-off line (L216). Put the end-stop note in the Sign-off section, not on the `Result:` line.

## Evidence

Branch `docs/ticket-qa-records`: the `Result:` lines of `docs/qa/2026-12-18-ticket-target-start.md` and `docs/qa/2026-12-18-ticket-multi-assignee.md`. After the fix, `bun run team:queue` shows QA 0 waiting and USER 3 waiting (`qa-passed`).
