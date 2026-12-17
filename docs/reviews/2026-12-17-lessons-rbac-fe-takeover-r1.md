# lessons-rbac-fe-takeover review r1 (codex gpt-6-luna medium, read-only, HEAD 800de6f, 3 slices)

## Slice A

Files:
- .agents/skills/backend-dev-flow/references/dependencies.md
- .agents/skills/feature-plan/SKILL.md
- .agents/skills/frontend-forms/SKILL.md
- .agents/skills/frontend-route/SKILL.md
- .agents/skills/frontend-security-review/SKILL.md
- .agents/skills/lessons-learned/references/review-lessons.md
- .agents/skills/orchestrator/references/review-loop.md
- .agents/skills/orchestrator/references/worker-spec.md
- docs/ai-development-flow.md
- docs/conventions/testing-policy.md

REVISE

| id | severity | file:line | finding | fix |
|---|---|---|---|---|
| L195 | medium | [docs/lessons/L195-parallel-restore-own-files.md](/Users/mandalika/orca/workspaces/ticketing/lessons-rbac-fe/docs/lessons/L195-parallel-restore-own-files.md:16) | **[Certain]** The rule says each parallel agent restores files with `git checkout -- <own path>`, but the guard and L110 require workers to use `git apply -R`. The rule conflicts with its cited guard and the worker spec. | State that the owner restores its own files with `git checkout -- <own path>` in-session; workers use `git apply -R`. |
| L188 | low | [docs/ai-development-flow.md](/Users/mandalika/orca/workspaces/ticketing/lessons-rbac-fe/docs/ai-development-flow.md:355) | **[Likely]** The guard names `sidebar.config.ts` and `routeTree.gen.ts` as “exact-list tests,” but they are config/generated files. The layout tests are the test files. | Name the exact test files, or call these “shared config files” and list the layout tests separately. |

**[Certain]** The remaining L187–L200 guard references match their cited locations, and the README index rows match the lesson files. The four L189 test names exist. The reviewed additions otherwise follow the requested sentence-length and active-voice rules.
## Slice B

Files:
- docs/lessons/L187-bash-cd-persists.md
- docs/lessons/L188-union-merge-shared-config.md
- docs/lessons/L189-sidebar-entry-exact-list-tests.md
- docs/lessons/L190-loader-copy-deprecated-call.md
- docs/lessons/L191-form-dom-id-per-page.md
- docs/lessons/L192-grep-skills-for-removed-symbol.md
- docs/lessons/L193-fe-ownership-names-app-folder.md
- docs/lessons/README.md

REVISE

| id | severity | file:line | finding | fix |
|---|---|---|---|---|
| [Certain] L192 | Major | [L192-grep-skills-for-removed-symbol.md](/Users/mandalika/orca/workspaces/ticketing/lessons-rbac-fe/docs/lessons/L192-grep-skills-for-removed-symbol.md:20) | The cited `feature-plan` Ownership rules do not require grepping `.agents/skills` for removed symbols. The fixed `frontend-security-review` line records the RBAC cleanup, but does not guard future removals. | Add a plan checklist instruction to grep `.agents/skills` for removed symbols and update the lesson’s guard citation. |
| [Certain] L193 | Major | [L193-fe-ownership-names-app-folder.md](/Users/mandalika/orca/workspaces/ticketing/lessons-rbac-fe/docs/lessons/L193-fe-ownership-names-app-folder.md:20) | The cited ownership rule lists routes under `apps/web/src/app/(application)/<module>/`; it does not grant FE ownership of `apps/web/src/app/`, where the incident’s root `route.tsx` lives. | Add the relevant `apps/web/src/app/` path to the ownership rule and plan guidance. |
| [Certain] README | Minor | [README.md](/Users/mandalika/orca/workspaces/ticketing/lessons-rbac-fe/docs/lessons/README.md:24) | L002’s index rule changed, but its lesson file was not among the requested files, so this review cannot verify that row against its entry. This change is outside L187–L200. | Keep the L002 change out of this commit, or include its lesson entry in the review scope. |
## Slice C

Files:
- docs/lessons/L194-red-fails-on-assertion.md
- docs/lessons/L195-parallel-restore-own-files.md
- docs/lessons/L196-fork-writes-owner-commits.md
- docs/lessons/L197-docs-plan-trial-output-observed.md
- docs/lessons/L198-reviewer-needs-installed-package-path.md
- docs/lessons/L199-review-spec-binding-rows.md
- docs/lessons/L200-worker-outcome-first-line.md

REVISE

| id | severity | file:line | finding | fix |
|---|---|---|---|---|
| L195 | Medium [Certain] | `docs/lessons/L195-parallel-restore-own-files.md:15` | The rule says every parallel agent restores files with `git checkout`. The cited flow §6.3 and L110 specify `git checkout` in a session, but `git apply -R` in a worker. The README repeats the broader, conflicting rule. | State the session/worker distinction in the rule and index row. |
| L194 | None [Certain] | `docs/lessons/README.md:210` | Index row matches the lesson file. Its cited testing-policy guard exists and describes the same rule. | — |
| L196 | None [Certain] | `docs/lessons/README.md:212` | Index row matches the lesson file. Flow §6.5 contains the explicit-path commit guard. | — |
| L197 | None [Certain] | `docs/lessons/README.md:213` | Index row matches the lesson file. Feature-plan step 11 contains the reproduction-command and “observed” guard. | — |
| L198 | None [Certain] | `docs/lessons/README.md:214` | Index row matches the lesson file. The cited review-lessons section contains the bun store path instruction. | — |
| L199 | None [Certain] | `docs/lessons/README.md:215` | Index row matches the lesson file. Review-loop step 2 contains the binding/provisional rows instruction. | — |
| L200 | None [Certain] | `docs/lessons/README.md:216` | Index row matches the lesson file. The worker-spec template requires the exact Outcome line first. | — |

[Certain] The remaining lessons state one rule each, include an incident and a cited guard, and follow the requested sentence limits. The README rows match their lesson files.
## Disposition (orchestrator)

- All findings accepted. L002 README row: the change is intended (reviewer slices); r2 includes docs/lessons/L002 in scope.
