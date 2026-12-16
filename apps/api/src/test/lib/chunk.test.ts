import { describe, expect, test } from "bun:test";
import { forEachChunk } from "../../lib/chunk.js";

// Review F1 (C05): the logout fan-out runs one chunk at a time.
describe("forEachChunk", () => {
    test("runs 250 items in chunks of at most 100, one chunk at a time, in order", async () => {
        const items = Array.from({ length: 250 }, (_, i) => i);
        let running = 0;
        let peak = 0;
        const sizes: number[] = [];
        const seen: number[] = [];

        await forEachChunk(items, 100, async (chunk) => {
            running += 1;
            peak = Math.max(peak, running);
            sizes.push(chunk.length);
            await new Promise((resolve) => setTimeout(resolve, 5));
            seen.push(...chunk);
            running -= 1;
        });

        expect(peak).toBe(1);
        expect(sizes).toEqual([100, 100, 50]);
        expect(seen).toEqual(items);
    });

    test("an empty list makes no call", async () => {
        let calls = 0;

        await forEachChunk([], 100, async () => { calls += 1; });

        expect(calls).toBe(0);
    });
});
