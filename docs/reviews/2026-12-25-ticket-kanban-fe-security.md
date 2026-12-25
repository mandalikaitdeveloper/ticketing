# Frontend security evidence — ticket-kanban

Skill: frontend-security-review
Scope: apps/web/src/features/ticket/board, apps/web/src/features/ticket/components/ticket-detail-page.tsx, apps/web/src/features/ticket/components/ticket-section-nav.tsx, apps/web/src/features/ticket/work/components/resolve-dialog.tsx, apps/web/src/features/ticket/work/components/work-text-dialog.tsx, apps/web/src/app/(application)/ticket/$number.tsx. Diff reviewed: `6c8fbec4..e0f96d54`.
Findings: 2 low, both open. No high or medium finding.
1. F1 (low, FS06) `apps/web/src/features/ticket/board/board.errors.ts:23`. A failed board write that is not an `ApiClientError` (for example a network failure, a `TypeError` of `fetch`) puts the raw browser text, such as "Failed to fetch", in the error toast. FS06 asks for a generic Indonesian message for an unknown error. The text holds no internal data.
2. F2 (low, FF05) `apps/web/src/features/ticket/board/components/column-dialog.tsx:49` and `quick-add.tsx:29`, with `use.board.ts:91-92`. The hook sends no toast for a 422, and these two forms show nothing when the 422 has no detail that maps to a field. The write then fails with no message. The current API validator gives a field detail for each known case, so this is defensive.
Remediation: Proposed, not applied in this launch.
1. F1: in `boardErrorText`, return "Terjadi kesalahan. Silakan coba lagi." when the error is not an `ApiClientError`. Add a logic test with a `TypeError`.
2. F2: when `handleApiFormError` returns `false` for a 422, set a form error (root in the column dialog, `card_title` in the quick add), as `card-dialog.tsx` already does. Add a UI test with a 422 without details.
Re-review: Not done. No fix is applied yet.
Status: OPEN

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
- A10 Exceptional conditions: found: F1, F2.
- API3 Object properties: not found: checked the request converters; they send listed fields only.
- API4 Resource consumption: not found: checked the input lengths; the API holds the limits.
- API9 Inventory: n/a: no new route.
- API10 Third-party APIs: n/a: no third-party call.
