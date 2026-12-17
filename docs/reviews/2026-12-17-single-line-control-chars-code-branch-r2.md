# CODE review: bugfix/single-line-control-chars, commit 27c0612, round 2 (delta)

Reviewer: Codex CLI, gpt-6-luna, effort medium, `codex exec -s read-only`, new session. Builder: claude:claude-sonnet-5-5. Stage: CODE. Review cap: 5. Delta: `git diff bea26c0..27c0612` (`text.test.ts`, `ticket.text-control.route.test.ts`, `CONVENTIONS.md`). Previous round: `docs/reviews/2026-12-17-single-line-control-chars-code-branch-r1.md`.

Binding rows (L199): `apps/api/docs/CONVENTIONS.md` → "Typed text and control characters"; plan → Design → Field map.

## Verdict

APPROVED, no finding. The reviewer confirmed that the four findings of round 1 are fixed: the tests put the character inside the value, compare the exact message on the named field, and cover category, holiday, the close reason, and the request-info, resolve, and reopen bodies. The CONVENTIONS sentence is true. It read the diff and ran no test.

## Note after the round

`lessons.ts check` (run after this round, on the final gate) refused the L201 rule text: 32 words and two paragraphs. The builder shortened the rule to one paragraph of 17 words and kept the README row equal. Docs only; no code changed.
