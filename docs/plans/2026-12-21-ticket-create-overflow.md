# Plan: Buat Tiket page scrolls the whole shell

Date: 2026-12-21 · Branch: `bugfix/ticket-create-overflow` (flow §2.0) · Tier: Bug · Job: bugfix
Modules: [ticket](../modules/ticket/README.md)

## Brief

- Goal: on `/ticket/new` the document scrolls 55 px on a desktop screen and shows a grey band under the sidebar.
- Expected result: the document is exactly one screen high; only the fields of the form scroll (DS-F06).
- Non-goals: no change to the fields, the attachments behavior, or the footer actions of `2f82596e`.

## Design

- Symptom: staging check after the QA finding #5 fix (2026-12-21, 1111 × 797 viewport). `document.scrollingElement`
  is 852 px high for a 797 px viewport. Other screens (`/ticket/assignment`, `/department`) are 797 px.
- Root cause: the fields container in `ticket-create-page.tsx` scrolls (`overflow-y-auto`) but has no position.
  The `sr-only` legend and count status of the compact `FileDropzone` are `position: absolute`. Their containing block
  is an ancestor outside the scroll container, so the container does not clip them and they extend the document.
- Proof: in the live page, `position: relative` on the fields container changes the document height from 852 to 797.
- Fix: add `relative` to the fields container, so it becomes the containing block of the `sr-only` children.

## Tasks

| # | Track | Owner | Layer | Files | REQUIRED SKILL | Verification | Depends |
|---|---|---|---|---|---|---|---|
| T1 | fe | FE | component | `apps/web/src/features/ticket/components/ticket-create-page.tsx`, `apps/web/src/test/ticket/ticket-create-page.test.tsx` | `frontend-testing` | `bun run --cwd apps/web test:ui src/test/ticket/ticket-create-page.test.tsx` (1 fail before, 0 fail after); staging document height equals the viewport after deploy | – |

## Execution Context

- Plan approved: user, 2026-12-21 ("kalau gagal atau ada bug lagi kita langsung fix"; Plan stop, flow §5)
- Execution mode: 1 (after the Plan stop; flow §5)
- Transport: inline
- Main executor: claude:opus (this session)
- Code reviewer: codex:gpt-6-luna medium
- Review cap: 5
- Finish: push + PR + CI check + merge + Promote + staging deploy (user instruction, 2026-12-21)
- Team mode: team
- Positions: SA=n/a; ARC=n/a; BE=n/a; FE=mikaeladityan; QA=mikaeladityan

## Ledger

Format: `docs/ai-development-flow.md` §7. Each position adds a `self-review <code>` row before
its hand-off.

| Stage | Task | Agent:model | Commit in → out | Command | Exit | Evidence |
|---|---|---|---|---|---|---|
| execute | T1 | claude:opus | dc85bd8b → 3bb267c6 | `bun run --cwd apps/web test:ui src/test/ticket/ticket-create-page.test.tsx` | 1 → 0 | 1 failed → 20 passed |
| execute | T1 fix (r1) | claude:opus | 3bb267c6 → f3a6f102 | same command; also run once with `relative` removed | 0 | 20 passed; 1 failed without the fix |
| self-review FE | T1 | claude:opus | dc85bd8b → 40800752 | `frontend-security-review` on the own diff | 0 | no finding (`docs/reviews/2026-12-21-ticket-create-overflow-fe-security.md`) |
| verify | all | claude:opus | 40800752 | `apps/web gate`; `apps/web test:ui`; `check:security` | 0 | gate exit 0; 768 UI tests pass; security PASS (1 scope) |

## Record

Bug: on staging `/ticket/new` (1111 × 797 viewport) the document is 852 px high, so the whole shell scrolls 55 px and a grey band shows under the sidebar.
Repro: sign in, open `/ticket/new`, read `document.scrollingElement.scrollHeight` (852) against `innerHeight` (797). `/ticket/assignment` and `/department` give 797.
Root cause: the fields container of `ticket-create-page.tsx` has `overflow-y-auto` and no position. The compact `FileDropzone` renders a `sr-only` legend and a `sr-only` count label (`position: absolute`). Their containing block is outside the scroller, so the scroller does not clip them — evidence: in the live page, `position: relative` on the container changes the height from 852 to 797.
Fix: `relative` on the fields container (`3bb267c6`).
Test: `ticket-create-page.test.tsx` asserts that the `sr-only` legend and count label of Lampiran sit inside the scroller and that the scroller is `relative`. It fails without the fix (1 failed, 19 passed) and passes with it (20 passed). jsdom has no layout, so the staging height check after deploy is the layout proof.
Security: none — checked: one CSS class and one test. No data, request, auth, or user-input rendering changed.
Review: `docs/reviews/2026-12-21-ticket-create-overflow-code-r1.md` (REVISE at `3bb267c6`), `-r2.md` (REVISE at `f3a6f102`, writing only), `-r3.md` (APPROVED at `40800752`)
Verification: on `40800752`: `apps/web gate` exit 0; `apps/web test:ui` 88 files, 768 passed; `check:security` PASS (6 changed files, 1 security scope). Build not run: no route, config, or dependency change.
QA report: not required — Bug tier (`docs/qa/README.md` → When a report is required: "Fast, Bug: Not required").
Lessons: L016 repeat (a background `codex exec` waited on open stdin); no new lesson.
