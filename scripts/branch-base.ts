#!/usr/bin/env bun
// The one rule for "which branch is the PR base of this branch" (docs/ai-development-flow.md §2.0).
//   bun scripts/branch-base.ts               prints the base ref, for example origin/staging
//   bun scripts/branch-base.ts --merge-base  fetches the base, prints the merge base with HEAD
//   --branch <name>                          uses <name> instead of the current branch
// Skills and docs call this script. They never repeat the rule.

/** The integration branch: work branches start here and open their PR here. */
export const INTEGRATION_BRANCH = "staging";
/** The release branch: hotfix branches start here, and the release PR goes here. */
export const RELEASE_BRANCH = "main";

/**
 * The PR base of a branch: `main` for `hotfix/*` and for `staging` (the release PR).
 * The only PR with head `main` is the back-merge after a hotfix, so `main` gives `staging`.
 */
export function prBaseBranch(branch: string): string {
    if (branch === INTEGRATION_BRANCH || branch.startsWith("hotfix/")) {
        return RELEASE_BRANCH;
    }
    return INTEGRATION_BRANCH;
}

/** The remote ref to compare with. It falls back to `origin/main` while `staging` does not exist. */
export function baseRef(branch: string, refExists: (ref: string) => boolean): string {
    const base = prBaseBranch(branch);
    return base === INTEGRATION_BRANCH && !refExists(`origin/${base}`) ? `origin/${RELEASE_BRANCH}` : `origin/${base}`;
}

function git(args: string[]): { ok: boolean; out: string } {
    const result = Bun.spawnSync(["git", ...args]);
    return { ok: result.exitCode === 0, out: result.stdout.toString().trim() };
}

function currentBranch(): string {
    const name = git(["rev-parse", "--abbrev-ref", "HEAD"]);
    if (!name.ok) throw new Error("cannot read the current branch");
    return name.out;
}

/** Fetches the base branch of `branch`; a failed fetch keeps the last fetched copy. */
function fetchBase(branch: string): void {
    const base = prBaseBranch(branch);
    git(["fetch", "--quiet", "origin", base]);
}

if (import.meta.main) {
    try {
        const i = process.argv.indexOf("--branch");
        const named = i === -1 ? undefined : process.argv[i + 1];
        if (i !== -1 && !named) throw new Error("--branch needs a value");
        const branch = named ?? currentBranch();
        const mergeBase = process.argv.includes("--merge-base");
        if (mergeBase) fetchBase(branch);
        const ref = baseRef(branch, (r) => git(["rev-parse", "--verify", "--quiet", `refs/remotes/${r}`]).ok);
        if (!mergeBase) {
            console.log(ref);
        } else {
            const base = git(["merge-base", ref, "HEAD"]);
            if (!base.ok || !base.out) throw new Error(`cannot calculate the merge base of ${ref} and HEAD`);
            console.log(base.out);
        }
    } catch (error) {
        console.error(error instanceof Error ? error.message : "branch-base failed");
        process.exitCode = 1;
    }
}
