# Error Handling — Ticketing

Sumber kebenaran tunggal untuk error contract BE↔FE. Per-scope doc me-link ke sini — tidak menduplikasi.

---

## Error Response Shape

Semua error dari `AppError`, `HTTPException`, not-found, dan fallback internal:

```json
{
  "success": false,
  "error": "ValidationError",
  "message": "Pesan error yang human-readable",
  "code": "ERROR_CODE_SCREAMING_SNAKE",
  "details": [],
  "requestId": "..."
}
```

Shape dihandle oleh `src/middleware/error.handler.ts`; route not-found di `src/app.ts`. FE parse via:

```ts
type ApiError = { success: false; error: string; message: string; code: string; details?: unknown; requestId?: string };
```

---

## HTTP Status Code Mapping

| HTTP | Class | Code | Trigger umum |
|---|---|---|---|
| `400` | `BadRequestError` | `BAD_REQUEST` / code domain | Business rule ditolak (mis. stok tidak cukup) |
| `401` | `UnauthorizedError` | `UNAUTHORIZED` | Token expired / invalid / missing |
| `403` | `ForbiddenError` | `FORBIDDEN` | Permission tidak cukup |
| `404` | `NotFoundError` | `NOT_FOUND` | Resource tidak ditemukan |
| `409` | `ConflictError` | `CONFLICT` | State conflict (mis. hide record yang sudah hidden) |
| `422` | `ValidationError` | `VALIDATION_ERROR` | Zod gagal di route validator (`validate`), dengan `details` per field |
| `429` | `TooManyRequestsError` | `TOO_MANY_REQUESTS` | Rate limit terlampaui |

### Kode `409` domain tiket

Semua memakai `ConflictError` dengan `code` stabil. Urutan yang menang: `STALE_VERSION`, lalu `INVALID_STATUS_TRANSITION`, lalu `GRACE_PERIOD_ACTIVE` atau `RESPONSE_WAIT_ACTIVE` (masing-masing milik endpoint tutupnya sendiri).

| Code | Trigger | `details` |
|---|---|---|
| `STALE_VERSION` | `version` request tidak sama dengan versi tiket | – |
| `INVALID_STATUS_TRANSITION` | Aksi tidak berlaku untuk status, penugasan, atau jenis pelaku tiket | – |
| `IDEMPOTENCY_CONFLICT` | `idempotency_key` yang sama dipakai untuk isi, berkas, tiket, atau jenis entri lain | – |
| `GRACE_PERIOD_ACTIVE` | `POST /api/app/tickets/:number/close` sebelum `close_allowed_at` (S6) | `{ close_allowed_at }` ISO 8601 UTC |
| `RESPONSE_WAIT_ACTIVE` | `POST /api/app/tickets/:number/close-without-response` sebelum `no_response_close_at`, atau saat tiket menunggu belum punya waktu tutup (S10) | `{ no_response_close_at }` ISO 8601 UTC; tanpa `details` bila waktu tutup belum ada |

### Kode `404` domain notifikasi

| Code | Trigger | `details` |
|---|---|---|
| `NOTIFICATION_NOT_FOUND` | `POST /api/app/notifications/:id/read` untuk id yang tidak ada atau milik orang lain (S9). Isi respons sama untuk kedua kasus | – |

---

## Error Classes (`src/lib/errors.ts`)

```ts
class AppError extends Error {
    statusCode: number;
    code: string;
}

class NotFoundError extends AppError       // 404, NOT_FOUND
class UnauthorizedError extends AppError   // 401, UNAUTHORIZED
class ForbiddenError extends AppError      // 403, FORBIDDEN
class ValidationError extends AppError {   // 422, VALIDATION_ERROR
    details?: unknown;                     // array Zod error
}
class ConflictError extends AppError       // 409, CONFLICT
class TooManyRequestsError extends AppError // 429, TOO_MANY_REQUESTS
```

---

## ValidationError — `details` shape

Saat Zod gagal parse, `details` berisi array isu:

```json
{
  "success": false,
  "error": "ValidationError",
  "message": "Validasi gagal",
  "code": "VALIDATION_ERROR",
  "details": [
    { "path": ["name"], "message": "Required" },
    { "path": ["email"], "message": "Invalid email" }
  ]
}
```

FE: iterasi `details` untuk per-field error message di form.

---

## Konvensi FE — error handling

```ts
// Contoh pattern di service FE
const res = await fetch(url, opts);
if (!res.ok) {
    const err = await res.json() as ApiError;
    // err.code untuk conditional handling
    // err.message untuk display ke user
    throw err;
}
```

- **401** → trigger refresh flow (lihat [`docs/modules/auth/README.md`](../../../docs/modules/auth/README.md))
- **403** → tampilkan "Akses ditolak", tidak retry
- **400/422** → status route tetap mengikuti kontrak endpoint; keduanya memakai envelope yang sama dan per-field error dari `details`
- **5xx** lainnya → generic error toast

---

## Referensi

- [`CONVENTIONS.md`](CONVENTIONS.md) — konvensi response shape & casing
- [`docs/modules/auth/README.md`](../../../docs/modules/auth/README.md) — SSO session, 401, and refresh flow
- [`src/lib/errors.ts`](../src/lib/errors.ts) — source of truth error classes
