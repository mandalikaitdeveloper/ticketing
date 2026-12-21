# Ticket assignment and detail UI

## Brief

Keep assignment actions visible, fit filters and forms on phones, and separate the ticket detail panels.

## Design

Coverage: Ticket assignment queue, assignment dialogs, and ticket detail on desktop, tablet, and phone.
Use the existing project controls, permission checks, and ticket data.
Keep the current staff sources and allow users to clear unavailable staff filters.
Put classification next to the fields it changes.
Use one assignment editor. Verify the save action and request body with and without a PIC change.
Preserve reply drafts when the reader switches tabs on the same ticket.

## Tasks

1. Expose assignment actions and adapt the queue filters. Verify permission combinations and URL updates.
2. Adapt the dialogs and detail tabs. Verify keyboard navigation, browser history, drafts, and responsive layouts.
3. Integrate with dev. Verify the affected tests, frontend gate, UI suite, build, parity, and security checks.

## Execution Context

- Tier: Fast, single ticket frontend track
- Main executor: Codex, inline
- Team mode: team
- Positions: FE and SA
- Finish: push and open a pull request to dev
- QA report: n/a — Fast frontend change

## Record

- Browser checks on the source branch passed at widths 320, 390, 768, and 1440 pixels.
- The integrated branch passed all 126 tests in the six affected suites.
- Bun 1.4.5 matched the pin. Strict parity returned 0 errors and 0 warnings.
- [Frontend security evidence](../reviews/2026-12-21-ticket-queue-fe-security.md)
