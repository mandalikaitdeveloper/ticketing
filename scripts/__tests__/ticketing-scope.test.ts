import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

// TICKETING_SCOPE_ROOT lets a failing-run check scan a scratch copy under /tmp.
const ROOT = process.env.TICKETING_SCOPE_ROOT ?? join(import.meta.dir, "../..");
const SCAN_ROOTS = ["apps", "packages", "scripts", ".github"];
const SKIP_DIRS = new Set(["node_modules", "dist", ".output", ".nitro", ".tanstack", ".turbo"]);
// Built from two parts so that this file does not match its own scan.
const ERP_PACKAGE_SCOPE = "@erp" + "/";
const DRP_PACKAGE_SCOPE = "@drp" + "/";
const DRP_PERMISSION_KEY = '"drp' + ":";
// Historical fixtures that must keep a DRP permission key (ADR 0011 item 8).
const DRP_KEY_FIXTURES = new Set([
    "apps/api/src/test/lib/paseto.test.ts",
    "apps/api/src/test/activity-log/legacy-permission.test.ts",
]);

function* walk(dir: string): Generator<string> {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
        if (entry.isDirectory()) {
            if (!SKIP_DIRS.has(entry.name)) yield* walk(join(dir, entry.name));
        } else if (entry.isFile()) {
            yield join(dir, entry.name);
        }
    }
}

/** Source files whose text can name a package scope or a permission key. */
function isSource(file: string): boolean {
    return /\.(ts|tsx)$/.test(file) || file.endsWith("package.json");
}

function scan(match: (relative: string, text: string) => boolean): string[] {
    const hits: string[] = [];
    for (const root of SCAN_ROOTS) {
        for (const file of walk(join(ROOT, root))) {
            // `relative` copes with a trailing separator in TICKETING_SCOPE_ROOT.
            const path = relative(ROOT, file).replaceAll("\\", "/");
            if (match(path, readFileSync(file, "utf8"))) hits.push(path);
        }
    }
    return hits;
}

describe("Ticketing naming scope", () => {
    test("no file under apps, packages, scripts, or .github names the ERP package scope", () => {
        expect(scan((_, text) => text.includes(ERP_PACKAGE_SCOPE))).toEqual([]);
    });

    test("no source file names the DRP package scope", () => {
        expect(scan((file, text) => isSource(file) && text.includes(DRP_PACKAGE_SCOPE))).toEqual([]);
    });

    test("no source file names a DRP permission key, apart from the historical fixtures", () => {
        const hits = scan((file, text) => isSource(file) && !DRP_KEY_FIXTURES.has(file) && text.includes(DRP_PERMISSION_KEY));
        expect(hits).toEqual([]);
    });
});
