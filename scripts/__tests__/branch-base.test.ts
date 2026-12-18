import { expect, test } from "bun:test";

import { baseRef, prBaseBranch } from "../branch-base";

test("every work branch and every hotfix branch uses dev as the PR base", () => {
    for (const prefix of ["feature", "bugfix", "hotfix", "refactor", "chore", "docs"]) {
        expect(prBaseBranch(`${prefix}/short-name`)).toBe("dev");
    }
});

test("dev, staging, and main have no PR base", () => {
    for (const branch of ["dev", "staging", "main"]) {
        expect(() => prBaseBranch(branch)).toThrow("long-lived branch");
        expect(() => baseRef(branch, () => true)).toThrow("long-lived branch");
    }
});

test("baseRef returns origin/dev", () => {
    expect(baseRef("feature/x", () => true)).toBe("origin/dev");
    expect(baseRef("hotfix/x", () => true)).toBe("origin/dev");
});

test("baseRef falls back to origin/staging, then origin/main, while origin/dev does not exist", () => {
    const stagingAndMain = (ref: string) => ref === "origin/staging" || ref === "origin/main";
    const onlyMain = (ref: string) => ref === "origin/main";
    expect(baseRef("feature/x", stagingAndMain)).toBe("origin/staging");
    expect(baseRef("hotfix/x", onlyMain)).toBe("origin/main");
    expect(baseRef("feature/x", () => false)).toBe("origin/dev");
});
