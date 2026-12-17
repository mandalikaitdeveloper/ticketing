# CODE review r1 — FE takeover integration (merge resolutions and new commits)

Reviewed commit: 860a068 (branch `feature/ticket-fe`)
Reviewer: Codex CLI, model `gpt-6-luna`, effort `medium`, read-only (roster answer of the task prompt)
Builder: Claude Code (Sonnet 5.5)
Round: 1. Four of five slice replies are verdicts; slice B first returned BLOCKED (unread), so it was split in B1 and B2 and run again.

Slices (at most 10 files each):

| Slice | Files | Diff or specs (scratch) |
|---|---|---|
| A1 | `sidebar.config.ts`, `routeTree.gen.ts`, four layout tests | `/tmp/rbac/fe-int/review-a1.diff` |
| A2 | `category.queries.ts`, `use.category.ts`, `ticket-fields.tsx`, `ticket.labels.ts`, two tests | `/tmp/rbac/fe-int/review-a2.diff` |
| B (first run) | merge resolutions, 10 files | BLOCKED: only 3 files read. Treated as unread |
| B1 | `sidebar.config.ts`, `sidebar-nav.tsx`, `topbar.tsx`, two tests | `/tmp/rbac/fe-int/review-b.diff` |
| B2 | five layout tests | same |

## Verdicts and dispositions

### A1 — REVISE (1 medium), disposition: rejected

- F1 (medium, FS01) `sidebar.config.ts:114`: the order of "Pengaturan" is Departemen, Target Bawaan, Hari Libur, Kategori, but `docs/modules/rbac/ui.md` lists Departemen, Kategori, Hari libur, Target default.
  - **Rejected.** The task prompt of the orchestrator fixes the order "Departemen, Target Bawaan, Hari Libur, Kategori (order from the S8 report)". `docs/modules/rbac/ui.md` says (line 60) that it "fixes only the key of each entry"; the order in that table is not a rule. Each entry has the key that the table names. A change of order needs a decision of the orchestrator, not of this branch.

### A2 — REVISE (1 medium), disposition: rejected

- F1 (medium, FU01) `ticket-fields.tsx:64`: `aria-describedby="ticket-title-hint"` on `InputForm` replaces the link to the error text.
  - **Rejected with evidence.** `InputForm` (`apps/web/src/components/ui/form/input.tsx:51-55`) spreads `{...props}` to `<Input>` and sets no `aria-describedby` of its own; the error text has no id and no link before or after this change. The override removes no existing link. The same pattern is in use on `description` in the same file (`aria-describedby="ticket-password-hint"`). Linking the error text is a change of `InputForm` and is outside this task.

### B (first run) — BLOCKED

Only three of ten files were read. A `BLOCKED` reply is unread. The slice was split in B1 and B2.

### B1 — REVISE (1 medium), disposition: rejected

- F1 (medium, FQ01) `sidebar-nav.tsx:21`: `branchIsActive` ignores `item.except`, so on `/ticket/worklist` "Tiket Saya" shows as active together with "Antrean Saya".
  - **Rejected with evidence.** `branchIsActive` (line 22) runs only for entries with children (line 117). "Tiket Saya" is a leaf: `LeafItem` uses `isSidebarLeafActive` (line 69), which returns false when a path of `except` matches (`sidebar.config.ts`, `isSidebarLeafActive`). No entry in `SIDEBAR_GROUPS` has children. `sidebar.active-path.test.ts` covers the sibling paths.

### B2 — REVISE (1 medium, 1 low), disposition: rejected

- F1 (medium, FQ01) `use.navigation.test.tsx:35`: the `is_system` case has no permission keys, so it cannot expect `/ticket/assignment`, `/it-calendar`, and others.
  - **Rejected with evidence.** An `is_system` session bypasses the key check in `usePermissions` (BR8, existing test name and comment). The case passes: `bun run --cwd apps/web test:logic src/test/layout` is green after the change (`/tmp/rbac/fe-int/layout2.txt`), and the case fails when an entry is missing (`layout1.txt`: the first run showed the missing `/it-calendar`, `/holiday`, `/category`).
- F2 (low, FQ01) `sidebar.permissions.test.ts:79`: the `category:read` case alone cannot tell the gate from a general hide.
  - **Rejected.** The pair of cases does tell them apart: `category:manage` alone shows "Kategori" (previous case), `category:read` alone hides it. This is the gate under test.

## Result

No accepted finding. No code change follows from r1. Verdict of the loop: five REVISE findings rejected with evidence, none open that the evidence supports. The reviewer's slice B returned BLOCKED once; the rerun returned findings, not an APPROVED.

**Candidate lessons**

- A reviewer prompt for a slice of ten files with long test files makes `gpt-6-luna` at `medium` stop early (BLOCKED). Use slices of at most five files for layout code and tests.
- A review spec must say which doc rows are binding and which are provisional (`rbac/ui.md` line 60), or the reviewer reads the order of a table as a rule.
