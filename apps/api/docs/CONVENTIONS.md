# API Conventions — Ticketing

Dokumen ini adalah sumber kebenaran tunggal untuk konvensi boundary BE↔FE. Setiap scope doc me-link ke sini — tidak menduplikasi isi.

---

## Response Shape

Semua endpoint sukses menggunakan `sendSuccess` dari `src/lib/api.response.ts`:

```ts
{ status: "success", data: T }
```

Semua endpoint error menggunakan `AppError` dari `src/lib/errors.ts`. Bentuk error lengkap ada di [`ERROR_HANDLING.md`](ERROR_HANDLING.md).

Status code sukses: `200` (read/update/delete), `201` (create), `202` (enqueue BullMQ).

Endpoint SSO (`/api/auth/sso/login`, `/callback`, `/backchannel-logout`) adalah pengecualian: login dan callback menjawab dengan redirect, back-channel dengan body kosong.

---

## Casing

| Layer | Casing |
|---|---|
| Prisma / Postgres | `snake_case` |
| Response API (JSON) | `snake_case` — sesuai Zod DTO, **tidak di-convert ke camelCase** |
| FE — shared Zod contract | `snake_case` — import langsung dari `@ticketing/shared`, tidak membuat mirror atau auto-transform |

> FE yang menggunakan TanStack Query menerima `snake_case` langsung dari API. Tidak ada transform layer.

---

## Pagination

| Param | Type | Default | Max |
|---|---|---|---|
| `page` | `number` | `1` | — |
| `take` | `number` | `20` | `100` |

Response pagination:

```json
{
  "status": "success",
  "data": {
    "items": [...],
    "total": 42,
    "page": 1,
    "take": 20
  }
}
```

---

## Filter & Sort

| Param | Type | Keterangan |
|---|---|---|
| `search` | `string` | Full-text / ILIKE search (kolom per-modul) |
| `sortBy` | `z.enum([...])` | Di-whitelist per-scope schema |
| `sortOrder` | `"asc" \| "desc"` | Default `"asc"` |

Kolom yang boleh di-sort di-whitelist via `z.enum` di schema — tidak menerima kolom arbitrary.

---

## Tanggal & Waktu

- Server simpan dan kembalikan **UTC ISO 8601** (contoh: `"2026-06-17T07:00:00.000Z"`).
- FE dan shared schema gunakan `zDate` dari `@ticketing/shared/lib/boundary` saat parse
  response tanggal. `z.coerce.*` dilarang di production TS/TSX; helper boundary
  ini menerima ISO string tervalidasi atau `Date` native dan menghasilkan `Date`.
- Tampilkan ke user dalam **WIB (UTC+7)** — transformasi di UI layer.

---

## Typed text and control characters

Postgres refuses a NUL byte (U+0000) in a text column. Without a check the write gives 500. Other control characters forge a log line, hide text, or reverse the display order.

The forbidden set has one definition, in `packages/shared/src/lib/text.ts`:

- C0 controls U+0000 to U+001F, DEL U+007F, and C1 controls U+0080 to U+009F;
- bidi controls U+200E, U+200F, U+202A to U+202E, and U+2066 to U+2069.

Rules:

- Every free-text field of a request body and every text path param carries one check from `@ticketing/shared/lib/text`. A forbidden character gives 422 `VALIDATION_ERROR` on that field.
- A one-line field (an `<input>`: ticket title, department name and slug, category and holiday name, integration client name and domain, key label) uses `noControlCharacters("<label>")`. The message is "`<label>` tidak boleh memuat karakter kontrol."
- A multi-line field (a `<textarea>`: ticket description, reply body, reject and close reason, integration client description) uses `noControlCharactersMultiline("<label>")`. It allows tab, LF, and CR. The message is "`<label>` tidak boleh memuat karakter kontrol selain baris baru dan tab."
- The check runs after `.trim()`. A newline or tab at the edge of a one-line value is trimmed, not refused.
- U+0085 draws nothing, so a stored U+0085 looks like a stripped character. No request schema strips it: a request schema now refuses it. Only the ID token display claims are stripped.
- The ID token display claims (`name`, `erp_division`, `erp_position`) lose the whole set through `stripControlCharacters` (auth BR13).
- A query param needs no check. The `sanitizer` middleware refuses a NUL there with 400 `INVALID_INPUT`.
- Tests: `apps/api/src/test/ticket/ticket.text-nul.route.test.ts`, `ticket.text-control.route.test.ts`, and `packages/shared/src/lib/text.test.ts`.

## Validation messages

No Zod default (English) message may reach a user. Each request, query, and param schema in `@ticketing/shared` gives an Indonesian message. This holds for every failure of every field.

- A required typed field that is missing, empty, or of the wrong type gives "`<Field>` wajib diisi".
- A required pick that is empty gives "`<Field>` wajib dipilih". A malformed value of a pick gives "`<Field>` tidak valid".
- A choice from a list uses `zChoice(values, label)` from `enums.ts`. It gives "wajib dipilih" for an empty value. It gives "tidak valid" for a value outside the list.
- A list query takes `queryPage`, `queryTake(max)`, and `querySearch` from `lib/list-query.ts`.
- A body schema takes `rejectUnknownField` as its object error. A query or param schema takes `rejectUnknownKey`. Both map an unknown key and an input of the wrong root type.
- The label is the name the user sees on the screen. A schema that several endpoints share builds its messages from a label.
- Example: `ticketTextRequest(label)` builds the messages with "Isi balasan", "Pertanyaan", "Solusi", or "Penjelasan".
- Guard: `packages/shared/src/test/request-messages.test.ts` sends bad input to every request schema. It fails on a Zod default message.
- The guard covers a new schema when its export name starts with `Request`, `Query`, or `Param`.

---

## `null` vs Field Absent vs Empty String

| Value | Makna |
|---|---|
| `null` | Kosong eksplisit (field ada tapi tidak berisi nilai) |
| Field absent (PATCH) | Tidak diubah — Prisma `update` hanya field yang hadir |
| `""` empty string | **Tidak digunakan** — gunakan `null` untuk kosong |

---

## Auth

Lihat [`docs/modules/auth/README.md`](../../../docs/modules/auth/README.md) untuk sesi SSO dengan ERP-FLAMBOYAN.

Ringkasan:
- Ticketing tidak punya login sendiri. Sesi dimulai lewat SSO ERP (`GET /api/auth/sso/login`).
- Access token: `Authorization: Bearer <token>` (15 menit). `authenticate` juga memeriksa sesi (cache 30 detik).
- Refresh token: httpOnly cookie `TICKETING-REFRESH-TOKEN`, hanya di cookie, rotation aktif. Sesi maksimal 12 jam.
- 401 → FE refresh sekali → retry; refresh gagal → browser ke SSO login dengan `return_to`
- Tidak ada CSRF middleware — defense via `SameSite=Strict` + Origin allowlist

---

## Referensi

- [`ERROR_HANDLING.md`](ERROR_HANDLING.md) — error shape & catalog
- [`docs/modules/auth/README.md`](../../../docs/modules/auth/README.md) — sesi SSO dan flow refresh

## Verification Gates

Backend semantic and structural rules run from `apps/api`:

```bash
bun run check:conventions
bun run check:arch
bun run gate
```

`check:conventions` enforces R001–R011; `check:arch` enforces the structural
rules. `gate` runs both checks plus TypeScript. The repository-wide gate is
`bunx turbo run gate`, which also runs the frontend and shared-package gates.
