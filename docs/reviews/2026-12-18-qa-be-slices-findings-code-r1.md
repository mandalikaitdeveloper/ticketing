# CODE review r1 — fixes of the QA findings of PR #174 (PR #175)

Reviewed commit: `746b01f` (branch `docs/qa-be-slices-findings`, base `b533e56`) · Reviewer: Codex CLI `gpt-6-luna`, effort medium, read-only · 2026-12-18

Verdict: REVISE (two low findings).

## Dispositions

- **D1 (low), BR15 marked `implemented`:** rejected. The Ticketing part of BR15 is done: no code checks the ERP division, and the keys alone give the rights. The "Enforced in" column already says "operational rule for the ERP admin". The same rule in rbac (BR7, `docs/modules/rbac/README.md:194`) is `implemented` on `main`. A different value here would make the two modules disagree.
- **D2 (low), person item sentence of 33 words:** accepted. Fixed in `4de436e`: three short list items.

## Raw reply

Verdict: REVISE

### Findings

- **D1 — Low — `docs/modules/department/README.md:163`**  
  BR15 is marked `implemented`, but it describes an operational rule for the ERP admin. No Ticketing code or test can enforce that the ERP admin avoids assigning Requester keys to an IT Jabatan. Keep the row `planned` or label its status as an operational decision.

- **D2 — Low — `docs/modules/department/api.md:75`**  
  The new person-item sentence exceeds the 25-word limit: the sentence beginning “Each person item names” contains 33 words. Split it into shorter sentences.

### Coverage

- **[Certain]** `open_tickets` matches the person response schema and service mapping. The count is derived from tickets assigned to that person.
- **[Certain]** Ticket creation uses `limitUpload` at 16 MiB. The 32 KiB limit remains on PATCH and cancel routes.
- **[Certain]** `searchFilter` removes an optional `TKT-` prefix and joins title and number matches with OR. The new test uses isolated ticket numbers and sorts results before asserting both matches.
- **[Certain]** The renamed service test titles match the department README’s AC10 and AC11 descriptions.
- **[Certain]** The department README rows changed to `implemented` match code, tests, migrations, or existing scope decisions, except BR15 noted above.
- **[Certain]** The changed links reviewed resolve, including the assignment A7 and reply API links.
- **[Certain]** The added AC27 clause describes the search behavior verified by the new test.

### Limitations

**[Certain]** This is a read-only review. I did not run tests or verification commands.