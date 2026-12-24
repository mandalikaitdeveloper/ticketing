# L238 — Select trigger label fallback

Date: 2026-12-24 · Area: frontend · Source: review · Status: active
Keywords: SelectValue, placeholder, FilterSelect, undefined, label, fallback, select

## Symptom

CODE track review r1 F1 (fiori-ticket-assignment). The URL held `assignee_id` while the staff list was loading. The queue filter trigger read "Staf IT: undefined", and "undefined" in the `Sheet`.

## Cause

T9 replaced `<SelectValue placeholder={label} />` with explicit children `${label}: ${labels[value]}`. Radix shows the placeholder only for an empty value. The old code never had to handle a value with no label. The explicit text has no such fallback.

## Rule

When a select trigger renders custom text, fall back to the placeholder text for a value without a label.

## Guard

Test `ticket-queue.test.tsx` → the staff loading-label case (pending staff with `assignee_id`, desktop and `Sheet`). Skill line: none yet; the `frontend-ui` skill sync follow-up (plan N9) can add it under Select.

## Evidence

Fix `dee058ce`; review `docs/reviews/2026-12-24-fiori-ticket-assignment-code-track-r1.md` F1.
