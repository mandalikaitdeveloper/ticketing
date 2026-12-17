# QA self-check r1: rev01-gaps-c5-c10 (PR #141)

Source: the independent read-only self-check of the orchestrator (2026-12-17), verdict CHANGES_REQUESTED, 5 findings. Commit checked: f86b054. This is not a QA report of `docs/qa/` (QA is Ragel Listiyono).

| ID | Severity | Finding | Disposition |
|---|---|---|---|
| F1 | medium | No web consumer of `type_category_locked` (ticket `ui.md`). | Rejected (orchestrator, with evidence): `origin/main` `apps/web/src/features` holds only activity-log, auth, integration-client, and me. The ticket edit form exists only on the open FE drafts (#103, #104, #107). The FE builds from `ui.md`. To remove any doubt, the `ui.md` row now names the field, its type, the endpoints, the disabled fields, the exact helper text, the 409 code `TYPE_CATEGORY_LOCKED`, and the behavior of the dialog. |
| F2 | medium | No web consumer of `priority` and no renderer of `priority_dropped` (notification `ui.md`). | Rejected (orchestrator, with evidence): no notification screen exists on `origin/main`. The `ui.md` row now names the field, the label map (`high` to "Tinggi", `medium` to "Sedang", `low` to "Rendah"), and the fallback line "Ada pembaruan pada TKT-{n}" for a null or unknown `priority`. |
| F3 | low | The QA scope of the ticket README stops at AC63 and BR32. | Accepted: now AC1 to AC65 and BR1 to BR33. |
| F4 | low | The QA scope of the department README stops at AC32. | Accepted: now AC1 to AC33 (except AC20) and BR1 to BR23. |
| F5 | low | The QA scope of the notification README stops at AC40 and BR22. | Accepted: now AC1 to AC41 and BR1 to BR23. |

Docs only. No code changed, so no new CODE review round is needed (`.agents/prompt-review.md` rule 4: the CODE approval r4 stays valid).
