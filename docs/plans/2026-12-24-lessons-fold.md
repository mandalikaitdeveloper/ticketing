# Plan: Lessons fold 2026-12-24 and the accepted low findings of fe-fiori-foundation

Date: 2026-12-24 · Branch: `docs/lessons-fold-2026-12-24` (flow §2.0) · Tier: Fast · Job: docs
Modules: `-` (one line of [ticket ui.md](../modules/ticket/ui.md))

## Brief

- Goal: `lessons.ts check` reports 21 active lessons (threshold 15), and the CODE r3 review of `fe-fiori-foundation` accepted 4 low wording findings as risks (C F1–F4).
- Expected result: each foldable lesson is a command line in its owner file, its entry file is removed, and its index row reads `folded → <owner file>`. The 4 findings are fixed. `lessons.ts check` and `bun run check:workflow` pass.
- Non-goals: any change under `apps/` or `packages/`; new index rows for the old warnings (L051, L058, L114, L124, L171, L172); any other edit in `docs/modules/ticket/`.

## Design

Fold (`lessons-learned` → Fold steps 1–8): `lessons.ts audit`, read each entry, decide Fold, Keep, or Retire, write the owner line, and show the fold table. The user approves the table before any `git rm` (one file per command).
C F1–F4 ([CODE r3](../reviews/2026-12-24-fe-fiori-foundation-code-branch-r3.md) → Dispositions):
1. F1: cut the L055 line of `feature-plan/SKILL.md` to 20 words.
2. F2: in `frontend-forms/references/server-errors-and-dialogs.md` and `docs/modules/ticket/ui.md`, say that no user action (Escape, X, Batal, outside click) closes the dialog while `busy`.
3. F3: the L237 rule names the author model of each file as the comparison family. If L237 folds, the fix goes into its owner line.
4. F4: the `transports.md` 429 line triggers on `Individual quota reached` and drops the eight-slice claim.
Reason: the fold edits the same skills and L237, so one branch and one review cover both.

## Tasks

| # | Track | Owner | Layer | Files | REQUIRED SKILL | Verification | Depends |
|---|---|---|---|---|---|---|---|
| T1 | docs | ARC | docs | `docs/lessons/README.md`, `docs/lessons/` (the folded entry files), the owner files of the fold table (`.agents/skills/`, `docs/testing/`, `docs/deploy.md`) | `lessons-learned` | `bun .agents/skills/lessons-learned/scripts/lessons.ts check` ok with fewer than 16 active; `bun run check:workflow` exits 0; `git show --stat HEAD` lists each owner file and the index | – |
| T2 | docs | ARC | docs | `.agents/skills/feature-plan/SKILL.md`, `.agents/skills/frontend-forms/references/server-errors-and-dialogs.md`, `docs/modules/ticket/ui.md`, `.agents/skills/orchestrator/references/transports.md`, L237 or its owner line | `feature-plan`, `frontend-forms`, `module-documentation`, `orchestrator` | `rg -n -e "nothing closes the dialog" -e "eight" .agents docs/modules/ticket` prints no hit of the fixed lines; word count of the L055 line is 20 or less; `lessons.ts check` ok; `bun run check:workflow` exits 0 | T1 |
| T3 | docs | ARC | self-review | – (DESIGN review record `docs/reviews/2026-12-24-lessons-fold-design-r<N>.md`), then hand-off: PR into `dev`, the user merges | `branch-finish` | DESIGN review by agy (Gemini) on the final commit: APPROVED; `ci-ok` green on the PR | T2 |

## Execution Context

- Plan approved: user, 2026-12-24 (Plan stop, flow §5)
- Execution mode: 1 (after the Plan stop; flow §5)
- Transport: inline. When the Main executor is not this session, hand the plan mini to that
  executor's session; it runs inline there. A plan mini never goes to the `orchestrator`
- Main executor: claude:sonnet (subagent of this session; this session checks and commits)
- Code reviewer: agy:gemini-4-neon-high (DESIGN review, `.agents/prompt-review.md`; effort in the model id, L231)
- Review cap: 3
- Finish: push + draft PR + CI check (user, 2026-12-24)
- Team mode: team
- Positions: SA=n/a; ARC=Mikael Aditya N; BE=n/a; FE=n/a; QA=n/a

## Ledger

Format: `docs/ai-development-flow.md` §7. Each position adds a `self-review <code>` row before
its hand-off.

| Stage | Task | Agent:model | Commit in → out | Command | Exit | Evidence |
|---|---|---|---|---|---|---|
| T1 | T1 | claude:sonnet (subagent); git rm and commit by claude:opus-5.5 | 69ecfeaf → 1bbeb207 | `bun .agents/skills/lessons-learned/scripts/lessons.ts check`; `bun run check:workflow`; `git show --stat HEAD` | 0; 0; 0 | 21 folded (10 new owner lines, 11 lines already cited their id), 0 active; 21 entry files removed with one `git rm` each; 9 owner files and the index in the commit; old warnings L051, L058, L114, L124, L171, L172 unchanged (the index header records why) |
| T2 | T2 | claude:sonnet (subagent) | 1bbeb207 → 8e670006 | `rg -n -e "nothing closes the dialog" -e "Eight parallel" .agents docs/modules/ticket`; word count of the L055 line; `lessons.ts check`; `bun run check:workflow` | 1 (no hit); 0; 0; 0 | C F1: 20 words; C F2 in both files; C F3 and C F4 landed in T1 through the L237 owner line |
| self-review ARC | T3 | claude:opus-5.5 | 8e670006 → 4ac45021 | sentence-length awk of `.agents/prompt-review.md` → Workflow docs self-check; twin grep of `429`, `quota`, `nothing closes`, `refresh token`, `policy-rc`, `pkill` | 0; 0 | one added sentence of 21 words (L237 line) cut to 19, index rule cut to 19; the other hits are old CSP row text; no twin |
| DESIGN r1 | T3 | agy:gemini-4-neon-high | 604fb772 | `agy --mode plan --sandbox --model gemini-4-neon-high --print` × 2 slices | 0 | s1 APPROVED (1 low), s2 REVISE (1 medium, 1 low), all accepted; docs/reviews/2026-12-24-lessons-fold-design-r1.md; AGY 1.6.4 write probe: no file (observed) |
| DESIGN r1 fix | T3 | claude:opus-5.5 | 604fb772 → 7f9cd24f | `lessons.ts check`; `bun run check:workflow` | 0; 0 | L224 reason names `dangerouslySetInnerHTML`; L226 keeps "call the limit enough"; L227 keeps "docs"; no lesson (Fold step 4 already holds the rule) |
| DESIGN r2 | T3 | agy:gemini-4-neon-high | 8699f1ea | same, delta 604fb772..8699f1ea, one slice | 0 | APPROVED, 0 findings; docs/reviews/2026-12-24-lessons-fold-design-r2.md |

## Record

QA report: n/a — docs-only change, no endpoint, screen, or form change

Lessons: none — the DESIGN r1 findings break the existing rule of `lessons-learned` → Fold step 4 or are one-step slips. Fold done: 0 active lessons
