#!/usr/bin/env bun
// The one rule for "which branch is the PR base of this branch" (docs/ai-development-flow.md §2.0.1).
//   bun scripts/branch-base.ts               prints the base ref, for example origin/dev
//   bun scripts/branch-base.ts --merge-base  fetches the base, prints the merge base with HEAD
//   --branch <name>                          uses <name> instead of the current branch
// Skills and docs call this script. They never repeat the rule.

/** The branch of the source: every work branch starts here and opens its PR here. */
export const BASE_BRANCH = "dev";
/** Written only by the promote workflow. Never a PR base or a PR head. */
export const CLEAN_COPY_BRANCHES = ["staging", "main"] as const;
/** Used only while `origin/dev` does not exist (the transition to the three-branch model). */
const TRANSITION_REFS = ["origin/staging", "origin/main"] as const;

/**
 * The PR base of a branch: `dev`, for every work branch and for `hotfix/*`.
 * `dev`, `staging`, and `main` are long-lived branches, never a PR head: this throws for them.
 */
export function prBaseBranch(branch: string): string {
    if (branch === BASE_BRANCH || (CLEAN_COPY_BRANCHES as readonly string[]).includes(branch)) {
        throw new Error(`${branch} is a long-lived branch: it has no PR base. Work on a job-type branch (flow §2.0.1).`);
    }
    return BASE_BRANCH;
}

/** The remote ref to compare with. It falls back to `origin/staging`, then `origin/main`, while `dev` does not exist. */
export function baseRef(branch: string, refExists: (ref: string) => boolean): string {
    const ref = `origin/${prBaseBranch(branch)}`;
    if (refExists(ref)) return ref;
    return TRANSITION_REFS.find(refExists) ?? ref;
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
