import { expect, test } from "bun:test";

import { baseRef, prBaseBranch } from "../branch-base";

test("work branches use staging as the PR base", () => {
    for (const prefix of ["feature", "bugfix", "refactor", "chore", "docs"]) {
        expect(prBaseBranch(`${prefix}/short-name`)).toBe("staging");
    }
});

test("hotfix branches, staging (the release PR), and main use main", () => {
    expect(prBaseBranch("hotfix/prod-down")).toBe("main");
    expect(prBaseBranch("staging")).toBe("main");
    expect(prBaseBranch("main")).toBe("main");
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
