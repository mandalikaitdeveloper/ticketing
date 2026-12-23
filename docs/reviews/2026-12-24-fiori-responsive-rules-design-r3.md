# DESIGN review r3: fiori-responsive-rules

Reviewed commit: 14259a60 (fix commit aa87b787; 14259a60 adds only the r2 record) · Delta: be7fc9ed..aa87b787 · Stage: DESIGN (workflow-docs review)
Reviewer: AGY CLI 1.6.3, model `gemini-4-neon-high`, `--mode plan --sandbox`

Verdict: APPROVED. No high or medium finding. The loop ends here (round 3 of cap 3).

## Dispositions

- F1 (low, DS-F02 sentence of 30 words in DESIGN.md and the json twin): accepted, deferred. An edit now voids this approval at the cap. The first commit of the next branch that touches DESIGN.md splits it.
- F2 (low, ADR 0028 Mermaid label "header action"): accepted, deferred with F1.


## Reviewer reply

Verdict: APPROVED
Summary: All six round-2 findings (s1 F1, s1 F2, s2 F1, s2 F2, s2 F3, s3 F1) are fixed across the nine files in `/tmp/fiori-rules/delta3.diff`, including the medium `DS-B02` footer-placement contradiction. Two low-severity defects remain (a 30-word descriptive sentence in `DS-F02` and a stale `header action` shorthand in the `ADR 0028` Mermaid diagram), with no high or medium findings open.

Findings:
- id: F1
  severity: low
  rule: STE-7, DS-F02, DS-L08
  path: docs/DESIGN.md:601-603
  evidence: The added sentence in `DS-F02` (`docs/DESIGN.md:601-603` and its twin at `docs/design.rules.json:324`) reads `Below \`lg\`, DS-L08 changes this layout: filters sit in a \`Sheet\`, a phone shows object-cell cards, and on a phone the primary action sits in the sticky bottom action bar.` It contains 30 words, exceeding the 25-word descriptive sentence maximum (`docs/conventions/writing-standard.md` Rule 7). Listing `a phone shows object-cell cards` right after the colon also omits the `md`-to-`< lg` card fallback when a table overflows (`DS-L08`, `docs/DESIGN.md:348-350`).
  fix: Split the sentence in both `docs/DESIGN.md:601-603` and `docs/design.rules.json:324` into two descriptive sentences of 25 words or fewer, e.g., `Below \`lg\`, DS-L08 changes this layout: filters sit in a \`Sheet\`, and object-cell cards replace a phone or overflowing table. On a phone, the primary action sits in the sticky bottom action bar.` (20 words and 13 words).

- id: F2
  severity: low
  rule: DS-B02, DS-L08
  path: docs/architecture/0028-responsive-fiori-merge.md:39
  evidence: The delta updates the `Band md to below lg` decision at `docs/architecture/0028-responsive-fiori-merge.md:18` to `Page actions stay in the header and finishing actions in the footer (DS-F02, DS-B02).` for s2 F1, but the Mermaid summary diagram in the same file at line 39 still reads `Band md to lg: fitting table or cards, header action`, leaving the twin summary out of sync with line 18 and `DS-B02`.
  fix: Update `docs/architecture/0028-responsive-fiori-merge.md:39` to `Band md to lg: fitting table or cards, header and footer actions`.

Round-2 check:
- s1 F1: fixed — `DS-F02` (`docs/DESIGN.md:601-603`, `docs/design.rules.json:324`) now qualifies the below-`lg` layout via `DS-L08` rather than only the phone primary action (new low-severity sentence-length and `md`-to-`< lg` card wording detail tracked in F1).
- s1 F2: fixed — `docs/design.rules.json:300` now states `A worklist has no filter row (DS-F02).`, matching `docs/DESIGN.md:358-359` and `DS-F02`.
- s2 F1: fixed — `.agents/skills/frontend-design/SKILL.md:119-120`, `actions-and-messages.md:40-41`, `component-map.md:19`, `responsive.md:61-62`, `docs/DESIGN.md:353-354`, `docs/architecture/0028-responsive-fiori-merge.md:18`, and `docs/design.rules.json:300` all state that page actions stay in the header and finishing actions in the footer from `md` (`DS-B02`, `DS-F02`) (non-normative Mermaid shorthand tracked in F2).
- s2 F2: fixed — `.agents/skills/frontend-design/references/list-and-table.md:117-118` splits the 23-word sentence into `Plan about 8 columns at full width.` (7 words) and `Plan 3 to 5 columns in a narrow panel or from \`md\` to below \`lg\`.` (14 words).
- s2 F3: fixed — `.agents/skills/frontend-design/references/responsive.md:90,94-96` splits step 2 (`Open its detail. Go back.`) and step 4 into single-instruction sentences of 2 to 7 words each.
- s3 F1: fixed — `.agents/skills/frontend-forms/references/server-errors-and-dialogs.md:110-111` shortens the procedural sentence to 19 words (`When dirty and the user presses Escape, X, or "Batal", open a \`ConfirmDialog\` "Buang isian?" with the verb "Buang".`).

Coverage: Read [delta3.diff](file:///tmp/fiori-rules/delta3.diff) in full (161 lines, covering 9 modified files), [2026-12-24-fiori-responsive-rules-design-r2.md](file:///Users/mandalika/Documents/Mandalika/ticketing/docs/reviews/2026-12-24-fiori-responsive-rules-design-r2.md), [2026-12-24-fiori-responsive-rules.md](file:///Users/mandalika/Documents/Mandalika/ticketing/docs/plans/2026-12-24-fiori-responsive-rules.md), and [writing-standard.md](file:///Users/mandalika/Documents/Mandalika/ticketing/docs/conventions/writing-standard.md). Opened surrounding context in all nine changed files ([SKILL.md](file:///Users/mandalika/Documents/Mandalika/ticketing/.agents/skills/frontend-design/SKILL.md#L90-L160), [actions-and-messages.md](file:///Users/mandalika/Documents/Mandalika/ticketing/.agents/skills/frontend-design/references/actions-and-messages.md#L1-L80), [component-map.md](file:///Users/mandalika/Documents/Mandalika/ticketing/.agents/skills/frontend-design/references/component-map.md#L1-L60), [list-and-table.md](file:///Users/mandalika/Documents/Mandalika/ticketing/.agents/skills/frontend-design/references/list-and-table.md#L95-L145), [responsive.md](file:///Users/mandalika/Documents/Mandalika/ticketing/.agents/skills/frontend-design/references/responsive.md#L1-L110), [server-errors-and-dialogs.md](file:///Users/mandalika/Documents/Mandalika/ticketing/.agents/skills/frontend-forms/references/server-errors-and-dialogs.md#L90-L113), [DESIGN.md](file:///Users/mandalika/Documents/Mandalika/ticketing/docs/DESIGN.md#L320-L390), [DESIGN.md](file:///Users/mandalika/Documents/Mandalika/ticketing/docs/DESIGN.md#L490-L695), [0028-responsive-fiori-merge.md](file:///Users/mandalika/Documents/Mandalika/ticketing/docs/architecture/0028-responsive-fiori-merge.md#L1-L90), [design.rules.json](file:///Users/mandalika/Documents/Mandalika/ticketing/docs/design.rules.json#L285-L345), [design.rules.json](file:///Users/mandalika/Documents/Mandalika/ticketing/docs/design.rules.json#L455-L490)) plus cross-checked [floorplans.md](file:///Users/mandalika/Documents/Mandalika/ticketing/.agents/skills/frontend-design/references/floorplans.md#L1-L150) and [object-and-form.md](file:///Users/mandalika/Documents/Mandalika/ticketing/.agents/skills/frontend-design/references/object-and-form.md#L110-L160) for `DS-L08`/`DS-F02`/`DS-B02` alignment. Counted words and checked STE rules on every added or modified English sentence, verified all cited rule IDs, and inspected JSON escaping on both changed `docs/design.rules.json` lines.
Limitations: Shell commands were prohibited per the tool rule, so `git diff be7fc9ed..aa87b787`, checked-out commit `14259a60`, and automated `JSON.parse` validation of `docs/design.rules.json` could not be verified by command execution.
