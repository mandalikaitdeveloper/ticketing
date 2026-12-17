# Review — sa-decisions-rbac-rows (PR #159)

- Author: SA Epheyy (claude-opus-5-5). Merge with main `52b6c74` and review fixes: orchestrator (Claude Opus 5.5).
- Reviewer: codex `gpt-6-luna`, effort medium, read-only, three parallel slices (A: the six conflicted files and the plan; B: auth, category, holiday, it-calendar, notification, rbac; C: ticket).
- Merge resolution: main kept the implemented state (full keys, `implemented` status, links to `navigation.md`); the PR kept the decisions D1 to D4 and the `is_system` home page of `homeFor`.

| Slice | Round | Verdict | Findings | Disposition |
|---|---|---|---|---|
| A | r1 | REVISE | 4 medium, 2 low: department menu key and route, role wording in it-calendar and notification `ui.md`, summary fixture Z | fixed (`13673c6`); the department route is `/department` and implemented |
| B | r1 | REVISE | 1 medium (notification BR5 role), 1 low (rbac BR12 menu condition) | fixed (`13673c6`) |
| C | r1 | REVISE | 1 medium: Balas needs a reply key by scope | fixed (`13673c6`) |
| A | r2 | REVISE | 3 medium: notification active entry, it-calendar "any role" cells, department `/me` row | fixed (`990a991`) |
| B | r2 | REVISE | 1 medium: notification BR16 and AC35 by role | fixed (`990a991`) |
| C | r2 | APPROVED | none | – |
| A | r3 | REVISE | 5 medium: short keys without the `ticketing:` prefix | fixed (`42446bd`) |
| B | r3 | APPROVED | none | – |
| C | r3 | REVISE | 1 medium: use short keys in the Balas cell | rejected: the registry key is `ticketing:ticket:reply-own` (`packages/shared/src/rbac/permissions.ts:12`); slice A asked for full keys |
| A | r4 | REVISE | 2 medium: Dashboard row is the D4 target; it-calendar short keys | F1 fixed (`386196c`); F2 rejected: only full keys remain (line 140) |
| A | r5 | REVISE | 1 medium: Dashboard permission cell wider than D4 | fixed in the next commit; review cap reached, the orchestrator confirmed the cell against `rbac/ui.md:48` |

Out of scope, recorded in the plan as an SA follow-up: about 240 lines of role wording on lines that this PR does not edit. A note under the status line of each affected module file says to read "role" as "the keys that the person holds".
