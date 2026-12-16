# Review: ticket-request — DESIGN r2

Reviewed commit: `3bc9961` · Reviewer: Codex CLI 0.172.0, model `gpt-6-luna`, effort `low` (user choice), `codex exec -s read-only`
Author: Claude Code docs workers (`claude-sonnet-5-5`), orchestrator `claude-opus-5-5` · Prompt: `/tmp/ticket-request/review/design-r2.codex.spec.txt`

## Reviewer reply (verbatim)

Verdict: REVISE  
Summary: [Certain] F1 dari ronde 1 sudah dijawab: hash create tetap immutable, dan replay setelah edit mengembalikan tiket dengan nilai terkini. F2 juga sudah dijawab: nomor `TKT-<number>` dinyatakan sebagai business code yang stabil. Namun, desain masih memiliki dua celah perilaku dan satu konflik requirement yang perlu dibereskan.

Findings:
- id: F1
  severity: medium
  rule: S11, T08
  path: docs/modules/ticket/flow.md:122
  evidence: Jalur race hanya menyebut dua create identik yang paralel. Jika create menang, lalu edit mengubah tiket, lalu create kedua menerima P2002 dan baru membaca tiket untuk membandingkan hash, responsnya bisa mengembalikan nilai hasil edit; ini bertentangan dengan aturan T08 bahwa replay mengembalikan hasil pertama. AC60 menguji replay setelah edit pada jalur biasa, bukan replay race dengan edit.
  fix: Tetapkan batas linearization untuk replay yang bersaing dengan edit: tentukan apakah hasilnya snapshot saat create atau keadaan terkini, lalu pastikan kedua jalur replay dan AC mencerminkan keputusan itu. Jika memakai nilai terkini, revisi rumusan “first result” di kontrak S11/T08 atau minta perubahan aturan yang mengikat.

- id: F2
  severity: medium
  rule: BR4, BR28
  path: docs/modules/ticket/api.md:27
  evidence: Endpoint kategori hanya mengembalikan kategori aktif, tetapi edit mewajibkan kategori aktif. Jika kategori pada tiket menjadi nonaktif setelah tiket dibuat, dialog edit tidak dapat menampilkan opsi kategori yang tersimpan. Requester tidak dapat menyimpan perubahan pada field lain karena PATCH mengirim seluruh empat field dan kategori nonaktif ditolak.
  fix: Putuskan perilaku edit saat kategori lama nonaktif. Contohnya, sertakan kategori saat ini sebagai opsi baca khusus edit sambil tetap menolak pemilihan kategori nonaktif yang berbeda, atau izinkan menyimpan tanpa perubahan kategori.

- id: F3
  severity: low
  rule: BR16, DS-F03
  path: docs/modules/ticket/ui.md:141
  evidence: Pesan “Menunggu Admin IT.” ditampilkan untuk tiket `new`, sementara Q2 dan BR13 menyatakan Admin IT belum dapat membaca tiket sampai S5. BR16 mensyaratkan pesan tentang siapa yang bertindak berikutnya; teks UI saat ini menyiratkan tindakan Admin sudah berlangsung pada slice S2.
  fix: Gunakan teks yang menyatakan tiket menunggu penilaian Admin IT setelah fitur tersebut tersedia, atau tetapkan pesan netral yang sesuai kondisi S2.

Coverage: Memeriksa catatan disposisi ronde 1, delta ronde 2, seluruh README requirements dan AC, UI Elements serta permission matrix, API, data, flow, ADR 0013, daftar PRD dan modul, aturan feature-design/module-documentation, backend rules S11/T08, dan referensi S1 yang tersedia. Memeriksa keterlacakan elemen UI ke API/data, role gate, scope, transisi, version, idempotency, transaksi, nomor, snapshot departemen, FK/delete, reset database, dan konsistensi ADR.

Limitations: Tidak menjalankan tes atau mengubah file sesuai instruksi. Lesson L048/L062/L137 tidak tersedia sebagai file pada `docs/lessons/`; penilaian aturan tersebut memakai rujukan dalam dokumen target dan backend rule catalog. Sumber FRM-IT-03 di `/tmp/ticket-request/frm-it-03.txt` tidak dibaca ulang dalam putaran ini.
## Dispositions (author)

Fixed in `f65aa77`:

- F1 accepted: both replay paths (read before the insert, P2002 catch path) answer 200, `replayed: true`, with the ticket as it is now. SOP decisions row "Replay result (S11 'first result')" (`README.md:303`), `flow.md:118,122`, ADR 0013 line 37; AC61 names the race path.
- F2 accepted: ASSUMPTION A7 (`README.md:387`): an edit may keep the current inactive category; another inactive category is refused with 422. BR4, AB14, `flow.md`, `ui.md:164` (marked "(nonaktif)"), `api.md:27,30`; AC62.
- F3 rejected: "Menunggu Admin IT." is true at release, because Release V1 follows S7 (`docs/prd/README.md` → Delivery slices). S2 is never released alone.

Result: REVISE at `3bc9961`; round 3 checks the fixes.
