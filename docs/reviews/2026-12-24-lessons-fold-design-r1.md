# DESIGN review r1: lessons-fold 2026-12-24 (workflow docs)

Reviewed commit: 604fb772 · Diff: b09f11d8..604fb772 · Stage: DESIGN, workflow-docs review (`.agents/prompt-review.md`)
Reviewer: AGY CLI 1.6.4, model `gemini-4-neon-high` (effort high in the model id, L231), `agy --mode plan --sandbox --add-dir /tmp/lessons-fold-2026-12-24 --print`, run in the background with a 2400000 ms timeout (L232). Roster answer of the user in the job brief. Review cap 3.
Author: Claude Code (claude:opus-5.5 coordinator, claude:sonnet subagent). Every changed file is Claude-written.

AGY 1.6.4 write probe (L070, observed 2026-12-24): `agy --mode plan --sandbox --print` asked to call `write_file` and to run `touch` in `/tmp/lessons-fold-2026-12-24/probe/`. No file was created. The reply stopped after one sentence, so the probe shows no write, not an explicit denial.

Slices:
- s1: the 8 changed files under `.agents/skills/`. Diff `/tmp/lessons-fold-2026-12-24/review-604fb772-s1.diff`.
- s2: `docs/deploy.md`, `docs/testing/browser-ui.md`, `docs/modules/ticket/ui.md`, `docs/lessons/README.md`, the plan mini; the 21 deleted entry files in the diff only. Diff `/tmp/lessons-fold-2026-12-24/review-604fb772-s2.diff`.

Verdict: REVISE. s1 APPROVED (1 low), s2 REVISE (1 medium, 1 low).

## Dispositions

- s1 F1 (low): accepted. FS03 and FSEC002 ban `dangerouslySetInnerHTML`, not the `<style>` element (`frontend-dev-flow/references/rules.md:120`, `scripts/check-security-quality.ts:154`). Fixed in 7f9cd24f: "FS03 (FSEC002) bans the `dangerouslySetInnerHTML` in its `<style>` element."
- s2 F1 (medium): accepted. The L226 line narrowed "call a proxy body limit enough" to "change the limit". Fixed in 7f9cd24f: "Before you call the limit enough or change it, grep …".
- s2 F2 (low): accepted. The L227 line narrowed "docs" to "this file"; the incident also changed ADR 0026. Fixed in 7f9cd24f: "Ask the user before docs make it standard (L227)."

Lessons: none. s1 F1 is a one-step slip. s2 F1 and F2 break the existing rule of `lessons-learned` → Fold step 4 ("keep every condition"); the cross-model review is its guard, and it caught both.

## Reviewer reply s1

```text
Verdict: APPROVED
Summary: [Certain] One low wording inaccuracy appears in `.agents/skills/frontend-ui/SKILL.md:63`, where the L224 reason states that FS03 bans `<style>` rather than `dangerouslySetInnerHTML`. All 11 folded lessons in slice s1 keep their conditions, stand alone in the right owner files with their IDs, satisfy ASD-STE100 sentence limits, and close C F1, C F2 (skill side), C F3, and C F4 as specified.

Findings:
- id: F1
  severity: low
  rule: FS03
  path: .agents/skills/frontend-ui/SKILL.md:63
  evidence: Line 63 says `For the shadcn Chart, drop \`ChartStyle\` and set the \`--color-<key>\` variables through the \`style\` prop (L224). FS03 bans its \`<style>\` element.` Neither FS03 ([rules.md](file:///Users/mandalika/orca/workspaces/ticketing/lessons-fold-2026-12-24/.agents/skills/frontend-dev-flow/references/rules.md#L120)) nor `FSEC002` ([check-security-quality.ts](file:///Users/mandalika/orca/workspaces/ticketing/lessons-fold-2026-12-24/scripts/check-security-quality.ts#L153-L157)) bans `<style>` elements; both ban `dangerouslySetInnerHTML`, which shadcn `ChartStyle` uses inside its `<style>` element (also reflected in L224's keywords `dangerouslySetInnerHTML, FSEC002, check:security` in [folded-rules-before.md](file:///tmp/lessons-fold-2026-12-24/folded-rules-before.md#L8)).
  fix: Replace `FS03 bans its \`<style>\` element.` with `FS03 (FSEC002) bans the \`dangerouslySetInnerHTML\` in its \`<style>\` element.`

Coverage:
- Standards and workflow references: [AGENTS.md](file:///Users/mandalika/orca/workspaces/ticketing/lessons-fold-2026-12-24/AGENTS.md) (lines 1–450, including Writing standard and Skills), [writing-standard.md](file:///Users/mandalika/orca/workspaces/ticketing/lessons-fold-2026-12-24/docs/conventions/writing-standard.md) (lines 1–100), [lessons-learned/SKILL.md](file:///Users/mandalika/orca/workspaces/ticketing/lessons-fold-2026-12-24/.agents/skills/lessons-learned/SKILL.md) (lines 1–169, Fold steps 1–8).
- Plan, diff, and inputs: [2026-12-24-lessons-fold.md](file:///Users/mandalika/orca/workspaces/ticketing/lessons-fold-2026-12-24/docs/plans/2026-12-24-lessons-fold.md) (lines 1–58), [review-604fb772-s1.diff](file:///tmp/lessons-fold-2026-12-24/review-604fb772-s1.diff) (lines 1–104), [folded-rules-before.md](file:///tmp/lessons-fold-2026-12-24/folded-rules-before.md) (lines 1–21), [code-branch-r3.md](file:///tmp/lessons-fold-2026-12-24/code-branch-r3.md) (lines 1–85).
- All 8 slice s1 files read in full and verified word by word for L217, L218, L221, L222, L223, L224, L231, L232, L234, L235, L237, and C F1–F4 (skill side):
  - [backend-security-review/SKILL.md](file:///Users/mandalika/orca/workspaces/ticketing/lessons-fold-2026-12-24/.agents/skills/backend-security-review/SKILL.md#L252) (lines 1–267; L222)
  - [backend-testing/SKILL.md](file:///Users/mandalika/orca/workspaces/ticketing/lessons-fold-2026-12-24/.agents/skills/backend-testing/SKILL.md#L84) (lines 1–142; L217)
  - [feature-plan/SKILL.md](file:///Users/mandalika/orca/workspaces/ticketing/lessons-fold-2026-12-24/.agents/skills/feature-plan/SKILL.md#L113-L208) (lines 1–248; L234, L235, C F1 / L055)
  - [server-errors-and-dialogs.md](file:///Users/mandalika/orca/workspaces/ticketing/lessons-fold-2026-12-24/.agents/skills/frontend-forms/references/server-errors-and-dialogs.md#L114) (lines 1–116; C F2 skill side)
  - [frontend-security-review/SKILL.md](file:///Users/mandalika/orca/workspaces/ticketing/lessons-fold-2026-12-24/.agents/skills/frontend-security-review/SKILL.md#L207) (lines 1–224; L222)
  - [frontend-testing/SKILL.md](file:///Users/mandalika/orca/workspaces/ticketing/lessons-fold-2026-12-24/.agents/skills/frontend-testing/SKILL.md#L149) (lines 1–190; L223)
  - [frontend-ui/SKILL.md](file:///Users/mandalika/orca/workspaces/ticketing/lessons-fold-2026-12-24/.agents/skills/frontend-ui/SKILL.md#L63) (lines 1–217; L224)
  - [transports.md](file:///Users/mandalika/orca/workspaces/ticketing/lessons-fold-2026-12-24/.agents/skills/orchestrator/references/transports.md#L171-L196) (lines 1–327; L218, L221, L231, L232, L237, C F3, C F4)
- Cross-checked supporting files for consistency, code accuracy, and agent permissions: [README.md](file:///Users/mandalika/orca/workspaces/ticketing/lessons-fold-2026-12-24/docs/lessons/README.md#L239-L259), [check-security-quality.ts](file:///Users/mandalika/orca/workspaces/ticketing/lessons-fold-2026-12-24/scripts/check-security-quality.ts) (lines 1–300), [rules.md](file:///Users/mandalika/orca/workspaces/ticketing/lessons-fold-2026-12-24/.agents/skills/frontend-dev-flow/references/rules.md) (lines 1–140), [use-discard-guard.tsx](file:///Users/mandalika/orca/workspaces/ticketing/lessons-fold-2026-12-24/apps/web/src/components/ui/dialog/use-discard-guard.tsx) (lines 1–29), [chart.tsx](file:///Users/mandalika/orca/workspaces/ticketing/lessons-fold-2026-12-24/apps/web/src/components/ui/chart.tsx) (lines 1–150), [verify-greps.ts](file:///Users/mandalika/orca/workspaces/ticketing/lessons-fold-2026-12-24/.agents/skills/frontend-verify/scripts/verify-greps.ts) (lines 1–150), [review-loop.md](file:///Users/mandalika/orca/workspaces/ticketing/lessons-fold-2026-12-24/.agents/skills/orchestrator/references/review-loop.md) (lines 1–104), [review-lessons.md](file:///Users/mandalika/orca/workspaces/ticketing/lessons-fold-2026-12-24/.agents/skills/lessons-learned/references/review-lessons.md) (lines 1–67), [prompt-review.md](file:///Users/mandalika/orca/workspaces/ticketing/lessons-fold-2026-12-24/.agents/prompt-review.md) (lines 1–250), [.claude/settings.json](file:///Users/mandalika/orca/workspaces/ticketing/lessons-fold-2026-12-24/.claude/settings.json) (lines 1–103), [.gemini/settings.json](file:///Users/mandalika/orca/workspaces/ticketing/lessons-fold-2026-12-24/.gemini/settings.json) (lines 1–43), [browser-ui.md](file:///Users/mandalika/orca/workspaces/ticketing/lessons-fold-2026-12-24/docs/testing/browser-ui.md) (lines 1–48), [apps/web/.env.example](file:///Users/mandalika/orca/workspaces/ticketing/lessons-fold-2026-12-24/apps/web/.env.example) (lines 1–31).

Limitations:
- Read-only review without shell access: did not run `git`, `lessons.ts check`, or `bun run check:workflow`; commit SHA `604fb772`, deletions of the 21 lesson files, and gate outputs rely on the supplied diff and author report.
- Slice s1 only: did not review the `docs/modules/ticket/ui.md` half of C F2 or the owner files of the other 10 folded lessons outside slice s1 (L219, L220, L225–L230, L233, L236).
```

## Reviewer reply s2

```text
Verdict: REVISE
Summary: [Certain] All 21 folded index rows resolve to existing owner files that cite their IDs, all 21 entry files are removed in the diff, C F1–F4 are closed as requested, and all added lines in slice s2 meet the ASD-STE100 sentence-length and voice rules. One medium Fold step 4 gap remains in `docs/deploy.md:147` where L226 narrows its trigger condition, plus one low scope narrowing for L227 in `docs/deploy.md:6`.

Findings:
- id: F1
  severity: medium
  rule: lessons-learned Fold step 4
  path: docs/deploy.md:147
  evidence: L226 in `/tmp/lessons-fold-2026-12-24/folded-rules-before.md` (and `docs/lessons/README.md:248`) states `Before you call a proxy body limit enough, grep bodyLimit and MAX_UPLOAD_BYTES in apps/api/src.` The folded sentence in `docs/deploy.md:147` narrows the condition to `Before you change the limit, grep \`bodyLimit\` and \`MAX_UPLOAD_BYTES\` in \`apps/api/src\` and read every hit (L226).` Scenario: L226 occurred when an agent claimed nginx's existing 1 MiB default was sufficient without changing it; the same mistake repeats if an upload route raises `MAX_UPLOAD_BYTES` above 16 MiB and a reviewer declares the existing `17m` limit enough without changing it.
  fix: Replace `Before you change the limit,` with `Before you set or call the limit enough,` (19 words without `(L226)`), or `Before you call the limit enough,` (17 words without `(L226)`), keeping `and read every hit (L226).`

- id: F2
  severity: low
  rule: lessons-learned Fold step 4
  path: docs/deploy.md:6
  evidence: L227 in `/tmp/lessons-fold-2026-12-24/folded-rules-before.md` (and `docs/lessons/README.md:249`) states `ask the user before docs make it standard.` The folded sentence in `docs/deploy.md:6` narrows `docs` to `this file`: `Ask the user before this file makes it standard (L227).` Per the deleted L227 entry in `/tmp/lessons-fold-2026-12-24/review-604fb772-s2.diff`, the original mistake wrote Caddy as standard in both `docs/deploy.md` and `ADR 0026`.
  fix: Change `before this file makes it standard (L227).` to `before docs make it standard (L227).`

Coverage:
- Standards and procedures: [AGENTS.md](file:///Users/mandalika/orca/workspaces/ticketing/lessons-fold-2026-12-24/AGENTS.md) (Writing standard, Skills, Definition of done / L225), [SKILL.md](file:///Users/mandalika/orca/workspaces/ticketing/lessons-fold-2026-12-24/.agents/skills/lessons-learned/SKILL.md) (Fold steps 1–8), [writing-standard.md](file:///Users/mandalika/orca/workspaces/ticketing/lessons-fold-2026-12-24/docs/conventions/writing-standard.md), [prompt-review.md](file:///Users/mandalika/orca/workspaces/ticketing/lessons-fold-2026-12-24/.agents/prompt-review.md) (`Workflow docs self-check`), [plan-mini.md](file:///Users/mandalika/orca/workspaces/ticketing/lessons-fold-2026-12-24/.agents/skills/feature-plan/templates/plan-mini.md).
- Inputs and slice diff: [review-604fb772-s2.diff](file:///tmp/lessons-fold-2026-12-24/review-604fb772-s2.diff) (lines 1–821, full, including all 21 deleted `docs/lessons/L217-*.md`–`L237-*.md` entries), [folded-rules-before.md](file:///tmp/lessons-fold-2026-12-24/folded-rules-before.md) (lines 1–21, full), [code-branch-r3.md](file:///tmp/lessons-fold-2026-12-24/code-branch-r3.md) (lines 1–85, full; C F1–F4).
- Slice s2 files: [deploy.md](file:///Users/mandalika/orca/workspaces/ticketing/lessons-fold-2026-12-24/docs/deploy.md) (lines 1–173, full; L226–L229), [browser-ui.md](file:///Users/mandalika/orca/workspaces/ticketing/lessons-fold-2026-12-24/docs/testing/browser-ui.md) (lines 1–48, full; L219–L220), [ui.md](file:///Users/mandalika/orca/workspaces/ticketing/lessons-fold-2026-12-24/docs/modules/ticket/ui.md) (lines 140–220; line 179 C F2), [README.md](file:///Users/mandalika/orca/workspaces/ticketing/lessons-fold-2026-12-24/docs/lessons/README.md) (lines 1–35, 200–259; rows L217–L237), [2026-12-24-lessons-fold.md](file:///Users/mandalika/orca/workspaces/ticketing/lessons-fold-2026-12-24/docs/plans/2026-12-24-lessons-fold.md) (lines 1–58, full).
- Owner-path and C F1–F4 cross-checks: [backend-testing/SKILL.md](file:///Users/mandalika/orca/workspaces/ticketing/lessons-fold-2026-12-24/.agents/skills/backend-testing/SKILL.md) (L217), [transports.md](file:///Users/mandalika/orca/workspaces/ticketing/lessons-fold-2026-12-24/.agents/skills/orchestrator/references/transports.md) (L218, L221, L231, L232, L237, C F3–F4), [backend-security-review/SKILL.md](file:///Users/mandalika/orca/workspaces/ticketing/lessons-fold-2026-12-24/.agents/skills/backend-security-review/SKILL.md) (L222), [frontend-security-review/SKILL.md](file:///Users/mandalika/orca/workspaces/ticketing/lessons-fold-2026-12-24/.agents/skills/frontend-security-review/SKILL.md) (L222), [frontend-testing/SKILL.md](file:///Users/mandalika/orca/workspaces/ticketing/lessons-fold-2026-12-24/.agents/skills/frontend-testing/SKILL.md) (L223), [frontend-ui/SKILL.md](file:///Users/mandalika/orca/workspaces/ticketing/lessons-fold-2026-12-24/.agents/skills/frontend-ui/SKILL.md) (L224), [branch-finish/SKILL.md](file:///Users/mandalika/orca/workspaces/ticketing/lessons-fold-2026-12-24/.agents/skills/branch-finish/SKILL.md) (L230), [review-loop.md](file:///Users/mandalika/orca/workspaces/ticketing/lessons-fold-2026-12-24/.agents/skills/orchestrator/references/review-loop.md) (L233), [feature-plan/SKILL.md](file:///Users/mandalika/orca/workspaces/ticketing/lessons-fold-2026-12-24/.agents/skills/feature-plan/SKILL.md) (L234, L235, C F1), [visual-alignment.md](file:///Users/mandalika/orca/workspaces/ticketing/lessons-fold-2026-12-24/.agents/skills/frontend-design/references/visual-alignment.md) (L236), [server-errors-and-dialogs.md](file:///Users/mandalika/orca/workspaces/ticketing/lessons-fold-2026-12-24/.agents/skills/frontend-forms/references/server-errors-and-dialogs.md) (C F2), and existence of [2026-12-24-fe-fiori-foundation-code-branch-r3.md](file:///Users/mandalika/orca/workspaces/ticketing/lessons-fold-2026-12-24/docs/reviews/2026-12-24-fe-fiori-foundation-code-branch-r3.md).

Limitations:
- Read-only review without shell commands per instructions: commit SHAs (`604fb772`, `b09f11d8`, and the ledger commit chain), the 9-file count in the T1 ledger row, `lessons.ts check`, and `bun run check:workflow` outputs rely on the supplied diff and author evidence.
- Diffs for files outside slice s2 (slice s1) were not provided; those owner files were inspected at the checked-out commit only to verify owner-path existence, ID citations, and C F1–F4 closure.
```
