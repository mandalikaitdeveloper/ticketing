import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { STICKY_PAGE_FOOTER, STICKY_PAGE_HEADER } from "@/lib/page-sticky";

// A sticky element in the shell sticks to the content box of <main>, so the padding of <main> shows as a gap above or below it
// (QA r4). The negative offsets of the shared classes must equal that padding.
const SHELL = readFileSync(join(__dirname, "../../app/(application)/route.tsx"), "utf8");
const padding = /<main className="[^"]*\bp-(\d+) md:p-(\d+)\b[^"]*"/.exec(SHELL);

describe("sticky page classes (DS-F06)", () => {
    it("reads the padding of the shell <main>", () => {
        expect(padding).not.toBeNull();
    });

    it("the header offset equals the md padding and the header is sticky from md up only", () => {
        const tokens = STICKY_PAGE_HEADER.split(/\s+/);
        expect(tokens).toContain(`md:-top-${padding?.[2]}`);
        expect(tokens).toContain("md:sticky");
        expect(tokens).not.toContain("sticky");
    });

    it("the footer offsets equal the padding at both sizes", () => {
        const tokens = STICKY_PAGE_FOOTER.split(/\s+/);
        expect(tokens).toContain(`-bottom-${padding?.[1]}`);
        expect(tokens).toContain(`md:-bottom-${padding?.[2]}`);
        expect(tokens).toContain("sticky");
    });
});
