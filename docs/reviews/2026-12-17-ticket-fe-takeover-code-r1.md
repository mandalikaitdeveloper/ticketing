# CODE review r1 — ticket-fe-takeover

Reviewer: codex (gpt-6-luna, effort medium), read-only. Base `58b2f25`, head `a005d02`+ (this branch). Two slices, 24 production files and 26 test files (L002).

## Slice A: production files

Verdict: APPROVED. No finding.

## Slice B: test files

Verdict: APPROVED. Three low findings.

| # | File | Finding | Disposition |
|---|---|---|---|
| 1 | `ticket-detail.test.tsx:76` | `toHaveBeenCalled()` on the reply list proves no argument | Accepted. The test now asserts the ticket number of every call. |
| 2 | `ticket-edit-locked.test.tsx:99` | `toBeGreaterThanOrEqual(2)` accepts extra detail requests | Rejected. The page load, the dialog observer, and the explicit refetch make the exact count depend on the TanStack Query scheduler. The case proves the reload happens. The behavior assertions (alert text, fields locked, typed title kept) are exact. |
| 3 | `ticket-list.test.tsx:45` | Count of two links hides a missing header CTA with a duplicate empty-state CTA | Accepted. The test checks the header and the empty state separately. |
