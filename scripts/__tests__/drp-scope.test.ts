import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

// DRP_SCOPE_ROOT lets a failing-run check scan a scratch copy under /tmp.
const ROOT = process.env.DRP_SCOPE_ROOT ?? join(import.meta.dir, "../..");
const SCAN_ROOTS = ["apps", "packages", "scripts", ".github"];
const SKIP_DIRS = new Set(["node_modules", "dist", ".output", ".nitro", ".tanstack", ".turbo"]);
// Built from two parts so that this file does not match its own scan.
const ERP_PACKAGE_SCOPE = "@erp" + "/";

function* walk(dir: string): Generator<string> {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
        if (entry.isDirectory()) {
            if (!SKIP_DIRS.has(entry.name)) yield* walk(join(dir, entry.name));
        } else if (entry.isFile()) {
            yield join(dir, entry.name);
        }
    }
}

describe("DRP naming scope", () => {
    test("no file under apps, packages, scripts, or .github names the old package scope", () => {
        const hits: string[] = [];
        for (const root of SCAN_ROOTS) {
            for (const file of walk(join(ROOT, root))) {
                if (readFileSync(file).includes(ERP_PACKAGE_SCOPE)) hits.push(file.slice(ROOT.length + 1));
            }
        }
        expect(hits).toEqual([]);
    });

    test("the default brand name is DRP", () => {
        const source = readFileSync(join(ROOT, "apps/web/src/lib/brand.ts"), "utf8");
        expect(source).toMatch(/export const DEFAULT_BRAND_NAME = "DRP";/);
    });
});
