# Review: rate-limit-proxy-ip, DESIGN+PLAN, round 3 (delta, user decision)

- Cause: at the start bundle (2026-12-21) the user decided: an all-trusted `X-Forwarded-For` list gives the left-most entry (Express `proxy-addr`); a bad entry stops the walk at the last trusted entry examined, or the peer. Cloud VPS, clients reach Caddy over the internet. Native code, no new dependency. This reverses the round 1 F1 disposition.
- Reviewer: Codex CLI, `gpt-6-luna`, effort medium, `-s read-only`. Author: claude:sonnet.
- Delta: `git diff 22678207..<reviewed commit>`.
- Reviewed commit: `5aaf19ad`. Verdict: APPROVED, no findings. Residual risk named by the reviewer (already in ADR → Consequences): a proxy that keeps the client header must stay out of `TRUSTED_PROXIES`.
- Candidate lessons: none.
