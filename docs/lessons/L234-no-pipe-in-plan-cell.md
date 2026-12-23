# L234 — A pipe in a plan table cell broke the task graph

Date: 2026-12-23 · Area: docs · Source: review · Status: active
Keywords: pipe, table, cell, plan, design-board, rg, alternation

## Symptom

`render-board.ts --plan` warned: `T15: Depends "b8ccd9" ... is not a task id or range`. The T15 Verification held `rg -n -i "6f9fbc\|b8ccd9" ...`. PLAN review r1 (F2) reported the same and noted that ripgrep reads `\|` as a literal pipe.

## Cause

`plan-graph.ts` splits a table row on every `|`, also an escaped one, so the cell shifted into `Depends`. The command was written with grep alternation habits; ripgrep uses `|` unescaped, so the escaped form also matched nothing.

## Rule

Never put a pipe character inside a plan table cell; write alternation as rg -e a -e b.

## Guard

`feature-plan/SKILL.md` → Task rules, `Verification` row: no pipe character inside a cell; use `rg -e a -e b` (L234). The board render warns on the shifted cell.

## Evidence

`docs/reviews/2026-12-24-fe-fiori-foundation-plan-r1.md` finding F2; the board warning before the fix commit.
