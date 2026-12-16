# Review: ticket-work-close — DESIGN r1

Reviewed commit: `0632c6e` · Reviewer: Codex CLI, model `gpt-6-luna`, effort `medium` (roster 2026-12-16), `codex exec -s read-only`
Author: Claude Code (`claude-opus-5-5`), positions SA and ARC (Mikael) · Prompt: `/tmp/ticket-work-close/review/design-r1.spec.txt`

## Reviewer reply (verbatim)

Verdict: REVISE
Summary: **[Certain]** Ada satu celah invariant pada jalur T15 yang dirujuk desain untuk S10. Jika penutupan tanpa tanggapan mengubah status tiket dari `waiting_requester` menjadi `closed` tanpa mengosongkan `waiting_since`, CHECK yang dirancang S6 akan menolak transaksi.

Findings:
- id: F1
  severity: medium
  rule: D01
  path: docs/modules/ticket/work/data.md:40
  evidence: CHECK `tickets_waiting_since_status` mensyaratkan `waiting_since` terisi tepat ketika status `waiting_requester`. ADR 0016 menyebut S10 menambahkan T15 untuk menutup tiket tanpa tanggapan, tetapi tidak menyebut pengosongan `waiting_since`; aturan sumber FRM §XIII menyatakan T14/T15 mengosongkannya.
  fix: Nyatakan bahwa T15 mengosongkan `waiting_since` dalam transaksi yang mengubah status menjadi `closed`, lalu cantumkan T15 sebagai writer pada tabel invariant atau Delta S10.

Coverage: Saya memeriksa enam file target, contoh perhitungan tanggal dan hari kerja, gate serta scope, validator dan urutan pemeriksaan, endpoint dan konsumennya, perubahan kontrak S2/S3/S5, invariant data dan writer yang disebutkan, idempotensi, race, serta kecocokan ADR 0016 dengan desain.
Limitations: Saya tidak menjalankan tes atau mengubah file, sesuai instruksi. Saya tidak memeriksa implementasi karena perubahan ini berada pada tahap DESIGN.
## Dispositions (author)

- F1 (medium): accepted. [Certain] FRM-IT-03 §XV lists "T14, T15 Tutup: Isi closed_at. Kosongkan waiting_since dan kedua jadwal". `data.md` → Data rules now says that any writer that moves a ticket out of `waiting_requester` clears `waiting_since` in the same `UPDATE`, and names S10 T15. The writers table gains the row "S10 T15". ADR 0016 → Consequences states the same obligation. Fixed in the commit that adds this record.

Candidate lesson: none. The finding is a forward invariant for a later slice; the design already lists writers, and the fix adds the later writer.
