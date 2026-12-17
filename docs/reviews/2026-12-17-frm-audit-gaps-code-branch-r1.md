# CODE review: bugfix/frm-audit-gaps, commit aedb1ec, round 1

Reviewer: Codex CLI, gpt-6-luna, effort medium, `codex exec -s read-only`, new session. Builder: claude:sonnet. Stage: CODE (whole branch, diff 55c2df6..aedb1ec).

## Reply of the reviewer (as received)

Verdict: CHANGES REQUESTED

Summary: **[Certain]** Implementasi perubahan clock, validasi ekstensi lampiran, dan redaksi query SSO sesuai arah BR22, BR13, dan BR10. Satu kasus AC36 belum dibuktikan: tes summary hanya memeriksa `generated_at`, bukan efek test clock pada jendela waktu yang dihitung.

Findings:

1. **Severity: medium** — `apps/api/src/test/ticket/clock-default.offset.test.ts:272–276`. Tes summary memanggil `status-counts`, yang tidak membandingkan waktu atau memakai jendela waktu; assertion hanya mengecek `generated_at`. Jadi tes ini lulus meski kartu summary yang punya jendela waktu, seperti `resolution-time`, masih menghitung dengan jam nyata. Tambahkan tes route untuk kartu berbatas waktu dengan data yang masuk atau keluar dari jendela hanya menurut `TEST_CLOCK_AT`, lalu tegaskan hasil hitung dan `period_start`.

Coverage:

- **File dan aturan:** `document-file.ts`, `request.logger.ts`, summary/dashboard/calendar services dan controllers, serta tes terkait. BR22/AC36, BR13/AC67, dan BR10/AC6 dibandingkan dengan modul docs dan plan.
- **Pemanggil terkait:** `checkDocumentFile` hanya dipanggil oleh `attachment.shared.ts`, yang dipakai jalur create, reply, dan work. Tes baru mencakup helper dan jalur reply. `new Date()` tersisa pada penghapusan reply, waktu baca notifikasi, dan retention; pemakaian yang saya periksa menulis timestamp atau mengatur retensi, bukan membandingkan target tiket. Query logger diredaksi sebelum dicatat untuk query tervalidasi maupun mentah.
- **Integrity:** Idempotency — tidak ditemukan perubahan pada efek POST; race — tidak ada perubahan transisi atau penulisan; N+1 — tidak ada query baru dalam loop.
- **OWASP:** A01/API1/API5/API7 — tidak ditemukan perubahan akses, scope, identitas, atau fetch URL; tenant — n/a (S09). A02/API8 — tidak ditemukan perubahan konfigurasi atau route. A03 — n/a (tanpa dependency). A04 — n/a (tanpa perubahan token atau kunci). A05 — tidak ditemukan; ekstensi dibandingkan dengan allowlist tetap, tanpa SQL baru. A06/API6 — tidak ditemukan perubahan alur abuse atau kontrol transaksi. A07/API2 — tidak ditemukan perubahan autentikasi; nilai callback kini diredaksi. A08 — n/a (tanpa perubahan integritas data atau callback inbound). A09 — diperbaiki pada query callback; pengujian memeriksa nilai rahasia dan mempertahankan nilai query lain. A10 — tidak ditemukan perubahan penanganan error. API3 — tidak ditemukan perubahan DTO atau input. API4 — tidak ditemukan perubahan batas konsumsi sumber daya. API9 — tidak ditemukan perubahan inventaris route. API10 — n/a (tanpa konsumsi API pihak ketiga).
- **Tes:** Berkas tes perubahan diperiksa secara statis. Saya tidak menjalankan tes atau gate sesuai instruksi.

Limitations:

- Saya tidak memverifikasi hasil tes, typecheck, atau security scan secara langsung. Bukti hasil dari builder ditinjau sebagai laporan, bukan dijalankan ulang.
## Dispositions

1. Accepted and fixed in c4bbb28: a route case for `resolution-time` with a ticket inside the window only under `TEST_CLOCK_AT`. It failed with `new Date()` in `resolutionTimeHandler` (21 pass, 1 fail) and passes with the fix.
