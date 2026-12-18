// The one list of runtime files (docs/ai-development-flow.md §2.0.1).
// `staging` and `main` hold only these files. `release-tree.ts` and `release-promote.ts` read it.
// A file is runtime when `bun install`, `bun run build`, or the running app needs it.

/** Files and folders that belong to the clean tree. A folder pattern ends with `/**`. */
export const INCLUDE: readonly string[] = [
    // Root: workspace, lockfile, build orchestration, deploy.
    "package.json",
    "bun.lock",
    "turbo.json",
    "tsconfig.base.json",
    ".gitignore",
    "deploy.sh",
    "ecosystem.config.cjs",
    // The root `prepare` script runs `bun run check:bun` during `bun install`.
    "scripts/check-bun-version.ts",
    // apps/api: source, Prisma schema and migrations, build and runtime config.
    "apps/api/package.json",
    "apps/api/tsconfig.json",
    "apps/api/tsconfig.build.json",
    "apps/api/prisma.config.ts",
    "apps/api/.env.example",
    "apps/api/.gitignore",
    "apps/api/prisma/schema.prisma",
    "apps/api/prisma/migrations/**",
    "apps/api/src/**",
    // apps/web: source, public files, build config.
    "apps/web/package.json",
    "apps/web/tsconfig.json",
    "apps/web/vite.config.ts",
    "apps/web/.env.example",
    "apps/web/.gitignore",
    "apps/web/public/**",
    "apps/web/src/**",
    // packages/shared: the wire contract that both apps import.
    "packages/shared/package.json",
    "packages/shared/tsconfig.json",
    "packages/shared/src/**",
];

/** Paths that never belong to the clean tree, even inside an included folder. */
export const EXCLUDE: readonly string[] = [
    "**/test/**",
    "**/tests/**",
    "**/__tests__/**",
    "**/__mocks__/**",
    "**/*.test.*",
    "**/*.spec.*",
];

function toRegExp(pattern: string): RegExp {
    let out = "";
    for (let i = 0; i < pattern.length; i++) {
        const ch = pattern[i] as string;
        if (ch === "*" && pattern[i + 1] === "*") {
            // `**/` matches zero or more folders; a trailing `**` matches the rest of the path.
            if (pattern[i + 2] === "/") {
                out += "(?:.*/)?";
                i += 2;
            } else {
                out += ".*";
                i += 1;
            }
        } else if (ch === "*") {
            out += "[^/]*";
        } else {
            out += ch.replace(/[.+?^${}()|[\]\\]/g, "\\$&");
        }
    }
    return new RegExp(`^${out}$`);
}

const INCLUDE_RULES = INCLUDE.map(toRegExp);
const EXCLUDE_RULES = EXCLUDE.map(toRegExp);

/** True when a repo-relative path (slash separators) belongs to the clean tree. */
export function isRuntimeFile(path: string): boolean {
    if (!INCLUDE_RULES.some((rule) => rule.test(path))) return false;
    return !EXCLUDE_RULES.some((rule) => rule.test(path));
}

/** The runtime files among `paths`, in the same order. */
export function filterRuntimeFiles(paths: readonly string[]): string[] {
    return paths.filter(isRuntimeFile);
}
