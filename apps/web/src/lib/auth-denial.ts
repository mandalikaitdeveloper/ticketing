import { useEffect, useState } from "react";
import { useQueryClient, type QueryKey } from "@tanstack/react-query";

// Hooks of the feature reads share this one rule: after a 401 or 403 no read shows prior data.

/**
 * Latch for the reads of one feature after a 401 or 403 (ui.md: "Hide prior data").
 * Usage: `enabled = allowed && !latched`, then `latchOn(<a read failed with 401 or 403>)`.
 * A latch turns the reads off first. Then it removes the other cached queries under `rootKey`.
 * The removal cannot rebuild a still-enabled observer and start a request. A failed query stays
 * in the cache (it holds the denial, not rows for the screen), so nothing refetches in a loop.
 */
export function useAuthDenialLatch(rootKey: QueryKey) {
    const queryClient = useQueryClient();
    const [latched, setLatched] = useState(false);

    // Runs after the render in which every read is already disabled.
    useEffect(() => {
        if (!latched) return;
        queryClient.removeQueries({
            queryKey: rootKey,
            predicate: (query) => query.state.status !== "error",
        });
    }, [latched, queryClient, rootKey]);

    return {
        latched,
        // React allows a state update of the own component during render; it re-renders at once.
        latchOn: (authError: boolean) => {
            if (authError && !latched) setLatched(true);
        },
    };
}
