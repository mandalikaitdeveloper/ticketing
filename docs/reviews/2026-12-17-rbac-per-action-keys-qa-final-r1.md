# QA final review: rbac-per-action-keys, round 1

Date: 2026-12-17 · Reviewer: codex:gpt-6-luna (CLI Codex, effort medium, `codex exec -s read-only`; roster of the plan Execution Context) · Builder and QA author: claude:claude-sonnet-5-5
Commit reviewed: f51e0dc (code identical to 67e3659; the commit adds only the QA report) · Stage: CODE, QA final review (`.agents/prompt-review.md` → Team mode)

Verdict: BLOCKED (treated as unread; no finding of this round is a code or report finding)

Reviewer reply (translated from Indonesian, shortened):

- Summary: the reviewer could not finish. The sandbox is read-only, and the spec told it to use "file-view tools only". Codex has no such tool, only a shell. It read `AGENTS.md` and `CLAUDE.md` and stopped.
- F1 (high, `-`): only `AGENTS.md` and `CLAUDE.md` were read. The module docs, plan, diff, code, QA report, and review records were not read. Fix asked: give a read path.
- Coverage: `AGENTS.md`, `CLAUDE.md`. Limitations: every other check was not done.

## Disposition

F1: accepted as a spec defect on the author side (`.agents/prompt-review.md` rule 2 names "file-view tools" for the Claude Code and AGY reviewers; Codex reads through read-only shell commands). Fix: the spec of round 2 allows `sed -n`, `cat`, `rg`, `ls`, and `wc -l`, and still forbids `git`, tests, and any write. No code and no report change. Round 2 follows with the same commit.

Candidate lesson (for `lessons-learned`, not written here because QA writes no lesson file): a review spec copied from the Claude Code reviewer row ("file-view tools only") blocks a Codex reviewer. State the read commands per CLI in the spec.
