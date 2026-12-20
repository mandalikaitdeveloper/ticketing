# Review: github-owner-refs — DESIGN r1

Reviewed commit: `a3eeba7c` (diff `origin/dev..a3eeba7c`) · Reviewer: Codex CLI 0.170.0, model `gpt-6-luna`, effort `medium`, `codex exec -s read-only` (new session, Orca account `33db3dbb`)
Author: Claude Code (`claude-opus-5-5`) · Prompt: `/tmp/github-owner-refs/r1.codex.spec.txt` · Host evidence: `/tmp/github-owner-refs/gh-api-evidence.txt`

## Reviewer reply (verbatim)

Verdict: APPROVED  
Summary: [Certain] Policy claims match supplied host evidence and review context. Milestone URLs keep original titles and numbers; live old-owner references appear only in intentional move note.

Findings:
- id: F1
  severity: low
  rule: -
  path: docs/plans/2026-12-21-github-owner-refs.md:25
  evidence: T1 says `git grep ... -- POLICY.md docs/prd docs/modules` “prints nothing,” but POLICY.md:39 intentionally contains `mikaeladityan/ticketing`; ledger at line 47 correctly records that remaining match.
  fix: Update verification expectation to allow the intentional POLICY.md:39 match.

Coverage: AGENTS.md writing standard and workflow; docs/conventions/writing-standard.md; plan mini; full supplied diff; host API evidence; POLICY.md lines 1–80; live old-owner reference search; branch protection, ruleset, and manual merge references in POLICY.md, AGENTS.md, docs/ai-development-flow.md, and branch-finish skill.

Limitations: Did not run tests or gates, per instruction. Did not access GitHub; treated supplied host evidence as authoritative.

## Dispositions (author)

- F1 accepted: the T1 Verification cell now expects one match, the move note at `POLICY.md:39`. The fix changes the plan, so round 2 reviews that delta.

## Candidate lessons

- The first launch failed: the session's `CODEX_HOME` still named the old Orca Codex account after the account switch (`refresh token was already used`). The author ran `codex login status` and a smoke run on the new account before the review. No rule change: the reviewer start already needs a working CLI.
