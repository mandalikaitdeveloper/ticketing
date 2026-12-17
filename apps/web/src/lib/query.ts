import { QueryClient } from "@tanstack/react-query";

export function MakeQueryClient() {
    return new QueryClient({
        defaultOptions: {
            queries: {
                refetchOnWindowFocus: false,
                retry: (failureCount, error) => {
                    const status = (error as { status?: number }).status;
                    // A 4xx is a final answer (401/403 auth, 404 not found, 409/422 rule): the same request
                    // gives the same answer, and a retry only delays the message. Only 408 may pass.
                    // 429 = rate-limited; retrying immediately re-triggers the same block, so back off instead.
                    if (status && status >= 400 && status < 500 && status !== 408) return false;
                    return failureCount < 2;
                },
                staleTime: 15 * 60 * 1000,
                gcTime: 5 * 60 * 1000,
            },
        },
    });
}
