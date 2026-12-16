# CODE review r1: ticket-request, BE track (S2)

Reviewed commit: f5c7a1c (diff `612c8cb..f5c7a1c`, the S2 BE commits only, 19 files)
Reviewer: codex CLI, model gpt-6-luna, effort medium, `-s read-only`, new session
Author: claude:claude-sonnet-5-5 (BE executor)
Stage: CODE, track `be` (plan tasks T7 to T14)
Round: 1 of cap 5
Spec: the quoted-heredoc template of `.agents/prompt-review.md`, with the decisions of the ARC contract-drift instruction listed as not-findings (neutral fields, JSON create body, AB12, T09 gap, N11 escape, categories person read)
Reply saved: verbatim below. The reply is in Indonesian with the Coverage block as one paragraph.

## Reply

Verdict: APPROVED

Summary: [Certain] Tidak ada temuan high atau medium pada backend S2. Pemeriksaan statis mendukung urutan validasi, pembatasan akses, idempotensi, transaksi perubahan, dan pola baca tanpa N+1 per baris.

Findings:
- None.

Coverage: `AGENTS.md`, `CLAUDE.md`, `docs/product-context.md`; aturan `backend-dev-flow` dan checklist `backend-code-review`, `backend-security-review`, `backend-auth`; `README.md` (BR1–BR32, AC1–AC63, AB1–AB16), `api.md`, `data.md`, `flow.md`, ADR 0013, dan tugas T7–T14 serta catatan N1–N14; sumber kontrak `ticket.schema.ts`, `enums.ts`, model terkait di `schema.prisma`, dan migrasi `ticket_request`; berkas middleware, service, controller, route, schema, dan mount yang disebut; tes permission, ticket utils, fixture, create, read, change, route, migration, dan reset; `apps/api/docs/DATABASE.md` serta bukti security builder. Integritas: idempotensi memeriksa replay, konflik, cakupan per aktor, replay paralel, dan replay setelah edit; race memeriksa row lock, versi, status, serta indeks unik; N+1 ditinjau manual sesuai batasan T09. Pemeriksaan urutan 404 → STALE_VERSION → INVALID_STATUS_TRANSITION → validasi kategori → tulis; rute tetap memvalidasi input sebelum service. Coverage OWASP: Idempotency: not found; replay, konflik, paralel, dan cakupan per aktor diperiksa. Race conditions: not found; transaksi terkunci, pemeriksaan versi/status, dan kendala unik diperiksa. N+1: not found; pola query list/detail/history ditinjau manual. A01 Access control / API1 / API5 / API7: not found; tujuh rute memakai gate, cakupan tiket diperiksa, dan tidak ada URL eksternal; tenant n/a (S09). A02 Misconfiguration / API8: not found; body limit dan rute baru diperiksa. A03 Supply chain: n/a; tidak ada perubahan dependensi. A04 Cryptography: not found; hash permintaan dan data respons diperiksa, tanpa rahasia baru. A05 Injection: not found; SQL bertag dan pencarian berparameter diperiksa. A06 Insecure design / API6: not found; abuse case serta nilai yang ditetapkan server diperiksa. A07 Authentication / API2: not found; autentikasi PASETO dan gate peran diperiksa. A08 Data integrity: not found; transaksi, activity log, dan history append-only diperiksa. A09 Logging and alerting: not found; activity log tidak memasukkan teks pengguna; aturan alerting tidak tersedia. A10 Exceptional conditions: not found; error aplikasi dan penanganan P2002 diperiksa. API3 Object properties: not found; schema ketat dan DTO terpetakan diperiksa. API4 Resource consumption: ditemukan sebagai batasan repo yang tercatat; `take`, panjang pencarian, jumlah kategori, dan ukuran body dibatasi, tetapi `statement_timeout` belum tersedia. API9 Inventory: not found; rute dan dokumentasi API diperiksa; Postman berada di luar cakupan track BE. API10 Third-party APIs: n/a; tidak ada panggilan pihak ketiga. Bukti security builder mencatat temuan rendah yang sudah diperbaiki dan keterbatasan yang diterima.

Limitations: Saya tidak menjalankan Git, tes, atau gate sesuai instruksi. Saya tidak memverifikasi hasil eksekusi gate maupun keadaan commit langsung. Proteksi tampilan web dan pengujian browser berada di luar cakupan review backend ini.

## Dispositions

No finding, so no disposition. The loop ends at the first `APPROVED` (`review-loop.md` step 3). No later round on this SHA.

Accepted risks (carried from the security evidence, not from this review): F2 (category check before the insert is not locked), F3 (no trigram index on the title search), F4 (typed text in history rows), F5 (no statement-count helper, T09), AB12 (global limiter only), the repo gap of no database `statement_timeout` (S22).

## Candidate lessons (for ARC or the orchestrator; `docs/lessons/` is outside the BE write paths)

1. Plan note N11 guessed that Prisma `contains` escapes `%` and `_`. It does not. Test the guess in the RED run before the code (AC28 did).
2. `check:security` BSEC001 reads each route registration for the text `requirePerm(`. A shared gate array with a spread passes the tests and fails the scan. Write the middleware in each registration.
3. Fixtures that write a ticket in any status break on the CHECK constraints of later slices (`tickets_waiting_since_status`, `tickets_resolved_status`). A fixture helper sets the extra columns for `waiting_requester` and `resolved`.
4. A test of a migration that already exists has no natural RED. Prove it by a mutation (a wrong expectation) and record it.
