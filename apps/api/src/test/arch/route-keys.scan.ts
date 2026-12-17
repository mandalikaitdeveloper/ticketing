import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

/** One route registration found in a `*.route.ts` file: the file, the method, the path, and the keys of its first guard. */
export type RouteRegistration = { file: string; method: string; path: string; guard: "requirePerm" | "requireAnyPerm" | null; keys: string[] };

const METHODS = ["get", "post", "put", "patch", "delete"];
const MODULES_DIR = join(import.meta.dir, "..", "..", "modules");
const SRC_DIR = join(import.meta.dir, "..", "..");

function routeFiles(dir: string): string[] {
    return readdirSync(dir).flatMap((name) => {
        const full = join(dir, name);
        if (statSync(full).isDirectory()) return routeFiles(full);
        return name.endsWith(".route.ts") ? [full] : [];
    });
}

/** The text of the balanced parentheses that start at `open` (the index of the `(`), without the outer pair. */
function balanced(source: string, open: number): string {
    let depth = 0;
    for (let i = open; i < source.length; i++) {
        const char = source[i];
        if (char === "(") depth++;
        else if (char === ")") {
            depth--;
            if (depth === 0) return source.slice(open + 1, i);
        }
    }
    throw new Error("unbalanced parentheses in a route file");
}

/** The leaf names of `PERMISSIONS.ticketing.<leaf>` or `PERMISSIONS.<group>.<leaf>` inside one guard call. */
const leavesOf = (guardArgs: string): string[] => [...guardArgs.matchAll(/PERMISSIONS\.\w+\.(\w+)/g)].map((match) => match[1] as string);

/** Scan every route file under `src/modules` and list the registrations with the keys of the guard. No import of the app is needed. */
export function scanRouteRegistrations(): RouteRegistration[] {
    const found: RouteRegistration[] = [];
    for (const file of routeFiles(MODULES_DIR).sort()) {
        const source = readFileSync(file, "utf8");
        const pattern = new RegExp(`\\b\\w+Route\\.(${METHODS.join("|")})\\(`, "g");
        for (const match of source.matchAll(pattern)) {
            const open = match.index + match[0].length - 1;
            const args = balanced(source, open);
            const path = /^\s*"([^"]*)"/.exec(args)?.[1] ?? "?";
            const guardMatch = /\b(requireAnyPerm|requirePerm)\(/.exec(args);
            const guard = guardMatch ? (guardMatch[1] as "requirePerm" | "requireAnyPerm") : null;
            const keys = guardMatch ? leavesOf(balanced(args, guardMatch.index + guardMatch[0].length - 1)) : [];
            found.push({ file: relative(SRC_DIR, file), method: (match[1] as string).toUpperCase(), path, guard, keys });
        }
    }
    return found;
}

/** Every `.ts` file under `apps/` and `packages/` source, test files excluded, for the repo grep test. */
export function sourceFiles(root: string): string[] {
    const skip = new Set(["node_modules", "dist", ".output", ".turbo", "generated", "coverage"]);
    const walk = (dir: string): string[] =>
        readdirSync(dir).flatMap((name) => {
            if (skip.has(name)) return [];
            const full = join(dir, name);
            if (statSync(full).isDirectory()) return walk(full);
            return /\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name) ? [full] : [];
        });
    return walk(root);
}
