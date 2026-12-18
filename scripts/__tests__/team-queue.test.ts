import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseTeam } from "../team-config.ts";
import { deriveQaPassed, holderConfig, lastHandOff, moduleFacts, parseFeatures, qaPassedWithSignOff, queueFor, releasedDevSha, render, statusOf } from "../team-queue.ts";

const prd = `# Product PRD

## Features

| Area | Feature | Module | Status | Next | Plan |
|---|---|---|---|---|---|
| Sales | Quotations | \`quotation\` | ready | ARC | — |
| Sales | Sales orders | \`sales-order\` | ready | ARC | — |
| Sales | Invoices | \`invoice\` | contract-locked | BE, FE | [\`2026-11-20-invoice\`](../plans/2026-11-20-invoice.md) |
| Sales | Returns | \`return\` | qa | QA | [\`2026-11-21-return\`](../plans/2026-11-21-return.md) |
| Master | Units | \`master\` | implemented; simplify: implemented | - | — |
`;

const readme = `# Quotation

## Business rules

| ID | Rule | Source | Enforced in | Status |
|---|---|---|---|---|
| BR1 | Rule one | user | service | planned |
| BR2 | Rule two | user | service | planned |

## Acceptance criteria

| ID | BR | Example | Screen | Test |
|---|---|---|---|---|
| AC1 | BR1 | Given a, when b, then c | - | t |
| AC2 | BR1 | Given a, when x, then rejected | - | t |
| AC3 | BR2 | Given a, when b, then c | - | t |

## Ready

SA hand-off 2026-11-15: Ready passed, self-review SA done (every BR has an AC).
`;

const files: Record<string, string> = {
    "docs/modules/quotation/README.md": readme,
    "docs/modules/quotation/ui.md": "# UI\n",
    "docs/plans/2026-11-20-invoice.md":
        "## Tasks\n\n| T19 | qa | QA | hand-off | – |\n\n## Ledger\n\n| Stage | Commit |\n|---|---|\n| hand-off ARC → BE, FE | abc1234 |\n",
    "docs/plans/2026-11-21-return.md": "- QA report: `docs/qa/2026-11-25-return.md`\n",
    "docs/qa/2026-11-25-return.md": "# QA\n\nHead commit: `abc1234` · Team mode: team · QA holder: Dewi\nResult: PASS · Sign-off: Dewi, 2026-11-25\n",
};
const read = (path: string) => files[path];

describe("team queue", () => {
    test("a status cell with extra text keeps its first known status", () => {
        expect(statusOf("implemented; simplify: implemented")).toBe("implemented");
        expect(statusOf("contract-locked")).toBe("contract-locked");
        expect(statusOf("in progress")).toBe("in progress");
        expect(statusOf("something else")).toBe("unknown");
    });

    test("rows parse with their Next positions and plan link", () => {
        const rows = parseFeatures(prd);
        expect(rows).toHaveLength(5);
        expect(rows[2]).toMatchObject({ module: "invoice", status: "contract-locked", next: ["BE", "FE"], plan: "docs/plans/2026-11-20-invoice.md" });
        expect(rows[4]?.next).toEqual([]);
    });

    test("ARC sees every module that SA handed off", () => {
        const rows = parseFeatures(prd);
        expect(queueFor(rows, "ARC").map((r) => r.module)).toEqual(["quotation", "sales-order"]);
        expect(queueFor(rows, "FE").map((r) => r.module)).toEqual(["invoice"]);
    });

    test("module facts give the README link, BR and AC counts, and the SA Ready note", () => {
        const facts = moduleFacts("quotation", undefined, read);
        expect(facts).toMatchObject({ readme: "docs/modules/quotation/README.md", ui: "docs/modules/quotation/ui.md", brCount: 2, acCount: 3 });
        expect(facts.readyNote).toContain("SA hand-off");
    });

    test("the last hand-off row of the plan ledger is shown", () => {
        expect(moduleFacts("invoice", "docs/plans/2026-11-20-invoice.md", read).lastHandOff).toContain("hand-off ARC → BE, FE");
    });

    test("render lists each owner with its holder and waiting modules", () => {
        const out = render(parseFeatures(prd), ["ARC", "QA"], (o) => (o === "ARC" ? "Budi" : "-"), read);
        expect(out).toContain("## ARC (Budi) — 2 waiting");
        expect(out).toContain("README: docs/modules/quotation/README.md (BR 2, AC 3)");
        expect(out).toContain("README: none yet (docs/modules/sales-order/)");
        expect(out).toContain("## QA (-) — 1 waiting");
    });

    test("a qa row with a PASS QA report becomes qa-passed and waits for the user", () => {
        const rows = deriveQaPassed(parseFeatures(prd), read, () => undefined, () => false);
        expect(rows[3]).toMatchObject({ module: "return", status: "qa-passed", next: ["USER"] });
        expect(queueFor(rows, "QA")).toEqual([]);
        expect(queueFor(rows, "USER").map((r) => r.module)).toEqual(["return"]);
    });

    test("a qa row without a PASS report stays with QA", () => {
        const pending = (path: string) => (path.endsWith("return.md") && path.startsWith("docs/qa") ? "Result: PENDING\n" : read(path));
        expect(deriveQaPassed(parseFeatures(prd), pending, () => undefined, () => false)[3]?.status).toBe("qa");
    });

    const sameInRelease = (path: string) => (path === "docs/qa/2026-11-25-return.md" ? read(path) : undefined);

    test("a qa-passed row whose signed head commit is in the released dev commit shows as implemented", () => {
        const merged: string[] = [];
        const rows = deriveQaPassed(parseFeatures(prd), read, sameInRelease, (sha) => {
            merged.push(sha);
            return sha === "abc1234";
        });
        expect(rows[3]).toMatchObject({ module: "return", status: "implemented", next: [] });
        expect(merged).toEqual(["abc1234"]);
        expect(queueFor(rows, "USER")).toEqual([]);
    });

    test("a PASS report whose head commit is not merged stays qa-passed", () => {
        expect(deriveQaPassed(parseFeatures(prd), read, sameInRelease, () => false)[3]).toMatchObject({ status: "qa-passed", next: ["USER"] });
    });

    test("an old PASS report in the released dev commit for another head commit does not count as released", () => {
        const oldPass = (path: string) =>
            path === "docs/qa/2026-11-25-return.md" ? "Head commit: `0dd0000` · Team mode: team\nResult: PASS · Sign-off: Dewi, 2026-11-20\n" : undefined;
        expect(deriveQaPassed(parseFeatures(prd), read, oldPass, () => true)[3]).toMatchObject({ status: "qa-passed", next: ["USER"] });
    });

    test("an older or pending report in the released dev commit does not count as released", () => {
        const inRelease = (path: string) => (path === "docs/qa/2026-11-25-return.md" ? "Result: PENDING · Sign-off: pending\n" : undefined);
        expect(deriveQaPassed(parseFeatures(prd), read, inRelease, () => true)[3]).toMatchObject({ status: "qa-passed", next: ["USER"] });
    });

    test("only a final PASS with a named, dated sign-off counts", () => {
        expect(qaPassedWithSignOff("Result: PASS · Sign-off: Dewi, 2026-11-25")).toBe(true);
        expect(qaPassedWithSignOff("Result: PASS | FAIL | PENDING (user black box sign-off; solo only) · Sign-off: <name, YYYY-MM-DD | pending>")).toBe(false);
        expect(qaPassedWithSignOff("Result: PASS · Sign-off: pending")).toBe(false);
        expect(qaPassedWithSignOff("Result: PASS")).toBe(false);
        expect(qaPassedWithSignOff("Result: FAIL · Sign-off: Dewi, 2026-11-25")).toBe(false);
        expect(qaPassedWithSignOff("Result: PASS · Sign-off: -, 2026-11-25")).toBe(false);
        expect(qaPassedWithSignOff("Result: PASS · Sign-off: TBD, 2026-11-25")).toBe(false);
        expect(qaPassedWithSignOff("Result: PASS · Sign-off: N/A, 2026-11-25")).toBe(false);
        expect(qaPassedWithSignOff("Result: PASS · Sign-off: , 2026-11-25")).toBe(false);
    });

    test("the last hand-off comes only from ledger rows with a commit", () => {
        expect(lastHandOff("## Tasks\n\n| T19 | hand-off to QA |\n\n## Ledger\n\n| Stage | Commit |\n|---|---|\n")).toBeUndefined();
        expect(lastHandOff("## Ledger\n\n| hand-off BE → ARC | PR #12 |\n| hand-off FE → ARC | 1a2b3c4 |\n")).toContain("FE → ARC");
    });

    test("the repo PRD parses and every row has a known status", () => {
        const rows = parseFeatures(readFileSync("docs/prd/README.md", "utf8"));
        expect(rows.length).toBeGreaterThan(0);
        expect(rows.filter((r) => r.status === "unknown").map((r) => r.module)).toEqual([]);
    });
});

describe("holderConfig", () => {
    const team = "Mode: team\n\n## Positions\n\n| Code | Holder | Email | Login |\n|---|---|---|---|\n| ARC | Budi | budi@example.test | budi |\n";

    test("returns the config of the staging policy, not the working tree", () => {
        const config = parseTeam(team);
        expect(holderConfig({ config, ref: "origin/staging", fetched: true })).toBe(config);
    });

    test("an unreadable staging policy fails closed and names the ref", () => {
        expect(() => holderConfig({ ref: "origin/staging", fetched: true, error: "missing" })).toThrow("origin/staging");
    });
});

describe("releasedDevSha", () => {
    let repo: string;
    const sh = (...args: string[]) =>
        Bun.spawnSync(["git", "-c", "user.name=t", "-c", "user.email=t@example.test", ...args], { cwd: repo }).stdout.toString().trim();

    beforeEach(() => {
        repo = mkdtempSync(join(tmpdir(), "team-queue-test-"));
        sh("init", "-q", "-b", "main");
        // `git log origin/main` reads this ref; a plain ref is enough for the test.
        sh("commit", "-q", "--allow-empty", "-m", "release(main): staging aaaaaaa", "-m", `Source: staging@${"a".repeat(40)}\nSource: dev@${"1".repeat(40)}`);
        sh("update-ref", "refs/remotes/origin/main", "HEAD");
    });

    afterEach(() => rmSync(repo, { recursive: true, force: true }));

    test("reads the newest Source: dev@ line on origin/main", () => {
        expect(releasedDevSha(repo)).toBe("1".repeat(40));
        sh("commit", "-q", "--allow-empty", "-m", "release(main): staging bbbbbbb", "-m", `Source: staging@${"b".repeat(40)}\nSource: dev@${"2".repeat(40)}`);
        sh("update-ref", "refs/remotes/origin/main", "HEAD");
        expect(releasedDevSha(repo)).toBe("2".repeat(40));
    });

    test("ignores a commit without the line", () => {
        sh("commit", "-q", "--allow-empty", "-m", "chore: unrelated");
        sh("update-ref", "refs/remotes/origin/main", "HEAD");
        expect(releasedDevSha(repo)).toBe("1".repeat(40));
    });

    test("returns undefined before the first release", () => {
        sh("update-ref", "-d", "refs/remotes/origin/main");
        expect(releasedDevSha(repo)).toBeUndefined();
    });
});
