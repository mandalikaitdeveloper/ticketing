**REVISE**

| id | severity | file:line | finding | fix |
|---|---|---|---|---|
| F1 | Medium | `docs/plans/2026-12-17-minimatch-advisory.md:23` | **[Certain]** The plan now gives commands to capture the API and web gate output under `/tmp`, but it does not capture the `bun install` or `bun audit` output, or record their exit statuses. The claim that both commands exit 0 is therefore still only reported as an observation. | Label those results as observed trial results, or add reproduction steps that record their output and exit statuses. Keep trial output outside Git. |
| F2 | Low | `docs/plans/2026-12-17-minimatch-advisory.md:37` | **[Certain]** The plan adds an API test pattern example, addressing r4’s request. The cited file and line should still be checked against the current tree. | Confirm `apps/api/src/test/arch/layers.arch.test.ts:10` contains the stated `withName("*.schema.ts")` call. |

The plan addresses both r4 findings’ core concerns: it adds commands to capture gate output outside Git and includes an API example. F1 remains because the audit and install results are not captured or independently reproducible from the instructions.
Resolution (author): F1 fixed by labeling the install and audit results as observed and adding capture commands. F2 checked: `apps/api/src/test/arch/layers.arch.test.ts:10` holds `.withName("*.schema.ts")`. Review cap of 5 reached; docs-only change.
