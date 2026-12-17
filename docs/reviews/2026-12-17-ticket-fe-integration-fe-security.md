# Frontend security evidence — FE takeover integration (menu restore, category options key, AC39 helper text)

Skill: frontend-security-review
Scope: apps/web/src/components/layout/sidebar.config.ts, apps/web/src/features/category/use.category.ts, apps/web/src/features/category/category.queries.ts, apps/web/src/features/ticket/components/ticket-fields.tsx, apps/web/src/features/ticket/ticket.labels.ts, apps/web/src/routeTree.gen.ts (generated), and the tests under apps/web/src/test/layout, apps/web/src/test/category, apps/web/src/test/ticket
Findings: none open.
Remediation: not needed. Checked items:

- FS01 authorization: each restored sidebar entry carries the key of `docs/modules/rbac/ui.md` (Menu): Kalender IT `calendarRead`, Hari Libur `holidayRead`, Kategori `categoryManage`. The keys come from `PERMISSIONS`; no raw string and no role key. The tests show each entry for its key alone and hide it without the key. The backend `requirePerm` stays the boundary; the sidebar is a UX hint.
- FS02, FS07: no token, Web Storage, or cookie code added.
- FA02: no new API call. The category hook still calls only `category.service.ts`.
- FA03: the category hook imports `ticket.queries.ts` (queries, allowed), not a `.service.ts`. The ticket feature does not import the category feature, so no cycle.
- FS03: no `dangerouslySetInnerHTML`, no `eval`. The helper text under Judul is a fixed string rendered as React text.
- FS04: no redirect from user input; the menu urls are fixed paths.
- FS05: no `VITE_*` value added.
- FS06: no new error path; no stack or object dump.
- FS09: no request body, owner, status, or total built on the client. The category invalidation reads no server value as authority.
- FS11: no new URL state; no personal data in a URL.
- Generated route tree: the build regenerated it from the existing route files. The five checked routes (`/holiday`, `/category`, `/it-calendar`, `/ticket/worklist`, `/ticket/dashboard`) keep the `beforeLoad` guards of their own route files.

Re-review: `NODE_OPTIONS=--max-old-space-size=8192 bun run --cwd apps/web gate` (109 files, 675 logic tests pass; conventions 0 error, 0 warn), `bun run --cwd apps/web test:ui` (67 files, 499 tests pass), `bun run --cwd apps/web build` (exit 0), `bun scripts/check-parity.ts --strict` (exit 0). The `check:security` scan output is recorded in the FE report after this commit.
Status: PASS
