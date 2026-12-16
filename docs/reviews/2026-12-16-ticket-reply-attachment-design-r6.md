# Review: ticket-reply-attachment — DESIGN r6

Reviewed commit: `8372b0f` · Reviewer: Codex CLI 0.172.0, model `gpt-6-luna`, effort `low` (user choice), `codex exec -s read-only`
Author: Claude Code docs workers (`claude-sonnet-5-5`), orchestrator `claude-opus-5-5` · Prompt: `/tmp/ticket-reply-attachment/review/design-r6.codex.spec.txt`

## Reviewer reply (verbatim)

Verdict: REVISE  
Summary: [Certain] Round 5’s two findings are addressed: delete behavior now matches the accepted cleanup delay, and the S3 object response sets `private, no-store`. One remaining design inconsistency gives conflicting promises about when a deleted object leaves storage.

Findings:
- id: F1
  severity: medium
  rule: BR26, DS-M03, ADR 0014
  path: docs/modules/ticket/reply/ui.md:138-141; docs/modules/ticket/reply/README.md:196
  evidence: The delete attachment dialog says “File dihapus … dari penyimpanan.” BR26 and ADR 0014 allow a successful delete response while the object remains in storage after a failed erase, until the cleanup job retries. The UI therefore promises immediate storage removal where the accepted behavior does not guarantee it.
  fix: Change the dialog text to describe the immediate outcome accurately, such as removal from the ticket and eventual storage cleanup; keep the persistent “Lampiran dihapus” mark.

Coverage: Checked prior review dispositions, the round 6 documentation diff, all S3 target docs, BR/AC coverage, UI element sources, API and data flows, upload validation and cleanup, presigned delivery, delete tombstones, idempotency, Delta, ADR 0014, and cited repo rules.

Limitations: Did not run tests or inspect implementation, as prohibited for this read-only DESIGN review.

## Dispositions (author)

Fixed in `1fa41c1`:

- F1 accepted: both delete dialogs describe only the immediate outcome ("… dihapus dari tiket dan tidak bisa dibuka lagi. Tindakan ini tidak bisa dibatalkan."), with the "dihapus" mark kept (`ui.md:126,140`). No other UI text promises immediate storage removal.

Result: REVISE; round 7 checks the fix (cap lifted by the user).
