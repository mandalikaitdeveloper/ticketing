# Frontend security evidence — ticket-kanban

Skill: frontend-security-review
Scope: apps/web/src/features/ticket/board, apps/web/src/features/ticket/components/ticket-detail-page.tsx, apps/web/src/features/ticket/components/ticket-section-nav.tsx, apps/web/src/features/ticket/work/components/resolve-dialog.tsx, apps/web/src/features/ticket/work/components/work-text-dialog.tsx, apps/web/src/app/(application)/ticket/$number.tsx. Diff reviewed: `6c8fbec4..e0f96d54`, then the fixes `e0f96d54..ec84337f`, then the CODE review r1 fixes `ecae6b92..e74c0c0c`.
Findings: 1 medium and 2 low, all fixed. No high finding.
1. F1 (low, FS06) `apps/web/src/features/ticket/board/board.errors.ts`, `boardErrorText`. A failed board write that is not an `ApiClientError` (for example a network failure) put the raw browser text, such as "Failed to fetch", in the error toast. Disposition: accepted, fixed in `ec84337f`.
2. F2 (low, FF05) `apps/web/src/features/ticket/board/components/column-dialog.tsx` and `quick-add.tsx`. A 422 with no detail for a field showed nothing. Disposition: accepted, fixed in `ec84337f`.
3. F3 (medium, FS01, BR3) `apps/web/src/features/ticket/components/ticket-detail-page.tsx` and `work/components/resolve-dialog.tsx`. A write answer or a rollback updated the cached board, so a cached board could show after a 403 or 404 of the GET. CODE review fe r1 found it (A-F1, B-F5, C-F1, C-F2); the first pass of this security review missed it. Disposition: accepted, fixed in `51fa7604`.
Remediation: Applied.
1. F1: `boardErrorText` returns "Terjadi kesalahan. Silakan coba lagi." for an error that is not an `ApiClientError`.
2. F2: for a 422 that maps to no field, the column dialog sets a root form error and the quick add sets an error on `card_title`: "Perubahan tidak dapat disimpan. Coba lagi.".
3. F3: the cache holds server answers only and each carries `readAt`, the time of its GET. A write answer keeps the old `readAt` and never replaces a refused read. The tab and the resolve warning count only a GET answer of this visit or this opening. Pending moves show as a projection on top, with no rollback snapshot.
Re-review: Done on `bb8b2ee4` (`e74c0c0c` plus one test-only commit).
- F1, F2: fixed in `ec84337f`; their tests failed before the fix and pass after it.
- F3: `board-visit.test.tsx` and `resolve-dialog-board.test.tsx` failed before `51fa7604` (6 tests) and pass after it.
- Write controls that stay open when the board turns read only now show the reason and send nothing (`e74c0c0c`).
- Added lines of `ecae6b92..e74c0c0c`: no new API call, endpoint, permission key, storage, redirect, HTML rendering, env read, or `console` call. No change to auth code, shared components, or dependencies.
- `bun run --cwd apps/web gate`: exit 0 (912 logic tests, 10 arch tests, conventions 0 error, 3 warn).
- `bun run --cwd apps/web test:ui src/test/ticket`: exit 0 (478 tests).
- `verify-greps.ts --include-ui`: exit 0, "no hit (6a-6i, 3449 added line(s))".
Status: PASS

## Entry points

Each call goes component → hook (`use.board.ts`) → `board.service.ts` → `apiFetch` → `board.route.ts`. The `be` routes are in this branch, so the keys were compared with the real routes.

| Entry | Calls | Backend keys |
|---|---|---|
| Ticket detail (tab "Papan"), resolve dialog | `GET /tickets/:number/board` | `ticket:read-all` or `ticket:read-assigned`; the UI sends no GET without one of them |
| Create board, column add, rename, move, done, delete | `POST` / `PATCH` / `DELETE` under `/board` and `/board/columns` | `ticket:work` or `ticket:assign` |
| Card add, update, move, delete | `POST` / `PATCH` / `DELETE` under `/board/cards` | `ticket:work` or `ticket:assign` |

## Checked, no issue

- Authorization: the route guard of `ticket/$number` is unchanged. The tab and the read use the two read keys of the backend. Write controls follow the server field `can_edit` (`ui.md` → Elements), which the service computes from the `boardEdit` scope and the write window. This replaces `<Can>` on purpose, because a key alone does not decide the write. The tab has no sidebar entry.
- Tokens and transport: no Web Storage, no store write on the server, no new `fetch`; all calls go through `apiFetch`.
- Integrity: requests hold only user input, ids, and the fixed last position of "Paling bawah". No owner, `is_done`, progress, or total goes to the API. No schema of the contract has `idempotency_key`.
- URL data: the only new URL value is the hash `papan`.
- Rendering: no `dangerouslySetInnerHTML`, no `href` from user data, no `eval`. A test renders HTML in a column name and a card title as text (AB8).
- Redirects, env, uploads, downloads, print: not touched.

### Coverage (owasp.md)
- Idempotency: n/a: no board request schema has `idempotency_key`. CODE review r1 showed that two forms did not block a second submit (the move dialog, and the quick add after it closed and opened again); both do since `e74c0c0c`, with tests. "Buat papan" is disabled once the pending state renders, and the API refuses a second board. A card add that is sent again after a lost answer can still make a second card.
- Race conditions: found: F3. All writes of one ticket share one mutation scope, so they run in order. The limits are server checks.
- N+1: not found: one GET gives the whole board; the service test asserts the exact calls.
- A01 Access control / API1 / API5 / API7: found: F3, fixed in `51fa7604`. The keys match `board.route.ts`; no outbound call to a user URL.
- A02 Misconfiguration / API8: n/a: no header, CORS, or env change.
- A03 Supply chain: n/a: `package.json` and `bun.lock` do not change; `@dnd-kit/core` and `@dnd-kit/sortable` were already dependencies.
- A04 Cryptography: n/a: no token or secret code changes.
- A05 Injection: not found: checked that all user text is rendered by React as text.
- A06 Insecure design / API6: not found: the browser computes no authority value.
- A07 Authentication / API2: n/a: no authentication code changes.
- A08 Data integrity: not found: a failed pending move leaves the projection and the board reloads; a release outside the board sends nothing.
- A09 Logging and alerting: not found: no `console` call in the added code.
- A10 Exceptional conditions: found: F1, F2, both fixed in `ec84337f`.
- API3 Object properties: not found: checked the request converters; they send listed fields only.
- API4 Resource consumption: not found: checked the input lengths; the API holds the limits.
- API9 Inventory: n/a: no new route.
- API10 Third-party APIs: n/a: no third-party call.
