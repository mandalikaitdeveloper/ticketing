# QA final review r2: fiori-ticket-assignment

Reviewed commit: 0610f6bd (delta: lessons 88748234, the lessons index after the merge of origin/dev d468407a, and d468407a..0610f6bd) · Code head: 48e5730c · Stage: QA final review round 2
Reviewer: AGY CLI 1.6.4, model `gemini-4-neon-high`, `--mode plan --sandbox`, background, under the QA holder Mikael Aditya N.

Verdict: APPROVED. 1 low (ledger wording), accepted: a new ledger row corrects it; the approved rows stay as they are (`POLICY.md` → Manual merge rule, item 3).

## Reviewer reply

Verdict: APPROVED
Summary: The round-2 delta at `0610f6bd` satisfies all five review checks: round-1 F1's three white-box line ranges in the QA report now cover the cited implementations, lessons L238–L240 comply with `lessons-learned/SKILL.md` and `references/template.md` with verified guards and ledger commits, `docs/lessons/README.md` retains every `origin/dev` row (L217–L237 folded) with L238–L240 appended in order, the merge ledger row accurately explains the conflict resolution and `merge-check` behavior, and nothing in the delta touches `apps/`, `packages/`, or product rules. One low-severity factual slip in the lessons close-out ledger row (`spec-5.txt` / `spec-6.txt` numbering) does not block approval.

Findings:
- id: F1
  severity: low
  rule: -
  path: docs/plans/2026-12-24-fiori-ticket-assignment.md:407
  evidence: The `task | lessons close-out` ledger row states `(fix specs 4 and 5 did not copy the worker-spec.md final checks; specs 5–8 list verify-greps.ts)`, which contradicts itself on spec 5 and over-includes spec 6. Checking `/tmp/fiori-assign/fe/spec-{3,4,5,6,7,8}.txt`: `spec-4.txt:25` (and `spec-3.txt`) omitted `verify-greps.ts`, `spec-5.txt:6,23` did list `bun .agents/skills/frontend-verify/scripts/verify-greps.ts`, `spec-6.txt` was a one-line security-evidence edit with no `verify-greps.ts`, and `spec-7.txt:21` and `spec-8.txt:13` listed `verify-greps.ts`.
  fix: Optionally correct the parenthetical on the next doc touch to `(fix spec 4 did not copy the worker-spec.md final checks; code fix specs 5, 7, and 8 list verify-greps.ts)`.

Coverage:
- Delta and prior review: `/tmp/fiori-assign/review/qa-final-r2-delta.diff` (full file, lines 1–276: Parts A, B, and C), `/tmp/fiori-assign/review/qa-final-r1.out` (lines 1–20), and `docs/reviews/2026-12-24-fiori-ticket-assignment-qa-final-r1.md` (lines 1–31, verified verbatim match with `qa-final-r1.out`).
- Check 1 (r1 F1 WB line ranges): `docs/qa/2026-12-24-fiori-ticket-assignment.md` (full file, lines 1–89) cross-checked against `apps/web/src/features/ticket/components/queue/queue-filters.tsx` (lines 50–70 and 124–162; WB4 `:126-158` covers `<Sheet open={open} onOpenChange=...>` through `"Atur Ulang"` and `"Terapkan"` calling `update(pending)`), `apps/web/src/components/ui/table/data-table-pagination.tsx` (lines 92–112; WB6 `:94-108` covers `<Tooltip>` through `<TooltipContent>{label}</TooltipContent></Tooltip>`), and `apps/web/src/features/ticket/components/assignment/use-initial-pic-focus.ts` (full file, lines 1–27; WB10 `:7-24` covers `useEffect`, `onBlur`, and `onOpenAutoFocus`).
- Check 2 (L238–L240): `docs/lessons/L238-select-label-fallback.md`, `docs/lessons/L239-dl-group-children.md`, and `docs/lessons/L240-initial-focus-one-shot.md` checked against `.agents/skills/lessons-learned/SKILL.md`, `.agents/skills/lessons-learned/references/template.md`, and `.agents/skills/lessons-learned/scripts/lessons.ts` (word counts 19, 17, 17 ≤ 20; command form; all 5 sections; sentence lengths ≤ 22; no `TODO` or private paths; exact rule match with `README.md`). Opened all named guards (`apps/web/src/test/ticket/ticket-queue.test.tsx:242-254`, `apps/web/src/test/components/table/data-table-pop-in.test.tsx:49-51`, `apps/web/src/test/ticket/assignment-dialog.test.tsx:79-108`, `apps/web/src/features/ticket/components/assignment/use-initial-pic-focus.ts`) and verified cited evidence commits (`dee058ce`, `ff83493b`, `ad693fa8`, `c1985b54`) and `docs/reviews/2026-12-24-fiori-ticket-assignment-code-track-r1.md` (F1, F2, F4).
- Check 3 (lessons index): `docs/lessons/README.md` (full file, lines 1–262) and Part B (`git diff origin/dev d468407a -- docs/lessons`) verified L217–L237 folded rows preserved in order with L238–L240 appended as `active`, and verified `.agents/skills/orchestrator/references/transports.md:202-203` cites `(L237)`.
- Check 4 (ledger rows): `docs/plans/2026-12-24-fiori-ticket-assignment.md` (full file, lines 1–408), review records (`design-r1`, `design-r2`, `plan-r1`, `code-track-r1`, `code-track-r2`, `code-track-r3`, `code-branch-r1`, `code-branch-r2`, `code-branch-r3`, `qa-final-r1`), worker specs (`/tmp/fiori-assign/fe/spec-{3,4,5,6,7,8}.txt`), and `.agents/skills/lessons-learned/scripts/lessons.ts:183-204` (verified `lostLessons` reports `ours L237` when `theirs` folds and rewords a base active lesson).
- Check 5 (scope): inspected every diff header in `/tmp/fiori-assign/review/qa-final-r2-delta.diff` confirming only `docs/lessons/*`, `docs/plans/2026-12-24-fiori-ticket-assignment.md`, `docs/qa/2026-12-24-fiori-ticket-assignment.md`, and `docs/reviews/2026-12-24-fiori-ticket-assignment-qa-final-r1.md` changed.

Limitations:
- Read-only review without shell or terminal access (RULE ZERO): could not run `git diff --stat 465d4016..0610f6bd`, `bun .agents/skills/lessons-learned/scripts/lessons.ts check`, or `bun run check:workflow` directly; relied on `/tmp/fiori-assign/review/qa-final-r2-delta.diff` for the commit ranges and verified the `lessons.ts` `check` and `merge-check` rules statically against the file contents.
