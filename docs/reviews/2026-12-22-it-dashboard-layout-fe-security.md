# Frontend security evidence — it-dashboard-layout, track fe (T1 to T3)

Skill: frontend-security-review
Scope: apps/web/src/features/ticket/dashboard, apps/web/src/features/ticket/summary, apps/web/src/components/ui/chart.tsx, apps/web/package.json, bun.lock, and their tests (`git diff 1e9cb28d..HEAD -- apps/web`)
Branch range: `1e9cb28d..HEAD`
Reviewer: claude:sonnet (builder self-review; the CODE review by another model family follows)

Entry points reviewed: 1. `/ticket/dashboard` → `useSummaryCards`, `useDashboardCards` → `summary.service.ts`, `dashboard.service.ts` (unchanged) → `GET /api/app/tickets/dashboard/*` with `dashboard:read`. The change is display only: no new route, service, mutation, permission key, or request field.

Findings:
1. Informational, no action: `apps/web/src/components/ui/chart.tsx:72` (`ChartStyle`, FS03) uses `dangerouslySetInnerHTML` to write a `<style>` block with the `--color-<key>` variables. Its input is the `ChartConfig` object only: static keys and token strings (`var(--primary)`, `var(--destructive)`) written in the feature code, plus an id from `React.useId`. No API value, user text, or URL value reaches it. Every label, name, and title from the API renders as a React text node (tests assert `<b>x</b>` stays text). A future caller must never put API data in `ChartConfig`; the file comment names the rule.

Remediation: not needed.

Checklist result:
- Authorization (FS01): no screen, route guard, `<Can>`, sidebar entry, or permission key changed. The page keeps its existing `dashboard:read` route guard; the backend `requirePerm` is the authority.
- Tokens and session (FS02): no token, Web Storage, `import.meta.env`, or `VITE_*` use in the diff (grep on added lines).
- Transport (FS07, FS08): no new `fetch` or `apiFetch` call; the services are unchanged.
- Rendering (FS03): staff names, category names, ticket titles render as text; no `href` built from user data (links use router `to`, `params`, `search` with ids only); no `eval`, `new Function`, or `target="_blank"`.
- Redirects (FS04): none added.
- Errors (FS06): the error state shows the fixed text "Data tidak dapat dimuat."; no `console.*` call.
- Client trust (FS09 to FS11): no mutation; the only URL data is `view=assigned&assignee_id=<id>` (an id, no personal data). The color of a bar never carries a value alone: every row has its value as text.
- Uploads and downloads: none.
- Dependencies: `recharts` 3.11.3 and `react-is` 19.3.1 added to `apps/web`. `bun audit` finds 2 moderate advisories, both `minimatch` under `@ticketing/api` (`archunit`, `ts-morph`). They exist before this change and none involves the new packages. No high or critical advisory.

Coverage: authentication, access control, injection, SSRF, secrets, uploads, idempotency, and race conditions: not affected (display-only change, no request or mutation added). HTTP N+1: none; each card keeps its one query.

`bun audit` output (new dependencies):

```text
minimatch@10.2.6
  workspace:@ticketing/api > archunit > minimatch
  workspace:@ticketing/api > ts-morph > @ts-morph/common > minimatch
  moderate: minimatch has potential denial of service via globparts amplification (>=7.0.0 <11.0.1) - https://github.com/advisories/GHSA-g3hv-75wg-m249
  moderate: minimatch: minimatch.escape() output matches more or less than the literal input (>=7.4.0 <=11.0.7) - https://github.com/advisories/GHSA-c859-jr93-m5j4

2 vulnerabilities (2 moderate)
```

Re-review: PENDING
Status: PASS
