# Review: ticket-roles-department — DESIGN r2

Reviewed commit: `ec00d70` (delta `1a27e61..ec00d70`) · Reviewer: Codex CLI 0.172.0, model `gpt-6-luna`, effort `low`, `codex exec -s read-only`
Author: Claude Code docs workers (`claude-sonnet-5-5`), orchestrator `claude-opus-5-5` · Prompt: `/tmp/ticket-roles-department/review/design-r2.codex.spec.txt`

## Reviewer reply (verbatim)

Verdict: REVISE  
Summary: **[Certain]** F1–F4 and F6 are resolved. F5 remains open: the proposed FK preserves the person row, but the ticket displays the person’s current name, which can change at a later login.

Findings:
- id: F5
  severity: medium
  rule: -
  path: /Users/mandalika/Documents/Mandalika/ticketing-ticket-roles-department/docs/modules/department/data.md:120
  evidence: AC20 promises that an old ticket still shows S1’s name after S1 loses the IT Staff key. The design says tickets store no name copy and display the current `Person.name`; BR4 updates that name at each login. If S1’s name changes after losing the key, the ticket displays the new name, not the name used when the ticket was created.
  fix: Clarify whether AC20 promises the current person name or the name at ticket creation. If it promises the original name, define a ticket name snapshot in S2.

Coverage: F1 fixed; F2 fixed; F3 fixed; F4 fixed; F5 not fixed; F6 fixed. Checked each disposition against the round-2 delta and the module docs, plus the named auth and permission code for transaction flow and `is_system` behavior. No new high-severity findings outside the delta.

Limitations: Read-only review only. Did not run tests, as instructed.
## Dispositions (author)

- F5 accepted and fixed in `a892e94`: BR13 and AC20 say a ticket shows the person's current name (the row is kept, so the name never disappears). ASSUMPTION A6 records this as the orchestrator's reading of the user's Q4 answer; the start bundle shows it. `data.md` keeps "no name copy" and points to A6.

Result: REVISE at `ec00d70`; round 3 checks F5.
