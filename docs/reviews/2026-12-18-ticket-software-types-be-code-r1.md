# Review: ticket software types — CODE be r1

Reviewer: codex:gpt-6-luna, effort medium, `codex exec -s read-only`. Reviewed commit: 2a2d784 (diff 575e824..2a2d784, apps/api, packages/shared, docs).

Verdict: BLOCKED. The reviewer stopped after 37k tokens; it read only the start of the diff (the prompt named 13 files, the rule catalog, and the OWASP list).

## Disposition

Treated as unread (`.agents/prompt-review.md` rule 8). Cause on the author side: the slice was larger than 10 files. The next round splits the branch into three slices (migration, backend, frontend) of at most 10 files each, at commit e8e64ee.

Candidate lessons: none new; rule 8 of the review prompt already names the slice limit.
