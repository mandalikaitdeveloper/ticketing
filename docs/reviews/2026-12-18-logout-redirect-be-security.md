# Backend security evidence — logout redirect

Date: 2026-12-18 · Reviewer: claude:claude-opus-5-5 (QA review r1 of PR #186) · Commit `1166c00`.

Scope: apps/api/src/modules/auth/sso/sso.service.ts (the doc comment of `buildEndSessionUrl` only)
Skill: backend-security-review
Findings: none. The change edits one comment. No code, route, permission, query, or response changes.
Remediation: none needed
Re-review: `git diff origin/bugfix/logout-redirect~2..HEAD -- apps/api` shows only comment lines
Status: PASS
