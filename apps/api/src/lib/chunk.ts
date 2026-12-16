/**
 * Run `work` on slices of at most `size` items, one slice at a time (C05).
 * Use it for user-sized input that would otherwise open one query per item at once.
 */
export async function forEachChunk<T>(items: readonly T[], size: number, work: (chunk: T[]) => Promise<unknown>): Promise<void> {
    for (let start = 0; start < items.length; start += size) {
        // Sequential on purpose: the next slice starts only after this one ends.
        await work(items.slice(start, start + size));
    }
}
