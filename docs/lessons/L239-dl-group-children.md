# L239 — Only dt and dd in dl groups

Date: 2026-12-24 · Area: frontend · Source: review · Status: active
Keywords: dl, dt, dd, description-list, separator, pop-in, WCAG-1.3.1, html

## Symptom

CODE track review r1 F2 (fiori-ticket-assignment). The pop-in row put `<span aria-hidden> · </span>` directly inside `dl > div`, beside `dt` and `dd`.

## Cause

The separator was placed where it looked right visually. A `div` that groups a `dl` entry may hold only `dt`, `dd`, and script-supporting elements. The extra `span` breaks the list semantics (WCAG 1.3.1).

## Rule

Put only dt and dd in a dl group div; place a visual separator inside the dd.

## Guard

Test `data-table-pop-in.test.tsx` asserts that every `dl > div` has only `DT` and `DD` element children. Skill line: none yet (skill sync follow-up, plan N9).

## Evidence

Fix `ff83493b`; review `docs/reviews/2026-12-24-fiori-ticket-assignment-code-track-r1.md` F2.
