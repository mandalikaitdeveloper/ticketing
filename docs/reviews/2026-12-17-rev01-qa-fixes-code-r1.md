# CODE review r1: bugfix/rev01-qa-fixes

Reviewer: codex:gpt-6-luna, effort medium, `codex exec -s read-only`, new session. Reviewed commit: `53c41a5` (base `15f8245`). Stage: CODE. Builder: claude:sonnet-5-5.
Verdict: CHANGES_REQUESTED (0 high, 3 medium, 2 low). All five are about the plan text and the evidence, none about the code. All accepted; fixed in the commit after `53c41a5`.

## RED evidence of Q1 (for F2)

Command: `bun run --cwd apps/api test src/test/ticket/ticket.route.test.ts -t "first reclassify"`, before the fix (commit `15f8245` source, new test only). Output:

```text
951 |         expect(answer.type_category_locked).toBe(true);
error: expect(received).toBe(expected)
Expected: true
Received: false
(fail) POST /api/app/tickets/:number/change-type > AC65, BR33: the answer of the first reclassify already holds type_category_locked true, as the next read does (Q1)
 0 pass / 1 fail
```

The WB8 test failed before its guard with the same kind of output (the call wrote a row, no throw): `7 pass, 1 fail`.

## Findings and dispositions

| ID | Severity | Finding | Disposition |
|---|---|---|---|
| F1 | medium | The plan does not show that every mutation answer was audited | Accepted. `## Design` of the plan now holds the audit of every history writer and a table of the three actions that write a history-derived row |
| F2 | medium | RED output is in `/tmp`, not readable by the reviewer | Accepted. The RED excerpt is in this record |
| F3 | low | The plan does not say which AC33 branch each Q2 test proves | Accepted. The plan Design names sentence 3 (test a) and the trim (test b) |
| F4 | low | The diff does not show that no caller sends `priority_dropped` | Accepted. The plan Design lists the callers (10 call sites, none sends the type; the waiting job uses `createMany`) |
| F5 | medium | The security scope of the 8 files is unclear | Accepted. The security record states the 5 API files and the 3 docs files |

The reviewer said it could not open `work.service.ts`, `ticket-waiting.service.ts`, and the QA report. They are outside the diff; the builder read them and quotes them in the plan.

## Lesson candidates

- A Bug plan mini states the audit of sibling cases as a table, not as one sentence. A reviewer reads the plan, not the builder's session.
