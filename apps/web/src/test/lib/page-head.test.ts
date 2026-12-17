import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { pageHead } from "@/lib/page-head";

const APPLICATION_ROUTES = join(__dirname, "../../app/(application)");

function routeFiles(dir: string): string[] {
    return readdirSync(dir).flatMap((name) => {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) return routeFiles(path);
        return path.endsWith(".tsx") && name !== "route.tsx" ? [path] : [];
    });
}

describe("pageHead (F4)", () => {
    it("builds the tab title as '<brand> — <page>'", () => {
        expect(pageHead("Tiket Saya")).toEqual({ meta: [{ title: "Ticketing — Tiket Saya" }] });
    });

    it("names the tab Akses Ditolak when the shell shows that page", () => {
        expect(pageHead("Dashboard", { accessDenied: true }).meta[0]).toEqual({ title: "Ticketing — Akses Ditolak" });
        expect(pageHead("Dashboard", { accessDenied: false }).meta[0]).toEqual({ title: "Ticketing — Dashboard" });
        expect(pageHead("Dashboard", {}).meta[0]).toEqual({ title: "Ticketing — Dashboard" });
    });

    it("keeps the page name as plain text for a ticket number", () => {
        expect(pageHead("TKT-1087").meta[0]).toEqual({ title: "Ticketing — TKT-1087" });
    });
});

describe("route titles (F4)", () => {
    it("every page route of the application shell sets its own tab title", () => {
        const missing = routeFiles(APPLICATION_ROUTES)
            // A line that starts with the option, so a comment or a string that holds "head:" does not count.
            .filter((file) => !/^\s*head: /m.test(readFileSync(file, "utf8")))
            .map((file) => file.slice(APPLICATION_ROUTES.length + 1));
        expect(missing).toEqual([]);
    });
});
