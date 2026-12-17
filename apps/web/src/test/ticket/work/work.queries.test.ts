import { describe, expect, it } from "vitest";
import { TICKET_KEY } from "@/features/ticket/ticket.queries";
import { defaultWorklistSearch, workQueries } from "@/features/ticket/work/work.queries";

describe("work query keys", () => {
    it("puts the worklist under the ticket root key so one invalidation reloads it (flow → Web flow)", () => {
        const query = { tab: "to_close", page: 1, take: 20 } as const;
        expect(workQueries.list(query).queryKey).toEqual([TICKET_KEY, "worklist", query]);
        expect(workQueries.list(query).staleTime).toBe(30_000);
    });

    it("parses the default worklist search from the shared schema (AC5)", () => {
        expect(defaultWorklistSearch).toEqual({ tab: "active", page: 1, take: 20 });
    });
});
