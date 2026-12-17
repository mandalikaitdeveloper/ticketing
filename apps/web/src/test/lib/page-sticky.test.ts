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

    // The negative margin and the padding of equal size keep the layout at rest unchanged; they must move together.
    it("each element pairs its negative margin with a padding of the same size", () => {
        const header = STICKY_PAGE_HEADER.split(/\s+/);
        expect(header).toContain("md:-mt-4");
        expect(header).toContain("md:pt-4");
        const footer = STICKY_PAGE_FOOTER.split(/\s+/);
        expect(footer).toContain("-mb-3");
        expect(footer).toContain("pb-3");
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
