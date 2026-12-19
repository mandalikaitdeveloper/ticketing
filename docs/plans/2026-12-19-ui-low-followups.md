# Plan: ui low follow-ups

Date: 2026-12-19 · Branch: `bugfix/ui-low-followups` (flow §2.0) · Tier: Bug · Job: bugfix
Modules: [it-calendar](../modules/it-calendar/README.md), [ticket assignment](../modules/ticket/assignment/README.md), `-` (shared UI primitives)

## Brief

- Goal: close three low QA findings that stay open after #183 and #193.
- Expected result: the month bar shows the PIC and "+N"; the staff chips are outside the trigger button; the dialog footer stays visible while the dialog body scrolls.
- Non-goals: no contract, route, permission, or backend change. No new design rule in `docs/DESIGN.md`.

## Design

1. Calendar (QA multi-assignee Q1, BB11). Symptom: at 1280 px the month cell cuts "· Budi +1". Expected: AC103 and `docs/modules/ticket/assignment/ui.md:487` ("<title> · Budi +2" on the bar). Cause: `apps/web/src/features/it-calendar/components/calendar-bar.tsx:40` puts the title and the staff text in one `truncate` span, so the end of the text (the staff) is cut first. Fix: split the span. The title truncates first; the staff name truncates with a max width; "+N" does not shrink.
2. Chips (QA multi-assignee Q2, CODE fe r1 F6). Symptom: each remove control is a `span role="button"` inside the trigger `Button` (`apps/web/src/components/ui/form/multi.select.tsx:147-177`), a nested interactive control. Fix: the trigger shows the placeholder or "N dipilih"; the chips render below the trigger, each with a real `Button` remove control (`aria-label="Hapus <name>"`). Disabled and loading keep the remove control disabled.
3. Dialog footer (QA target-start Q1, BB22). Symptom: at 390 px Batal and Tugaskan are below the fold of the assign dialog. Expected: `ui.md` "keep the footer accessible during scroll". Cause: `DialogContent` is the scroll container (`apps/web/src/components/ui/dialog.tsx`, `overflow-y-auto max-h-[90vh]`) and `DialogFooter` is a normal flow child. Fix: `DialogFooter` becomes `sticky bottom-0` with the background, a top border, and negative margins that match the `p-6` of the content. Every dialog gets the same footer.

Repro: QA screenshots `calendar-1280.png` (Q1) and `assign-scheduled-390-scrolled.png` (Q1 of #183). Rendering only, so the evidence is a browser check at 1280 and 390 px; component tests cover the chip remove behavior (behavior risk).

## Tasks

| # | Track | Owner | Layer | Files | REQUIRED SKILL | Verification | Depends |
|---|---|---|---|---|---|---|---|
| T1 | fe | FE | ui | `calendar-bar.tsx`, its test | `frontend-ui` | `bun run --cwd apps/web test:ui -- calendar`; browser 1280 px month view shows "Budi +1" | – |
| T2 | fe | FE | ui | `components/ui/form/multi.select.tsx`, `src/test/components/form/multi-select.test.tsx` | `frontend-ui`, `frontend-testing` | test first: no `role="button"` inside the trigger, remove by a real button, disabled blocks removal; `test:ui -- multi-select` | – |
| T3 | fe | FE | ui | `components/ui/dialog.tsx` | `frontend-ui` | browser 390 px assign dialog: footer visible without scroll; 1280 px dialogs unchanged; `test:ui` | – |
| T4 | fe | QA | hand-off | – | `frontend-verify`, `frontend-security-review` | full web gate, `test:ui`, `check:security`; CODE review; ledger and Record | T1–T3 |

## Execution Context

- Plan approved: user, 2026-12-19 (Plan stop, flow §5)
- Execution mode: 1 (after the Plan stop; flow §5)
- Transport: inline. When the Main executor is not this session, hand the plan mini to that executor's session; it runs inline there. A plan mini never goes to the `orchestrator`
- Main executor: claude:sonnet (headless worker, `--max-budget-usd 30`), chosen by the user at the Plan stop
- Code reviewer: codex:gpt-6-luna medium (read-only)
- Review cap: 5
- Finish: push + draft PR + CI check
- Team mode: team
- Positions: SA=n/a; ARC=n/a; BE=n/a; FE=Mikael; QA=Mikael

## Ledger

| Stage | Task | Agent:model | Commit in → out | Command | Exit | Evidence |
|---|---|---|---|---|---|---|
| execute | T1–T3 | claude:sonnet (FE), cap USD 30 | `a408b65` → `50e4533`, `255562d`, `b3cfef4` | `/tmp/ui-low/ui.spec`; T2 RED `test:ui -- multi-select` | 1 (RED), then 0 | RED 6 of 6 failed; the worker could not run the gate: `node_modules` lacked `@radix-ui/react-radio-group` |
| verify | T1–T3 | claude:claude-opus-5-5 (orchestrator) | `b3cfef4` | `bun install --frozen-lockfile`; web `gate`; `test:ui` | 0 | gate: conventions 0/0, arch 10, logic 833 passed; `test:ui` 748 passed |
| browser | T1, T3 | claude:claude-opus-5-5 (orchestrator) | `b3cfef4` → `8cd944c` | Playwright on scratch DB `ticketing_uilow`, `REDIS_DB=5`; `/tmp/ui-low/shots.py` | 0 | 1280 month bar shows "· Budi Sant… +2"; footer `bottom-0` left a 24 px gap, fixed with `-bottom-6` in `8cd944c`; footer bottom equals dialog bottom at 390 and 1280 |
| security | T4 | claude:claude-opus-5-5 (FE self-review) | `8cd944c` → `3cab4cd` | `frontend-security-review`; `bun run check:security` | 0 | `docs/reviews/2026-12-19-ui-low-followups-fe-security.md`, `security-quality: PASS (8 changed files, 1 security scope(s))` |
| self-review FE | T1–T3 | claude:claude-opus-5-5 (FE Mikael) | `3cab4cd` | diff read; security checklist | pass | no finding before the CODE review |
| review | T4 | codex:gpt-6-luna medium | `3cab4cd` → `562ac60` | CODE r1 | REVISE | `docs/reviews/2026-12-19-ui-low-followups-code-branch-r1.md`: F1 partly accepted, F2 rejected (contract), F3 accepted |
| review | T4 | codex:gpt-6-luna medium | `a3d400a` | CODE r2 | REVISE | `-r2.md`: F1 rejected with `calendar-grid.test.tsx:89-90` |
| review | T4 | codex:gpt-6-luna medium | `865e4e4` → `56d2424` | CODE r3; browser 390 px | REVISE | `-r3.md`: footer border mid-screen on the phone summary dialog, fixed in `56d2424` |
| review | T4 | codex:gpt-6-luna medium | `9988b2a` | CODE r4 | REVISE | `-r4.md`: no new evidence (reviewer could not read callers) |
| review | T4 | codex:gpt-6-luna medium | `f7c4ad5` | CODE r5 | APPROVED | `-r5.md`: F1 low, no change |
| verify | T4 | claude:claude-opus-5-5 (QA Mikael) | `9988b2a` | web `gate`; `test:ui` | 0 | logic 833 passed; `test:ui` 749 passed (affected runs after `56d2424`: calendar 65 passed) |

## Record

Bug: (1) the month bar cut "· Budi +1" at 1280 px; (2) the chip remove control was a `span role="button"` inside the trigger button; (3) the assign dialog footer was below the fold at 390 px.
Root cause: (1) one `truncate` span held the title and the staff, so the end was cut first — `calendar-bar.tsx:40` on `6d90415`; (2) chips rendered inside `PopoverTrigger` — `multi.select.tsx:147-177`; (3) `DialogContent` scrolls and `DialogFooter` was a normal flow child — `dialog.tsx`.
Fix: three spans with shrink order (`50e4533`, `562ac60`); chips below the trigger with a real `Button` (`255562d`); sticky `DialogFooter` at `-bottom-6` (`b3cfef4`, `8cd944c`, `562ac60`) and packed rows for the two full-height calendar dialogs (`56d2424`).
Test: `multi-select.test.tsx` — 6 of 6 failed before `255562d`, 7 pass after (keyboard stop added in `562ac60`); `calendar-grid.test.tsx` AC103 split-text test passes. Rendering for (1) and (3): browser screenshots in `/tmp/ui-low/` (scratch).
Verification: web `gate` exit 0 (logic 833 passed) and `test:ui` 749 passed on `9988b2a`; the full gate runs again in `branch-finish`.
Security: none — checked: permission layers, XSS of the bar and chip text, client trust of `helper_ids`, CSS-only footer change (`docs/reviews/2026-12-19-ui-low-followups-fe-security.md`, `security-quality: PASS`).
Review: `docs/reviews/2026-12-19-ui-low-followups-code-branch-r5.md` APPROVED (r1–r4 REVISE, dispositions in each record).
Related risks: the day dialog of the calendar at 390 px was not seen in the browser; it opens only from "+N lainnya" of the month grid, which a phone does not show.

QA report: n/a — Bug tier; the plan mini Record holds the verify output (`docs/qa/README.md`).

Lessons: L215 — Codex reviewer prompts allow read-only shell reads, forbid git, and list the exact files.
