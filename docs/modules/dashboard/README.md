# Home page and dashboard navigation

Status: implemented (plan [`single-it-dashboard`](../../plans/2026-12-21-single-it-dashboard.md)). Frontend only. The [IT dashboard](../ticket/dashboard/README.md) already exists.

## Problem and impact

System accounts and people with only dashboard access see two dashboard links.
The first opens a greeting with the date. The second opens ticket metrics.
After login, an IT Admin must leave the assignment queue to see those metrics.

The user wants one dashboard. Success means each authorized person lands on Dasbor IT and sees one link to it.
Other people must reach a permitted page without seeing the greeting or dashboard data.
This change covers home navigation, the sidebar and menu search. It preserves the cards, ticket filters, ERP presets and API checks.

## Codebase findings

Evidence at `17807d27`. CodeGraph was unavailable. Source search and isolated Vitest checks confirmed the behavior.

- `apps/web/src/components/layout/sidebar.config.ts:78,91` registers Dashboard and Dasbor IT separately.
- `apps/web/src/features/auth/home-page.ts:21` selects ticket destinations before the greeting.
- `apps/web/src/app/(application)/index.tsx:28` renders the greeting. It never requests ticket metrics.
- `apps/web/src/components/layout/use.navigation.ts:19` combines session-based home selection with permission-based menu filtering.
- `apps/web/src/app/(application)/ticket/dashboard.tsx:10` guards the existing dashboard. A denied visit returns to home.
- `packages/shared/src/rbac/scope.ts:6` grants non-actor permissions to system accounts. Dashboard access is a non-actor permission.
- `apps/web/src/app/(application)/me/index.tsx:6` provides a profile page within the authenticated shell.

The isolated checks passed all 29 existing cases. Eight of twelve new cases failed, including both duplicate menu cases.
Reuse the guarded dashboard and the existing visible menu order. An unconditional redirect could send denied users back to home repeatedly.

Practice: Keep repeated navigation in a consistent order ([WCAG 2.2, SC 3.2.3](https://www.w3.org/WAI/WCAG22/Understanding/consistent-navigation.html)).
Practice: Keep authorization on every server request ([OWASP Authorization Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html)).
Practice: Use route guards for access to screens ([TanStack Router, Authenticated Routes](https://tanstack.com/router/v1/docs/framework/react/guide/authenticated-routes)).

## Actors and permissions

The [ERP presets](../../../packages/shared/src/rbac/permission-presets.ts) define the three standard permission sets.
Only the IT Admin preset includes `ticketing:dashboard:read`. Explicit grants and the existing system exception still apply.
The Requester retains access to own tickets and Kalender IT. IT Staff retain access to their queue and Kalender IT.
The [ticket scope rules](../ticket/README.md#business-rules) still apply.

## Business rules

All keys below omit the `ticketing:` prefix. Apply the first matching destination after the session loads.

| ID | Rule | Source | Status |
|---|---|---|---|
| BR1 | Remove the greeting and its Dashboard entry from the sidebar and menu search. Keep `/` as the home address. | User Q1 | implemented |
| BR2 | With effective `dashboard:read`, open Dasbor IT first. Show it once at the top of the sidebar and once in menu search. | User Q1, [RBAC BR8](../rbac/README.md#business-rules) | implemented |
| BR3 | Otherwise, keep the ticket order of `ticket:read-all`, `ticket:read-assigned`, then `ticket:read-own`. | [RBAC BR12](../rbac/ui.md#screens) | implemented |
| BR4 | With another Ticketing key, open the first visible sidebar destination. If none exists, open Profil. | Q2, confirmed A1 | implemented |
| BR5 | A regular account without a Ticketing key sees Akses Ditolak. Wait for session data before choosing any destination. | [RBAC AC17](../rbac/README.md#acceptance-criteria) | implemented |
| BR6 | Without effective dashboard access, hide Dasbor IT and preserve the direct URL guard and API denial. | [Dashboard BR1](../ticket/dashboard/README.md#business-rules) | implemented |

## Acceptance criteria

| ID | Rule | Given / when / then | Screen | Check |
|---|---|---|---|---|
| AC1 | BR1 | Given a system account, when it opens home, neither the greeting nor its link appears anywhere in navigation. | `/` | Shell and menu search |
| AC2 | BR2 | Given the Admin IT preset, when login completes, Dasbor IT opens first. Penugasan Tiket remains available. | `/ticket/dashboard` | Home and sidebar |
| AC3 | BR2 | Given only dashboard read, when opening home, the first sidebar link opens Dasbor IT. Search lists it once. | `/` | Navigation |
| AC4 | BR2 | Given a system account without explicit keys, when visiting home, only Dasbor IT appears as a dashboard and opens automatically. | `/` | Navigation and home |
| AC5 | BR3 | Given only ticket read-all, when opening home, Penugasan Tiket opens with its existing defaults. | `/ticket/assignment` | Home |
| AC6 | BR3 | Given Staf IT with or without the Pemohon preset, when opening home, Antrean Saya opens. | `/ticket/worklist` | Home |
| AC7 | BR3 | Given the Pemohon preset, when opening home, Tiket Saya opens. Kalender IT remains available. | `/ticket` | Home and sidebar |
| AC8 | BR4 | Given only activity log read, when opening home, Log Aktivitas opens. | `/activity-log` | Home |
| AC9 | BR4 | Given only notification read, when opening home, Profil opens because the sidebar has no destination. | `/me` | Home |
| AC10 | BR5 | Given a regular account without keys, when the session loads, Akses Ditolak appears without navigation. | `/` | Shell |
| AC11 | BR5 | Given a pending session, when opening home, the loading indicator remains visible without a redirect. | `/` | Home |
| AC12 | BR6 | Given a Pemohon or Staf IT preset, when visiting Dasbor IT directly, the correct ticket page opens without a loop. | `/ticket/dashboard` | Route guard |
| AC13 | BR6 | Given either preset from AC12, when searching the menu, neither dashboard appears. | Menu search | Navigation |

QA scope includes black-box checks for AC1–AC13 and white-box checks for BR1–BR6.

## Abuse cases

| ID | Attempt | Expected result | Rule | Check |
|---|---|---|---|---|
| AB1 | Open a bookmarked dashboard URL after losing dashboard access. | The guard returns the person to an allowed destination. | BR6 | AC12 |
| AB4 | Request team metrics with only the Pemohon preset. | The API returns 403 without ticket metrics. | BR6 | Existing dashboard permission tests |

## Coverage

| ID | Category | Status | Evidence |
|---|---|---|---|
| C1 | Problem and outcome | Clear | User screenshot and AC1–AC4 |
| C2 | Actors and scope | Clear | ERP presets and RBAC BR8 |
| C3 | Scope | Clear | Navigation only |
| C4 | Rules and examples | Clear | BR1–BR6 and AC1–AC13 |
| C5 | Data lifecycle | N/A | No stored data changes |
| C6 | States | Clear | AC10–AC12 |
| C7 | Navigation | Clear | AC1–AC9, including confirmed A1. No list changes. |
| C8 | Failure and abuse | Clear | AB1 and AB4 |
| C9 | Integrations | N/A | No job or integration changes |
| C10 | Privacy | Clear | BR6 preserves server checks |
| C11 | Impact | Clear | Shell and ticket navigation only. No contract change. |
| C12 | Terminology | Clear | Existing menu labels |
| C13 | Completion | Clear | QA scope above |

## Clarifications

### Session 2026-12-20

- Q1 — Which dashboard should open after login? The user chose Dasbor IT and removed the greeting from the target behavior.
  This replaces navigation D4 and the IT Admin home decision in [S12 Q8](../ticket/dashboard/README.md#clarifications) for this change.
- Q2 — Where should a user without ticket or dashboard access land? The user confirmed A1.
  Open the first visible sidebar destination, then Profil if the sidebar has no links. BR5 still excludes regular accounts without Ticketing keys.

## Ready

Ready: 2026-12-20, user. The user approved BR1–BR6, AC1–AC13 and A1. No assumptions remain open.

### SA hand-off to ARC

Kujangga → Mikael, 2026-12-20. No open requirement questions.

- Self-review SA passed. Each rule has an example. The [screen flow and elements](ui.md#elements) cover all 13 acceptance criteria.
  Boundary cases include mixed keys, missing keys, pending sessions, empty navigation and a denied bookmark.
  The permission matrix covers seven actions across seven account examples.
- The approved scope changes frontend navigation only. No backend track or shared contract change is expected.
  The module index and the [navigation reference](../navigation.md) belong to ARC.
- The user chose inline execution with Codex GPT-6 for Kujangga (SA and FE). FE starts after the ARC hand-off.
  Mikael holds ARC. Ragel Listiyono holds QA.
- The user selected Claude Code Opus with high effort for document and code review, with a five-round limit.
  Stop before push. Do not create GitHub issues or milestones.
