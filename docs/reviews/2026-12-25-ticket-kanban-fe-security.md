# Frontend security evidence — ticket-kanban

Skill: frontend-security-review
Scope: apps/web/src/features/ticket/board, apps/web/src/features/ticket/components/ticket-detail-page.tsx, apps/web/src/features/ticket/components/ticket-section-nav.tsx, apps/web/src/features/ticket/work/components/resolve-dialog.tsx, apps/web/src/features/ticket/work/components/work-text-dialog.tsx, apps/web/src/app/(application)/ticket/$number.tsx. Diff reviewed: `6c8fbec4..e0f96d54`, then the fixes `e0f96d54..ec84337f`.
Findings: 2 low, both fixed in `ec84337f`. No high or medium finding.
1. F1 (low, FS06) `apps/web/src/features/ticket/board/board.errors.ts`, `boardErrorText`. A failed board write that is not an `ApiClientError` (for example a network failure) put the raw browser text, such as "Failed to fetch", in the error toast. Disposition: accepted, fixed in `ec84337f`.
2. F2 (low, FF05) `apps/web/src/features/ticket/board/components/column-dialog.tsx` and `quick-add.tsx`. A 422 with no detail for a field showed nothing. Disposition: accepted, fixed in `ec84337f`.
Remediation: Applied in `ec84337f`.
1. F1: `boardErrorText` returns "Terjadi kesalahan. Silakan coba lagi." for an error that is not an `ApiClientError`.
2. F2: for a 422 that maps to no field, the column dialog sets a root form error and the quick add sets an error on `card_title`: "Perubahan tidak dapat disimpan. Coba lagi.".
Re-review: Done on `ec84337f`, which also holds the board fixes `c0498096` (arrow keys, focus, column ring; no new request, key, or stored value).
- Tests failed before the fixes: 1 logic test (F1, "Failed to fetch") and 2 UI tests (F2). They pass after.
- `bun run --cwd apps/web gate`: exit 0 (896 logic tests, 10 arch tests, conventions 0 error, 3 warn).
- `bun run --cwd apps/web test:ui src/test/ticket`: exit 0 (442 tests).
- `verify-greps.ts --include-ui`: exit 0, "no hit (6a-6i, 2417 added line(s))".
- `bun run check:parity`: exit 0 (0 error, 0 warn).
- Added lines of `e0f96d54..ec84337f`: no new API call, permission key, storage, redirect, HTML rendering, env read, or `console` call. No dependency change.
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
- Integrity: requests hold only user input and ids. No owner, `is_done`, progress, or total goes to the API. No schema of the contract has `idempotency_key`.
- URL data: the only new URL value is the hash `papan`.
- Rendering: no `dangerouslySetInnerHTML`, no `href` from user data, no `eval`. A test renders HTML in a column name and a card title as text (AB8).
- Redirects, env, uploads, downloads, print: not touched.

### Coverage (owasp.md)
- Idempotency: n/a: no board request schema has `idempotency_key`. Each form blocks a second submit while one runs; "Buat papan" is disabled while pending and the API refuses a second board. A card add that is sent again after a lost answer can make a second card.
- Race conditions: not found: checked that all writes of one ticket share one mutation scope, so they run in order. The limits are server checks.
- N+1: not found: one GET gives the whole board; the service test asserts the exact calls.
- A01 Access control / API1 / API5 / API7: not found: checked the keys against `board.route.ts`; no outbound call to a user URL.
- A02 Misconfiguration / API8: n/a: no header, CORS, or env change.
- A03 Supply chain: n/a: `package.json` and `bun.lock` do not change; `@dnd-kit/core` and `@dnd-kit/sortable` were already dependencies.
- A04 Cryptography: n/a: no token or secret code changes.
- A05 Injection: not found: checked that all user text is rendered by React as text.
- A06 Insecure design / API6: not found: the browser computes no authority value.
- A07 Authentication / API2: n/a: no authentication code changes.
- A08 Data integrity: not found: a failed optimistic move is rolled back and the board reloads.
- A09 Logging and alerting: not found: no `console` call in the added code.
- A10 Exceptional conditions: found: F1, F2, both fixed in `ec84337f`.
- API3 Object properties: not found: checked the request converters; they send listed fields only.
- API4 Resource consumption: not found: checked the input lengths; the API holds the limits.
- API9 Inventory: n/a: no new route.
- API10 Third-party APIs: n/a: no third-party call.
