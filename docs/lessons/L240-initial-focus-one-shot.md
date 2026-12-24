# L240 — Initial focus moves once

Date: 2026-12-24 · Area: frontend · Source: review · Status: active
Keywords: focus, autofocus, onOpenAutoFocus, dialog, useEffect, ref, one-shot, 422

## Symptom

CODE track review r1 F4 (fiori-ticket-assignment). The focus was on the dialog background, and a submit failed with 422. The assign dialog then moved the focus to PIC again.

## Cause

The effect that moves the focus to PIC when the staff list arrives ran on every change of `picDisabled`. The ref to the dialog element stayed set after the first move. A later enable, after `busy` ended, matched the condition again.

## Rule

Make a delayed initial-focus move one-shot: clear its target ref after the move or a user blur.

## Guard

Test `assignment-dialog.test.tsx` → "keeps focus on the dialog background after a failed submit with cached staff". The hook `use-initial-pic-focus.ts` clears the ref after the move and on blur. Skill line: none yet (skill sync follow-up, plan N9).

## Evidence

Fix `ad693fa8`, extracted in `c1985b54`; review `docs/reviews/2026-12-24-fiori-ticket-assignment-code-track-r1.md` F4.
