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

## Record

QA report: PENDING

Lessons: PENDING
