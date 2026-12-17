# Audit #148: decisions for items A12 to A18 and the lessons fold (track T4)

Date: 2026-12-18. Branch: `docs/audit-148-rules-lessons`. Base: `main` at 0b1dc0e.
Source: issue #148 (audit of `apps/api/` and `packages/shared/` against the `backend-*` skills).
Plan: `docs/plans/2026-12-18-audit-148-rules-lessons.md`.

Authority: on 2026-12-18 the user said "selesaikan semuanya hingga merge" and "jangan ada konfirmasi karena saya afk".
Each decision below is an orchestrator decision under the user's AFK instruction (2026-12-18), reversible.
The rule used: (1) the behavior the module docs state; (2) else no breaking change for `apps/web` or the wire contract;
(3) else the smallest change. The user did not choose any row below.

## Decisions

| Item | Decision | Reason | Where recorded |
|---|---|---|---|
| A12 (H01) | Keep the code. Named exception EX-H01. | The shapes are a wire contract. A change breaks `apps/web` (H06). Rule 2. | `rules.md` → Named exceptions; `rules/api.md` H01 |
| A12 (R005 regex) | Docs only. The R005 row of `rules.md` and `rules/api.md` state the regex `^(RequestCreate\|RequestUpdate)`. No checker code change. | A tighter regex fails on the shipped schemas that EX-H01 accepts. The task scope has no product or checker code. | `rules.md` → Checker codes |
| A13 (E03, H05) | Keep 409. Named exception EX-H05 for `category` and `holiday`. | `docs/modules/category/api.md` and `docs/modules/holiday/api.md` state 409 (`CATEGORY_NAME_TAKEN`, `HOLIDAY_DATE_TAKEN`). Rule 1. `integration-client` keeps 400. | `rules.md`; `rules/api.md` H05 |
| A14 (A06) | Keep the mounts. Named exception EX-A06 for `/persons`, `/tickets/dashboard`, `/target-defaults`, `/notifications`. | The URLs do not change. `/tickets/dashboard` must mount before `/tickets/:number`. The smallest change is no change. Rule 3. | `rules.md`; `rules/architecture.md` A06 |
| A15 (E01) | Keep `invalid_request`. Named exception EX-E01 for the back-channel logout handler. | It is the OIDC protocol error code of Back-Channel Logout 1.0. Renaming it to `INVALID_LOGOUT_TOKEN` changes a protocol answer. Rule 2. | `rules.md`; `rules/architecture.md` E01 |
| A16 | Corrected the merged OWASP line into six rows (API3, API4, API6, API7, API9, API10). | `backend-security-review`: one row per item, "Never drop a line". The correction is marked with its date and runs no new check. | `docs/reviews/2026-12-17-frm-audit-gaps-be-security.md` |
| A17 | Closed with one cross-model delta round: r7, APPROVED, no finding, slices A (production) and B (tests). | The r6 record ended at REVISE and the disposition has no user decision. The delta round is the second option of item A17. No code defect to hand to T1. | `docs/reviews/2026-12-18-it-calendar-be-code-r7.md` |
| A18 D04 | Accepted. No edit of the applied migration (D01). | See "D04 and D13" below. | this file |
| A18 D13 | Accepted. No edit of the applied migration (D01). | See "D04 and D13" below. | this file |
| A18 other (D02, D09, G14, G07, G11, T05, T06, T07) | Not in this track. | The task names only D04 and D13 for item A18. The other lines belong to the code tracks. | n/a |
| Lessons: six missing ids | Recorded in the lessons index: L051, L058, L114, L124, L171, L172 have no row in any commit. | No commit holds a row or a file for them. L171 and L172 were already explained. | `docs/lessons/README.md` |
| Lessons: fold | 21 lessons folded (L179 to L181, L183 to L200). 6 stay active (L182, L201 to L205). | Each folded rule already stood as a line with its id in the owner file. The six kept lessons have no owner line that cites their id yet. 6 active is below the threshold of 15. | `docs/lessons/README.md` |

## D04 and D13 (accepted)

D01 forbids an edit of an applied migration. The two items are small. A new migration for them has no value.

**D04** (rule R010, `apps/api/docs/DATABASE.md` → Timestamps in raw SQL):
`apps/api/prisma/migrations/20261216151533_ticket_assignment/migration.sql:46-48` inserts three seed rows into
`ticket_target_defaults` and writes `updated_at` with a bare `now()`. R010 asks for `NOW() AT TIME ZONE 'UTC'`
because Prisma reads a `timestamp without time zone` value as UTC. A bare `now()` stores the session time zone.
The effect is limited. It touches three rows and one column, written once when the migration ran. The next
update of a row sets `updated_at` through Prisma. If the database session ran in UTC, the stored values are
already right. [Likely: I did not read the time zone of the deployed database.]
Accepted. The checker R010 scans source files, not applied migrations. New migrations must follow R010.

**D13** (lesson L131, `schema-design.md` line 62):
`apps/api/prisma/migrations/20261216155235_ticket_holiday_category/migration.sql:15` has
`CHECK (btrim("name") <> '')` on `holidays.name`. The rule asks for `col ~ '[^[:space:]]'`.
The difference is exact. `btrim(x)` with one argument removes only the space character (U+0020).
A name made of tabs, line feeds, or other whitespace is not empty after `btrim`, so the CHECK accepts it.
The regex needs one character that is not in `[:space:]`, so it refuses a name of only whitespace of any kind.
The API closes the gap before the database: `NameSchema` in `packages/shared/src/holiday/holiday.schema.ts:18`
and `category.schema.ts:12` trims the value, requires `min(1)`, and refuses control characters (tab, LF, CR are
control characters in `noControlCharacters`). A direct SQL insert with a whitespace-only name, such as a no-break space, is
the only path that passes `btrim`. No code path of Ticketing does that. [Certain for the shared schema text; Likely for "no other path".]
Accepted. A later migration on `holidays` may add the regex form in the same file as its other change.

## Lessons fold: table

The skill asks to show this table to the user and stop. The AFK instruction forbids a stop, so the orchestrator
decided (reversible, rule 3: the smallest change; each owner line already exists and cites its id).

| Lesson | Decision | Owner file |
|---|---|---|
| L179 | Fold | `.agents/skills/backend-verify/SKILL.md` |
| L180, L181, L186 | Fold | `.agents/skills/orchestrator/SKILL.md` |
| L183 | Fold | `.agents/skills/backend-database/SKILL.md` |
| L184, L192, L193, L197 | Fold | `.agents/skills/feature-plan/SKILL.md` |
| L185 | Fold | `.agents/skills/backend-endpoint/SKILL.md` |
| L187, L188, L195, L196 | Fold | `docs/ai-development-flow.md` |
| L189, L190 | Fold | `.agents/skills/frontend-route/SKILL.md` |
| L191 | Fold | `.agents/skills/frontend-forms/SKILL.md` |
| L194 | Fold | `docs/conventions/testing-policy.md` |
| L198 | Fold | `.agents/skills/lessons-learned/references/review-lessons.md` |
| L199 | Fold | `.agents/skills/orchestrator/references/review-loop.md` |
| L200 | Fold | `.agents/skills/orchestrator/references/worker-spec.md` |
| L182 | Keep | no owner line cites the id yet (`POLICY.md` states the rule) |
| L201 to L205 | Keep | recent; no owner line cites the ids yet, so a fold needs new lines in `rules.md` and its own review |

No owner line changed in this fold. Each line stood in its file with the lesson id before this branch. The reviewer
compares them word by word with the lesson rule in the index.

QA report: n/a — docs only.
