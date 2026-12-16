import { describe, expect, it } from "vitest";

const sources = import.meta.glob<string>("/src/**/*.{ts,tsx}", { query: "?raw", import: "default", eager: true });

describe("integration client docs", () => {
    // docs/integration/ held the docs of the removed integration resources; the docs task removes it.
    it("no web source reads a file under docs/integration/", () => {
        const readers = Object.entries(sources)
            .filter(([path]) => !path.startsWith("/src/test/"))
            .filter(([, text]) => text.includes("docs/integration/"))
            .map(([path]) => path);

        expect(readers).toEqual([]);
    });
});
