# L185 — Read the answer after history

Date: 2026-12-17 · Area: backend · Source: review · Status: active
Keywords: response, mutation, history, ticket_changes, _count, stale, reclassified, DETAIL_SELECT

## Symptom

QA finding Q1 of `docs/qa/2026-12-17-rev01-gaps-c5-c10.md`: `POST /api/app/tickets/:number/change-type` answered `type_category_locked: false` after the first reclassify. The next `GET` answered `true`.

## Cause

`changeTicketType` read the ticket with `DETAIL_SELECT` before it wrote the `reclassified` row. The filtered `_count` behind `type_category_locked` therefore missed the new row. `rejectTicket` already read the ticket again after its history row.

## Rule

When a mutation answer holds a field derived from history rows, read the record after the history write.

## Guard

A step 3 line in `.agents/skills/backend-endpoint/SKILL.md` → Steps; the test on the answer of the first reclassify in PR #146.

## Evidence

`docs/qa/2026-12-17-rev01-gaps-c5-c10.md` → Findings Q1; fix in PR #146 (`2988db2`).
