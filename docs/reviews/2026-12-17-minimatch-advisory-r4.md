**REVISE**

| id | severity | file:line | finding | fix |
|---|---|---|---|---|
| F1 | medium | `docs/plans/2026-12-17-minimatch-advisory.md:23–27, 67–71` | **[Certain]** The revised trial instructions include `bun audit` and a safer restore for a clean tree. However, the reported call-site line and trial results are still not verifiable from Git; the plan says the trial output is not in Git. The instructions also don’t capture that output for a reproducer to inspect. | Label the call-site and trial results as observed, or add reproducible commands that capture the relevant output outside Git. Keep the clean-tree precondition for `git restore`. |
| F2 | low | `docs/plans/2026-12-17-minimatch-advisory.md:37` | **[Certain]** The reach claim is now bounded to searched imports and test/script use. The cited example is verifiable, but it points to `apps/web` only; the broader statement about patterns passed by `archunit` also covers API tests. | Add an API test pattern example or narrow the statement to the web test example. |

**[Certain]** The changes address both r3 findings’ core concerns: they add `bun audit` and safe restore steps, and qualify the reach statement as an inference without asserting a request-path trace. The remaining reproducibility gap means the requested verdict is **REVISE**.