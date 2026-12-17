import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// UI text and accessible text are Indonesian (QA r2). This guard names the English strings that QA found or that the
// shared components could carry. Add a pattern here when a new one shows up.
const ENGLISH = [
    /aria-label=\{?[`"']Toolbar/,
    /aria-label=\{?[`"'](Close|Select all|Select row|Breadcrumb)\b/,
    /sr-only[^>]*>\s*(Close|Open|Toggle|Previous|Next)\b/,
];

// Visible default texts of the shared components (placeholders, empty messages, titles). A screen that passes its own
// text hides a bad default, so the default itself is guarded (dispatch 12). Add a phrase when a new one shows up.
const ENGLISH_DEFAULTS = [
    "Select an option",
    "Search...",
    "No results found",
    "Command Palette",
    "Search for a command",
    "Inventory Data",
    "Range Bulan",
    "Sembunyikan password",
    "Tampilkan password",
];

const ROOT = join(__dirname, "../..");
const COMPONENTS = join(ROOT, "components");

function sourceFiles(dir: string): string[] {
    return readdirSync(dir).flatMap((name) => {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) return name === "test" ? [] : sourceFiles(path);
        return name.endsWith(".tsx") ? [path] : [];
    });
}

describe("visible default texts of the shared components", () => {
    it("are Indonesian", () => {
        const hits = sourceFiles(COMPONENTS).flatMap((file) => {
            const lines = readFileSync(file, "utf8").split("\n");
            return ENGLISH_DEFAULTS.flatMap((phrase) =>
                lines.flatMap((line, index) => (line.includes(phrase) && !line.trimStart().startsWith("//") ? [`${file.slice(ROOT.length + 1)}:${index + 1}: ${phrase}`] : [])));
        });
        expect(hits).toEqual([]);
    });
});

describe("accessible text", () => {
    it("has no English aria-label or screen reader text in the components and screens", () => {
        const hits = sourceFiles(ROOT).flatMap((file) => {
            const text = readFileSync(file, "utf8");
            return ENGLISH.filter((pattern) => pattern.test(text)).map((pattern) => `${file.slice(ROOT.length + 1)}: ${pattern}`);
        });
        expect(hits).toEqual([]);
    });
});
