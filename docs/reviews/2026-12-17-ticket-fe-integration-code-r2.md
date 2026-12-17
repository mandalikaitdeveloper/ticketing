# CODE review r2 — FE takeover integration (dispositions)

Reviewed commit: 619f06e (branch `feature/ticket-fe`)
Reviewer: Codex CLI, model `gpt-6-luna`, effort `medium`, read-only
Scope: the author dispositions of the five r1 findings.

APPROVED

| id | holds? | severity | file:line | reason |
|---|---|---|---|---|
| A1-F1 | Yes | Medium | `apps/web/src/components/layout/sidebar.config.ts:114` | [Certain] The orchestrator fixed this order, and `rbac/ui.md` says its table fixes only each entry’s key. |
| A2-F1 | Yes | Medium | `apps/web/src/features/ticket/components/ticket-fields.tsx:64` | [Certain] The error text has no ID or `aria-describedby` link before or after this change. |
| B1-F1 | Yes | Medium | `apps/web/src/components/layout/sidebar-nav.tsx:69` | [Certain] “Tiket Saya” is a leaf. `isSidebarLeafActive` checks `except`, so it is inactive on `/ticket/worklist`. |
| B2-F1 | Yes | Medium | `apps/web/src/test/layout/use.navigation.test.tsx:44` | [Certain] `effectiveKeys` grants `is_system` accounts non-actor keys, matching the expected destinations. |
| B2-F2 | Yes | Low | `apps/web/src/test/layout/sidebar.permissions.test.ts:81` | [Certain] The paired cases distinguish `category:manage` access from `category:read` alone. |