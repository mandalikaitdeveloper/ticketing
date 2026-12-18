import { expect, test } from "bun:test";

import { baseRef, prBaseBranch } from "../branch-base";

test("work branches use staging as the PR base", () => {
    for (const prefix of ["feature", "bugfix", "refactor", "chore", "docs"]) {
        expect(prBaseBranch(`${prefix}/short-name`)).toBe("staging");
    }
});

test("hotfix branches and staging (the release PR) use main", () => {
    expect(prBaseBranch("hotfix/prod-down")).toBe("main");
    expect(prBaseBranch("staging")).toBe("main");
});

test("main uses staging: the only PR with head main is the back-merge", () => {
    expect(prBaseBranch("main")).toBe("staging");
    expect(baseRef("main", () => true)).toBe("origin/staging");
});

test("baseRef returns the remote ref of the PR base", () => {
    expect(baseRef("feature/x", () => true)).toBe("origin/staging");
    expect(baseRef("hotfix/x", () => true)).toBe("origin/main");
    expect(baseRef("staging", () => true)).toBe("origin/main");
});

test("baseRef falls back to origin/main while origin/staging does not exist", () => {
    const onlyMain = (ref: string) => ref === "origin/main";
    expect(baseRef("feature/x", onlyMain)).toBe("origin/main");
    expect(baseRef("hotfix/x", onlyMain)).toBe("origin/main");
});
