# Frontend security evidence — FE takeover integration (menu restore, category options key, AC39 helper text)

Skill: frontend-security-review
Scope: apps/web/src/components/layout/sidebar.config.ts, apps/web/src/features/category/use.category.ts, apps/web/src/features/category/category.queries.ts, apps/web/src/features/ticket/components/ticket-fields.tsx, apps/web/src/features/ticket/ticket.labels.ts, apps/web/src/routeTree.gen.ts (generated), and the tests under apps/web/src/test/layout, apps/web/src/test/category, apps/web/src/test/ticket
Scope (browser QA fixes, F1 to F9): apps/web/src/features/ticket/notification/notification.labels.ts, apps/web/src/lib/route-input.ts, apps/web/src/lib/page-head.ts, apps/web/src/lib/query.ts, apps/web/src/components/route-error.tsx, apps/web/src/components/providers/page-title.tsx, apps/web/src/features/auth/auth.sso.ts, apps/web/src/features/auth/use.auth.ts, apps/web/src/features/ticket/use.ticket.ts, apps/web/src/features/ticket/reply/use.reply.ts, apps/web/src/features/ticket/summary/summary.queries.ts, apps/web/src/features/ticket/components/ticket-edit-dialog.tsx, the `head`, `validateSearch`, `loaderDeps`, and `params.parse` options of the route files under apps/web/src/app/(application)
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

Browser QA fixes (F1 to F9), checked items:

- FS06 error leakage: `RouteError` shows a fixed Indonesian text for a `SearchParamError`, a `ZodError`, or an error whose cause is a `ZodError`. The validation JSON with internal field names no longer reaches the screen (F3). The test feeds the three error shapes and asserts that no field name shows.
- FS04 redirects and FS02 tokens: `beginEndSession` and `cancelEndSession` keep one boolean in module memory. No token, no path, and no storage write. `autoSsoLogin` still builds its URL through `ssoLoginUrl` and `isSafeReturnTo`; the new guard only returns early while the logout runs (F8). The failed-logout path clears the flag, so a real expiry still starts the SSO login.
- FS11 URL state: `searchOrDefaults` only drops invalid keys and fills schema defaults. It adds no key and reads no value as authority; the loader sends the parsed result, never the raw search. `paramsOrNotFound` throws `notFound()` before any API call (test: `service.detail` not called).
- FA02: no new API call. The counters refresh (F5b) invalidates a query key; the request still goes through `summary.service.ts`.
- FS09 client trust: the edit dialog (F9) sends the `version` of the reloaded detail, not a value that the user typed. The server still decides the 409.
- F1 date fix: the formatter parses a date string with `new Date(value)` and formats it as text. No HTML and no `dangerouslySetInnerHTML`.
- F4 tab title: `pageHead` builds a plain string from a fixed page name. The ticket number comes from the validated route param (`ParamTicketSchema`), so no markup reaches `<title>`.
- F6 retry policy: a 4xx is no longer retried except 408; 429 keeps its no-retry rule. This lowers the repeat load on a rate-limited API.

Doc and screen alignment (dispatch 5), checked items:

- FS04 and navigation: "Buka Tiket" of the IT calendar uses the router `Link` with the fixed route `/ticket/$number` and `String(detail.number)` from the validated answer. No URL from user input, no open redirect. It still shows only when the server sets `can_open` (FS01: the server decides).
- FS03: the category empty texts, the h1 with the ticket number, and the title-case labels are fixed strings or React text. `ticketNumber(number)` comes from the validated route param. No `dangerouslySetInnerHTML`.
- No new API call, no token or storage code, no `VITE_*` value.

Labels and date picker (dispatch 6), checked items:

- FS03: the two history labels are fixed strings. The new `defaultMonth` prop takes a `Date` from `holidayPickerMonth(year)`, where `year` comes from the validated answer of the holiday list. No user text reaches the calendar.
- FS11 and FA02: no new URL state and no new API call. Without `defaultMonth` the picker behaves as before; a picked date still wins over `defaultMonth`.
- No token, storage, redirect, or `VITE_*` change.

Target default order (dispatch 7), checked items:

- FS01 and FS09: the form still sends only the three hour values. The order rule runs in the shared schema (client) and in the API (BR24); the server decides. A message from a 422 comes from `details` and shows as React text under its field.
- FS06: no code or stack shows. An unmapped failure keeps the fixed root text.
- `form.trigger()` after a first submit validates values the form already holds. No request, no storage, no URL change.

NUL fix of main (dispatch 8, merge `9c9480c`), checked items:

- The shared request schemas of ticket, reply, department, and integration client now refuse U+0000 (`noNul`, `stripControlCharacters`). The web forms use these schemas through `zodResolver` or `.extend()`, so a NUL in a field shows a field message before any request. The web code and the web tests needed no change.
- No new API call, token or storage code, redirect, or `VITE_*` value. The server stays the boundary (FS09).

Browser QA r2 fixes (dispatch 9), checked items:

- FS11 and FS04: `searchOrDefaults` now also guards the reading of the search in every list screen. It only drops invalid keys and fills schema defaults; a dropped value never reaches a request. No redirect, no new URL key.
- FS03 and FA02: history rows show the two target values as React text (the seconds format is a fixed Intl format); no API call changed.
- The dialog focus return stores the focused element in component state and calls `focus()` on it. It reads no user text and writes no storage.
- `accessDenied` in the route context only changes the tab title text. The Akses Ditolak gate (`AppShellGate`) and the backend `requirePerm` are unchanged (FS01: UX hint only).
- Accessible texts are fixed Indonesian strings.

IT calendar on a phone (dispatch 10), checked items: the change is CSS classes only (`grid-cols-[minmax(0,1fr)]`, `min-w-0`, `max-w-full`). No new data, call, storage, or redirect. The ticket title stays React text (AC43), cut by CSS (`truncate`), and the whole title stays in the DOM for the accessible name.

Select keyboard (dispatch 11), checked items: the hidden list input is `readOnly`, takes no user text, and sends nothing; the option values and the `onChange` flow are unchanged (FS09: the form still sends the value that the user picked from the options of the screen). The category columns now depend on `mutateAsync` (no behavior change for the request). No new API call, storage, redirect, or `VITE_*` value.

Indonesian defaults and the assignment form (dispatch 12), checked items: the changes are fixed Indonesian strings and one form schema. The schema only decides which form values the screen refuses; it adds no request and no new field. The server still validates the assign, reassign, and priority bodies (FS09). No token, storage, redirect, or `VITE_*` change.

Checked after review rounds 2 and 3: the target error of the assignment dialog is a fixed Indonesian string put on the field that failed (`target_date` or `target_time`); the date and time patterns (`DATE_PATTERN`, `TIME_PATTERN`) are anchored and have no user-controlled regex input; the English-text scanner runs in tests only.

`bun audit` reports two moderate `minimatch` advisories (GHSA-g3hv-75wg-m249, GHSA-c859-jr93-m5j4). They are the accepted risk of #153 (`docs/plans/2026-12-17-minimatch-advisory.md` → Accepted risk): dev tools only (`archunit`, `ts-morph`), no product source imports them, and no override is safe. `apps/web` ships neither package.

Final fixes (dispatch 14), checked items: the holiday loader redirects to `/holiday` without a year when the API refuses it with 422. The target is a fixed same-origin path with no user value, so it is not an open redirect (FS04). The ticket tab title for a bad number is a fixed string and no longer echoes the URL param (FS11). The sticky classes and the radio tests change no data flow. The audit record is `docs/reviews/2026-12-17-ticket-fe-sop-audit-r2.md`.

Full SOP audit (dispatch 13), checked items: the changes are fixed Indonesian strings, `variant`, `readOnly`, and `Tooltip` props, a split of one key-fact group, and a file move with no logic change. The target-default fields are now `readOnly` without the manage key; the save and the route guard are unchanged (FS01: UX only). The holiday delete error no longer shows the API message (FS06). No new call, storage, redirect, or dependency. The audit record is `docs/reviews/2026-12-17-ticket-fe-sop-audit-r1.md`.

Re-review: final fixes run (latest): `NODE_OPTIONS=--max-old-space-size=8192 bun run --cwd apps/web gate` (117 files, 752 logic tests pass; conventions 0 error, 0 warn), `bun run --cwd apps/web test:ui` (72 files, 624 tests pass), `bun run --cwd apps/web build` (exit 0, `routeTree.gen.ts` unchanged), `bun scripts/check-parity.ts --strict` (exit 0), `verify-greps.ts --include-ui` (no hit, 17 851 added lines), `bun run check:workflow` (0 error), `bun audit` (2 moderate `minimatch` advisories, the accepted risk of #153). Earlier, full SOP audit run: `NODE_OPTIONS=--max-old-space-size=8192 bun run --cwd apps/web gate` (117 files, 744 logic tests pass; conventions 0 error, 0 warn), `bun run --cwd apps/web test:ui` (72 files, 617 tests pass), `bun run --cwd apps/web build` (exit 0, `routeTree.gen.ts` unchanged), `bun scripts/check-parity.ts --strict` (exit 0), `verify-greps.ts --include-ui` (no hit, 17 747 added lines), `bun audit` (2 moderate `minimatch` advisories in the API dev tools, not in `apps/web`). Earlier, Indonesian defaults and N5, review rounds run: `NODE_OPTIONS=--max-old-space-size=8192 bun run --cwd apps/web gate` (117 files, 743 logic tests pass; conventions 0 error, 0 warn), `bun run --cwd apps/web test:ui` (72 files, 613 tests pass), `bun run --cwd apps/web build` (exit 0, `routeTree.gen.ts` unchanged), `bun scripts/check-parity.ts --strict` (exit 0). Earlier, Indonesian defaults and N5 first run: `NODE_OPTIONS=--max-old-space-size=8192 bun run --cwd apps/web gate` (116 files, 733 logic tests pass; conventions 0 error, 0 warn), `bun run --cwd apps/web test:ui` (72 files, 613 tests pass), `bun run --cwd apps/web build` (exit 0, `routeTree.gen.ts` unchanged), `bun scripts/check-parity.ts --strict` (exit 0). Earlier, select keyboard run: `NODE_OPTIONS=--max-old-space-size=8192 bun run --cwd apps/web gate` (115 files, 727 logic tests pass; conventions 0 error, 0 warn), `bun run --cwd apps/web test:ui` (72 files, 608 tests pass), `bun run --cwd apps/web build` (exit 0, `routeTree.gen.ts` unchanged), `bun scripts/check-parity.ts --strict` (exit 0). The `Command` and the list of the selects now get the field label as their accessible name (a fixed or caller string, rendered as text). Earlier, IT calendar phone layout run: `NODE_OPTIONS=--max-old-space-size=8192 bun run --cwd apps/web gate` (115 files, 727 logic tests pass; conventions 0 error, 0 warn), `bun run --cwd apps/web test:ui` (71 files, 591 tests pass), `bun run --cwd apps/web build` (exit 0, `routeTree.gen.ts` unchanged), `bun scripts/check-parity.ts --strict` (exit 0). Earlier, QA r2 fixes: `NODE_OPTIONS=--max-old-space-size=8192 bun run --cwd apps/web gate` (115 files, 727 logic tests pass; conventions 0 error, 0 warn), `bun run --cwd apps/web test:ui` (70 files, 581 tests pass), `bun run --cwd apps/web build` (exit 0, `routeTree.gen.ts` unchanged), `bun scripts/check-parity.ts --strict` (exit 0). Earlier, after the merge of main `b4140f0`: `NODE_OPTIONS=--max-old-space-size=8192 bun run --cwd apps/web gate` (114 files, 723 logic tests pass; conventions 0 error, 0 warn), `bun run --cwd apps/web test:ui` (69 files, 529 tests pass), `bun run --cwd apps/web build` (exit 0, `routeTree.gen.ts` unchanged), `bun scripts/check-parity.ts --strict` (exit 0), `bun run check:security` (PASS, 348 changed files, 1 security scope). Earlier, target default order run: `NODE_OPTIONS=--max-old-space-size=8192 bun run --cwd apps/web gate` (113 files, 723 logic tests pass; conventions 0 error, 0 warn), `bun run --cwd apps/web test:ui` (69 files, 529 tests pass), `bun run --cwd apps/web build` (exit 0, `routeTree.gen.ts` unchanged), `bun scripts/check-parity.ts --strict` (exit 0). Earlier, labels and picker run: `NODE_OPTIONS=--max-old-space-size=8192 bun run --cwd apps/web gate` (113 files, 715 logic tests pass; conventions 0 error, 0 warn), `bun run --cwd apps/web test:ui` (69 files, 523 tests pass), `bun run --cwd apps/web build` (exit 0, `routeTree.gen.ts` unchanged), `bun scripts/check-parity.ts --strict` (exit 0). The picker month comes from `parseISO` of a value that the form already holds, or from `holidayPickerMonth`; a year that is not a finite number gives no month (no crash). Earlier, alignment run: `NODE_OPTIONS=--max-old-space-size=8192 bun run --cwd apps/web gate` (113 files, 711 logic tests pass; conventions 0 error, 0 warn), `bun run --cwd apps/web test:ui` (69 files, 515 tests pass), `bun run --cwd apps/web build` (exit 0, `routeTree.gen.ts` unchanged), `bun scripts/check-parity.ts --strict` (exit 0). Earlier, browser QA fixes: `NODE_OPTIONS=--max-old-space-size=8192 bun run --cwd apps/web gate` (113 files, 710 logic tests pass; conventions 0 error, 0 warn), `bun run --cwd apps/web test:ui` (69 files, 509 tests pass), `bun run --cwd apps/web build` (exit 0, `routeTree.gen.ts` unchanged), `bun scripts/check-parity.ts --strict` (exit 0), `bun run check:security` (PASS, 319 changed files, 1 security scope; `origin/main` taken from the local ref because `git fetch` had no network). Earlier integration run: `NODE_OPTIONS=--max-old-space-size=8192 bun run --cwd apps/web gate` (109 files, 675 logic tests pass; conventions 0 error, 0 warn), `bun run --cwd apps/web test:ui` (67 files, 499 tests pass), `bun run --cwd apps/web build` (exit 0), `bun scripts/check-parity.ts --strict` (exit 0). The `check:security` scan output is recorded in the FE report after this commit.
Status: PASS
