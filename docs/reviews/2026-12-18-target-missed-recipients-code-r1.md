# Review: target-missed-recipients, CODE, round 1

Date: 2026-12-18 · Branch: `bugfix/target-missed-recipients` · Reviewer: codex:gpt-6-luna, effort medium, read-only · Commit reviewed: ba4480c
Binding rows (L199): notification README BR5, BR7, BR8, AC15, AC16, AC26, AC42, AC43, Q11; dashboard README AC27; notification flow.md → Target job; ADR 0020 decision 3.

Verdict: CHANGES REQUESTED (2 findings)

| # | Severity | Finding | Decision |
|---|---|---|---|
| 1 | Major | The `NOT EXISTS` guard reads the statement snapshot. Two runs at the same moment, with a change of the IT Admin set between them, could write a person who became an admin after the first run. AC26 uses a stable set of persons. | Rejected as a defect, accepted as a note. The worker takes the Redis `SET NX` lock before every run (`target-missed.worker.ts:20`, `target-missed.queue.ts:40`), so runs do not overlap. Only a direct service call, as in AC26, or a lock that expired after 300 s (the job takes milliseconds) can overlap. A database guarantee needs a column or a table, which D1 does not need. The service comment and `flow.md` → Target job now say the guard relies on the lock. |
| 2 | Major | The guard reads existing rows as the mark of the first run. The retention job deletes notifications after 90 days. A ticket that is still late then gets the current IT Admin set again. | Accepted as a documented limit, not fixed here. The plan already named it. A persistent mark needs a column or a table (a schema change, so `Outcome: checkpoint` for this task). It is a case of a target that stays late for more than 90 days. The behavior before the fix was the same. The limit is in `flow.md` → Target job and in the service comment. Reported as a follow-up for the user. |

Reviewer notes: the assignee branch still works when the assignee is also an IT Admin (BR3 test). The first run with no rows and the new target are covered. AC42 and AC43 assert the result and delete their persons in `finally`. The doc cells match the normal code behavior.
