# Review: ticket-reply-attachment — DESIGN r1

Reviewed commit: `ac3e448` · Reviewer: Codex CLI 0.172.0, model `gpt-6-luna`, effort `low` (user choice), `codex exec -s read-only`
Author: Claude Code docs workers (`claude-sonnet-5-5`), orchestrator `claude-opus-5-5` · Prompt: `/tmp/ticket-reply-attachment/review/design-r1.codex.spec.txt`

## Reviewer reply (verbatim)

Verdict: REVISE  
Summary: [Certain] Ada beberapa celah desain yang berdampak pada keamanan penghapusan, retensi, dan alur link. S3/S5 sudah dipisahkan lewat Delta, jadi temuan tidak meminta perubahan modul-level di slice ini.

Findings:
- id: F1
  severity: high
  rule: S05, D14
  path: docs/modules/ticket/reply/flow.md:133
  evidence: Penghapusan mengunci baris tiket, lalu memeriksa versi dan status, tetapi tidak menetapkan bahwa kepemilikan item diperiksa. Urutan pemeriksaan di flow.md:49–59 juga tidak menyebut pemeriksaan bahwa reply atau attachment milik Requester; `sender_id` dan uploader tidak disimpan pada attachment create (data.md:82).
  fix: Nyatakan dan terapkan pemeriksaan pemilik item sebelum perubahan. Untuk attachment create, tetapkan aturan kepemilikan melalui tiket pemiliknya; untuk reply, cocokkan `sender_id` dengan Requester.

- id: F2
  severity: high
  rule: D03, S05
  path: docs/modules/ticket/reply/flow.md:169
  evidence: Link dibaca dan diperiksa, lalu link log ditulis dan presign dibuat tanpa transaksi atau penguncian bersama delete. Delete dapat menandai dan menghapus objek sesudah pemeriksaan, sehingga request link dapat mengeluarkan URL setelah file ditandai terhapus atau objek terhapus. Ini bertentangan dengan AB19 yang menyatakan tidak ada hasil berupa mark dengan file masih dapat dijangkau.
  fix: Tetapkan koordinasi antara penerbitan link dan delete, lalu perbarui skenario konkurensi untuk mencakup link yang sedang dibuat.

- id: F3
  severity: medium
  rule: S17
  path: docs/modules/ticket/reply/data.md:111
  evidence: `TicketAttachmentLink` “Kept with its ticket”, tetapi model hanya memiliki FK ke attachment dan person. Tombstone mempertahankan attachment; tidak ada kebijakan retensi atau penghapusan link log, sehingga baris link dapat bertahan tanpa batas meski tujuan disebut mengikuti retensi A5.
  fix: Tentukan retensi link log dan cara menghapusnya sesuai retensi tiket, atau hapus klaim bahwa log mengikuti retensi tiket.

- id: F4
  severity: medium
  rule: S05
  path: docs/modules/ticket/reply/flow.md:173
  evidence: File live dibaca sebelum penyisipan log link dan pembuatan presign, tetapi desain tidak menjelaskan penanganan jika file dihapus setelah pemeriksaan. Urutan itu memungkinkan URL diterbitkan untuk objek yang sudah tidak ada, tanpa kebijakan untuk membatalkan atau melaporkan link issuance yang gagal.
  fix: Definisikan hasil untuk race delete setelah pemeriksaan, termasuk status record issuance dan respons yang diterima klien.

- id: F5
  severity: low
  rule: -
  path: docs/modules/ticket/reply/flow.md:183
  evidence: Langkah bernomor 5 muncul dua kali pada instruksi Link.
  fix: Perbaiki penomoran langkah.

Coverage: Saya membandingkan BR dan AC dengan desain UI, endpoint, alur transaksi, model data, idempotensi, upload multipart, pengiriman presigned link, penghapusan, ADR 0014, dan Delta terhadap dokumen modul.  
Limitations: Saya tidak menjalankan tes atau memeriksa implementasi; review ini terbatas pada dokumen desain dan konteks S2 yang tersedia.

## Dispositions (author)

Fixed in `8f35351`:

- F1 accepted: item ownership is part of check 3 (`flow.md:55`) and of the delete sequence. A reply needs `sender_id` = the caller; a file needs its uploader = the caller, derived from its reply's sender or, for a create file, the ticket requester (`data.md:125`, no new column). Another sender's item gives the same 404. AC63, AB26.
- F2 and F4 accepted: link issuance is one short transaction that locks the ticket row `FOR SHARE`, re-checks the file is live, writes the link row, commits, then presigns. A delete that commits first gives 404 and no log row. A link issued before a delete stays usable until the object erase, then S3 answers 404 (AC59); AB19 records this residual window as an accepted risk. ADR 0014 decision 6 and Consequences match.
- F3 accepted: link rows stay as long as the ticket; tickets are never deleted (S2 A6), so S3 has no purge job (`data.md:111`, ADR 0014).
- F5 accepted: the Link steps are renumbered 1 to 7.

Result: REVISE at `ac3e448`; round 2 checks the fixes.
