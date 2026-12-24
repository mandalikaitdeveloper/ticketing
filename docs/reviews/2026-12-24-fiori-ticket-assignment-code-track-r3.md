# CODE track review r3: fiori-ticket-assignment (track fe)

Reviewed commit: 17e6914c (delta `ad693fa8..17e6914c`) · Base: b09f11d8 · Stage: CODE track round 3 (last round of the cap)
Reviewer: AGY CLI 1.6.4, model `gemini-4-neon-high`, `--mode plan --sandbox`, background. Builder: Codex CLI `gpt-6.2-sol`.

Verdict: APPROVED. r2 F1 and r2 F2 fixed; no new finding. Open: r1 F3 (low), rejected as a follow-up for the DataTable Fiori branch.

## Reviewer reply

Verdict: APPROVED
Summary: Round 2 findings F1 and F2 are fixed cleanly in `17e6914c`: `assignment-dialog.test.tsx:81` now calls `client.query(...)` instead of deprecated `client.prefetchQuery(...)`, and extracting `useInitialPicFocus` into `components/assignment/use-initial-pic-focus.ts` brings `assignment-dialog.tsx` under the 400-line `F003`/`FA08` limit while preserving all four initial PIC focus behaviors without introducing any convention, architecture, grep, or runtime defect.

Findings: none

Coverage:
- Delta reviewed in full (`/tmp/fiori-assign/review/code-track-r3-delta.diff`, `ad693fa8..17e6914c`, 4 files) against prior findings (`/tmp/fiori-assign/review/code-track-r1.out`, `/tmp/fiori-assign/review/code-track-r2.out`):
  - r2 F1 fixed (`FD05`, `verify-greps` `6d`): `apps/web/src/test/ticket/assignment-dialog.test.tsx:81` (file read in full, lines 1–924) replaces `client.prefetchQuery(personQueries.staff(true))` with `client.query(personQueries.staff(true))`, keeping the cached-staff failed-submit assertions unchanged.
  - r2 F2 fixed (`FA08`, `F003`): `apps/web/src/features/ticket/components/assignment/assignment-dialog.tsx` (read in full, 384 lines; 385 by ts-morph) removes unused `useEffect` import and delegates initial PIC focus refs/handlers to `useInitialPicFocus(showPic, picDisabled)` (line 114, unconditionally before the line 131 auth throw) wired to `DialogContent` (`onBlur={onBlur} onOpenAutoFocus={onOpenAutoFocus}` at line 298) and `<div ref={picField}>` (line 305).
  - Extracted hook `apps/web/src/features/ticket/components/assignment/use-initial-pic-focus.ts` (read in full, lines 1–27) preserves exact initial-focus behavior: focuses `DialogContent` while staff loads (`pic` null → `dialogContent.current = event.target`), moves focus to `button[role="combobox"]` once `!picDisabled` unless focus moved (`onBlur` clears `dialogContent.current` and `useEffect` checks `document.activeElement === dialogContent.current`), stays one-shot at open (`dialogContent.current` cleared immediately when PIC is already enabled or on first `!picDisabled`), and never jumps back after a 422 submit failure.
  - `docs/reviews/2026-12-24-fiori-ticket-assignment-fe-security.md:57` (read in full) updates the `security-quality` changed-file count from `29` to `30` to reflect the added file.
- Naming, placement, and conventions verified for `apps/web/src/features/ticket/components/assignment/use-initial-pic-focus.ts` against:
  - `apps/web/scripts/check-conventions.ts` and `apps/web/scripts/conventions/{index,_shared,f001-no-any,f002-mutation-hook-naming,f003-component-line-limit,f004-usemutation-generic,f005-no-schema-mirror,f006-no-unknown-return,f007-no-coerce,f008-column-label,fs1-no-cross-feature-service-import}.ts` (no `any`, no `unknown` exported return, no `useQuery`/`useMutation`, no cross-feature `.service.ts` import, kebab-case UI hook matching `apps/web/src/components/ui/table/use-column-pinning.ts` and sibling `dialog-feedback.ts`).
  - `apps/web/src/test/arch/{naming,layers}.arch.test.ts`, `docs/conventions/{frontend-check-conventions,frontend-architecture-tests}.md`, `.agents/skills/frontend-dev-flow/references/rules.md` (`FA01`, `FA03`–`FA05`, `FA08`, `FA09`, `FT01`–`FT09`, `FD05`, `FD10`), `.agents/skills/frontend-ui/SKILL.md`, `.agents/skills/frontend-code-review/SKILL.md`, `apps/web/src/components/ui/dialog.tsx`, and `.agents/skills/frontend-verify/scripts/verify-greps.ts` (checks `6a`–`6i` manually audited on all added delta lines: zero hits).

Limitations:
- Read-only review without shell access (RULE ZERO): could not execute `bun run --cwd apps/web check`, `verify-greps.ts`, Vitest suites, or `check:security` directly; relied on builder evidence for command exit statuses and counts while verifying the delta and convention/grep rule implementations statically from source.
