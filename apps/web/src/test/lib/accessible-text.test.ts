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

// A second net for variants of those phrases ("select an option now", "No data"): the text of a default prop or of a
// text prop, in any case, with an English word that Indonesian text does not use. The words are UI vocabulary only.
const ENGLISH_WORD = /\b(select|search|found|results?|options?|command|loading|please|the|an?|for|to|of|no|run|close|cancel|save|delete|next|previous|submit|clear|apply|toggle|palette|inventory|range|data not|nothing|empty)\b/i;
// A text prop with a literal, also inside a JSX expression or a call: placeholder={t("Select an option")}.
const TEXT_PROP = /\b(?:placeholder|searchPlaceholder|emptyMessage|title|description|subtitle|label|aria-label|loadingText|confirmLabel|pendingLabel)\s*[=:]\s*\{?[^"'`\n]{0,40}["'`]([^"'`]+)["'`]/g;
// Literal child text in an expression: <CommandItem>{'Select an option'}</CommandItem>
const JSX_EXPRESSION_CHILD = />\s*\{\s*["'`]([^"'`]+)["'`]\s*\}\s*</g;
const DEFAULT_ASSIGNMENT = /^\s+(?:placeholder|searchPlaceholder|emptyMessage|title|description|subtitle|label|confirmLabel|pendingLabel) = ["'`]([^"'`]+)["'`],?\s*$/;
const JSX_EMPTY = />\s*([A-Za-z][A-Za-z ]+)\s*<\/Command(?:Empty|Item)>/g;

export function englishTexts(line: string): string[] {
    if (line.trimStart().startsWith("//") || line.trimStart().startsWith("*")) return [];
    const values = [
        ...[...line.matchAll(TEXT_PROP)].map((match) => match[1] ?? ""),
        ...(DEFAULT_ASSIGNMENT.exec(line)?.[1] ? [DEFAULT_ASSIGNMENT.exec(line)?.[1] ?? ""] : []),
        ...[...line.matchAll(JSX_EMPTY)].map((match) => match[1] ?? ""),
        ...[...line.matchAll(JSX_EXPRESSION_CHILD)].map((match) => match[1] ?? ""),
    ];
    return [...new Set(values)].filter((value) => ENGLISH_WORD.test(value));
}

describe("the scanner for English default texts", () => {
    it("finds a variant that differs by case or by an extra word", () => {
        expect(englishTexts('    placeholder = "select an option",')).toEqual(["select an option"]);
        expect(englishTexts('    emptyMessage = "No data available",')).toEqual(["No data available"]);
        expect(englishTexts('<Input placeholder="Search users" />')).toEqual(["Search users"]);
        expect(englishTexts("<CommandEmpty>Nothing found</CommandEmpty>")).toEqual(["Nothing found"]);
    });

    it("finds English text in a JSX expression", () => {
        expect(englishTexts('<Input placeholder={t("Select an option")} />')).toEqual(["Select an option"]);
        expect(englishTexts("<CommandItem>{'Select an option'}</CommandItem>")).toEqual(["Select an option"]);
        expect(englishTexts('<Input placeholder={"Search users"} />')).toEqual(["Search users"]);
        expect(englishTexts("<CommandEmpty>no results</CommandEmpty>")).toEqual(["no results"]);
        expect(englishTexts("<CommandItem>Select an option</CommandItem>")).toEqual(["Select an option"]);
    });

    it("lets Indonesian text and code strings pass", () => {
        expect(englishTexts('    placeholder = "Pilih salah satu",')).toEqual([]);
        expect(englishTexts('    emptyMessage = "Tidak ada hasil",')).toEqual([]);
        expect(englishTexts('    align = "center",')).toEqual([]);
        expect(englishTexts('<Button aria-label="Halaman berikutnya">')).toEqual([]);
        expect(englishTexts("// placeholder = \"Select an option\",")).toEqual([]);
    });
});

describe("visible default texts of the shared components", () => {
    it("are Indonesian (the phrases that QA or a review found)", () => {
        const hits = sourceFiles(COMPONENTS).flatMap((file) => {
            const lines = readFileSync(file, "utf8").split("\n");
            return ENGLISH_DEFAULTS.flatMap((phrase) =>
                lines.flatMap((line, index) => (line.includes(phrase) && !line.trimStart().startsWith("//") ? [`${file.slice(ROOT.length + 1)}:${index + 1}: ${phrase}`] : [])));
        });
        expect(hits).toEqual([]);
    });

    it("have no English text prop or default, in any case (a variant of the phrases above)", () => {
        const hits = sourceFiles(COMPONENTS).flatMap((file) =>
            readFileSync(file, "utf8").split("\n").flatMap((line, index) =>
                englishTexts(line).map((text) => `${file.slice(ROOT.length + 1)}:${index + 1}: ${text}`)));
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
