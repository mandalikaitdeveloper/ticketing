# Plan: fold the 16 active lessons

Date: 2026-12-21 · Branch: `docs/lessons-fold-2026-12-21` (flow §2.0) · Tier: Fast · Job: docs
Modules: `-`

## Brief

- Goal: `lessons.ts check` warns at 16 active lessons (threshold 15). Fold every active lesson into the owner file where the agent meets the mistake (`lessons-learned` → Fold).
- Fold table: approved by the user on 2026-12-21 in the conversation. L182, L201–L210, and L212–L216 fold; none stays active. L216 already has its owner line in `docs/qa/README.md`; L212 keeps its line in `lessons-learned` and gets one in `feature-execute`.
- Change to the approved table: L201 and L202 go into the H02 row of `rules.md`, not a new S27 row. A new S row would change the `S01–S26` range that `backend-security-review` cites (L005).
- Owner files: `POLICY.md`, `.agents/skills/backend-dev-flow/references/rules.md`, `.agents/skills/backend-testing/SKILL.md`, `.agents/skills/backend-database/SKILL.md`, `docs/testing/ci.md`, `.agents/skills/frontend-verify/SKILL.md`, `.agents/skills/feature-execute/SKILL.md`, `.agents/skills/lessons-learned/references/review-lessons.md`, `docs/qa/README.md`.
- Non-goals: other skill text; a rewrite of historical records. The `check` warnings for L171 and L172 stay: the index records why those ids are free.

## Tasks

| # | Track | Owner | Layer | Files | REQUIRED SKILL | Verification | Depends |
|---|---|---|---|---|---|---|---|
| T1 | docs | ARC | lessons | the owner files above, `docs/lessons/README.md`, 16 `git rm` of `docs/lessons/L*.md` | lessons-learned | `lessons.ts check` ok with 0 active; `bun run check:workflow`; `bun run test:scripts`; `git diff --check` | – |
| T2 | docs | ARC | hand-off | – | none (hand-off) | DESIGN review by another model family (flow §2.0); push, PR, `ci-ok` green | T1 |

## Execution Context

- Plan approved: user, 2026-12-21 (fold table answer: "Setuju semua")
- Execution mode: 1
- Transport: inline
- Main executor: claude:claude-opus-5-5 (ARC holder Mikael)
- Code reviewer: codex:gpt-6-luna, effort medium (read-only), stage DESIGN
- Review cap: 2
- Finish: push + PR + CI check; the user merges
- Team mode: team
- Positions: SA=n/a; ARC=Mikael; BE=n/a; FE=n/a; QA=n/a

## Ledger

| Stage | Task | Agent:model | Commit in → out | Command | Exit | Evidence |
|---|---|---|---|---|---|---|
| execute | T1 | claude:claude-opus-5-5 (ARC Mikael) | `6c56ff0` → this commit | `lessons.ts check`; `bun run check:workflow`; `bun run test:scripts`; `git diff --check` | 0 | 0 active, 210 folded; workflow-check 0 error; 276 pass, 0 fail |
| review r1 | T2 | codex:gpt-6-luna medium | `6ea3e3d` | `codex exec -s read-only` (2 slices) | 0 | REVISE; slices mostly unread (L004); F1 L208 "CI" accepted → `cd9e4bc` |
| review r2 | T2 | codex:gpt-6-luna medium | `cd9e4bc` | `codex exec -s read-only` (excerpt file) | 0 | REVISE; F1 H02 422 result, F2 H03 body id accepted → `19c08a4` |
| review r3 | T2 | codex:gpt-6-luna medium | `19c08a4` | `codex exec -s read-only` (fix diff) | 0 | REVISE; F1 closed; F2 H03 wording accepted → own MUST sentence; cap reached, last fix not reviewed |

Lessons: none — the review rounds repeat L002 and L004, which already cover slice size and unread replies.
