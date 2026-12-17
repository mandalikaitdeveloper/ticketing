# CODE review r1 — ticket work and close FE (S6, S10 ticket UI)

Reviewer: codex gpt-6-luna, effort medium, read-only. Reviewed commit: 33e71ef (base 1a67e36). Two slices (A: features/ticket/work, labels, use.ticket; B: components, reply, app, layout, auth).

## Slice A verdict

**[Certain]** Saya menemukan satu pelanggaran aturan formulir.

- **Severity:** medium
- **File:** `apps/web/src/features/ticket/work/work-form.schema.ts:7`
- **Skenario:** Pada dialog Minta Info, Tandai Selesai, atau Masih Bermasalah, nilai formulir disimpan sebagai `text`, padahal nama field kontrak adalah `body`. Ini melanggar FF03 yang mewajibkan nama field formulir mengikuti nama DTO.
- **Perbaikan:** Gunakan `body` sebagai nama field formulir. Jika ID DOM perlu dibedakan dari composer balasan, atur ID secara terpisah tanpa mengganti nama field.

Saya mencocokkan dialog dan antrean dengan `ui.md`, memeriksa permission key terhadap registry dan backend route, serta meninjau query invalidation dan penggunaan idempotency key. Saya tidak membaca tes karena tidak memakai klaim tes sebagai bukti.

VERDICT: REVISE

## Slice B verdict

[Likely] Ada satu temuan.

- **Severity: low** — [reply-thread.tsx](/Users/mandalika/orca/workspaces/ticketing/fe-s6-s10/apps/web/src/features/ticket/reply/components/reply-thread.tsx:33). Jika pengguna memegang `ticketReadAssigned` sekaligus `ticketReadOwn`, `itViewer` bernilai `false`. Saat tiket berstatus `waiting_requester`, tombolnya lalu bertuliskan “Balas”, padahal pengguna dengan akses staf IT seharusnya melihat “Kirim Tanggapan”. Perhitungannya juga tidak selaras dengan `backTarget`, yang mengenali pengguna berkunci ganda sebagai pekerja ketika tiket memuat aksi kerja. **Perbaikan:** anggap `ticketReadAssigned` sebagai akses IT tanpa mengecualikan `ticketReadOwn`.

VERDICT: REVISE

## Dispositions

- A1 (medium, FF03 field name `text`): accepted. The dialog field is `body` again. `TextareaForm` now takes an optional `id` (backward compatible), and the dialog passes `work-text-body`, so the label stays unique next to the reply composer.
- B1 (low, composer text for a person with both keys): accepted. `ReplyThread` uses `backTarget(has, allowed_actions)`; a test covers both keys with and without a work action.

Lesson candidates: two forms on one page need distinct DOM ids; `TextareaForm` forced `id=name`.
