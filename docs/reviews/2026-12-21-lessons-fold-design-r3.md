# DESIGN review r3 — lessons fold 2026-12-21

- Reviewed commit: `19c08a47e0803a1c1174389f1ca8781708f4767a` (scope-limited round on the r2 fix diff, `.agents/prompt-review.md` rule 5)
- Reviewer: codex-cli 0.179.0, `gpt-6-luna`, effort `medium`, `codex exec -s read-only`, no `git` (L215)

## Reply

Verdict: REVISE
Summary: [Certain] F1 is fixed. F2 remains open because H03 says `assertFitsPgInt` answers 404, but the old rule requires that outcome without establishing that the check applies to body IDs.

Findings:
- id: F2
  severity: medium
  rule: L205
  path: .agents/skills/backend-dev-flow/references/rules.md:127
  evidence: The new sentence includes “a path or body id,” but its preceding context limits H03 to path and query input. The claim that an ID above 2147483647 answers 404 therefore does not clearly cover body IDs.
  fix: State explicitly that `assertFitsPgInt` applies to both path and body IDs mapped to Postgres `integer` columns.

Coverage: Checked the r2 findings and dispositions, the 15-line fix diff, and the specified L201 and L205 sections. Confirmed H02 adds 422 before the write and preserves the no-500 outcome.
Limitations: Did not inspect files beyond the three requested sources or verify helper usage elsewhere.
## Dispositions

- F1 of r2: closed, as the reviewer states.
- F2 (medium): accepted. H03 now has its own MUST sentence: `assertFitsPgInt` on every id from the path or the JSON body that maps to a Postgres `integer` column.
- The review cap and the scope-limited round are used. This last fix has no review round; the PR lists it for the user.
