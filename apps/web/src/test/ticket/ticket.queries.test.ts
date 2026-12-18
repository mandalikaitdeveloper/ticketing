import { describe, expect, it } from "vitest";
import { TARGET_SUGGESTION_KEY, TICKET_KEY, ticketQueries } from "@/features/ticket/ticket.queries";

describe("ticket query keys", () => {
    it("segments lists, details, category options, and history pages", () => {
        const list = { page: 2, take: 20, status: "new" } as const;
        const changes = { page: 3, take: 20 };
        expect(ticketQueries.list(list).queryKey).toEqual([TICKET_KEY, "list", list]);
        expect(ticketQueries.detail(42).queryKey).toEqual([TICKET_KEY, "detail", 42]);
        expect(ticketQueries.categories().queryKey).toEqual([TICKET_KEY, "categories"]);
        expect(ticketQueries.changes(42, changes).queryKey).toEqual([TICKET_KEY, "changes", 42, changes]);
        expect(ticketQueries.list(list).staleTime).toBe(30_000);
        expect(ticketQueries.changes(42, changes).staleTime).toBe(30_000);
    });

    it("splits the suggestion key by ticket, priority, and planned start", () => {
        const start = "2026-12-20T09:00:00+07:00";
        const now = ticketQueries.targetSuggestion(42, { priority: "high" }).queryKey;
        expect(now).toEqual([...TARGET_SUGGESTION_KEY, 42, { priority: "high" }]);
        expect(ticketQueries.targetSuggestion(42, { priority: "low" }).queryKey).not.toEqual(now);
        const scheduled = ticketQueries.targetSuggestion(42, { priority: "high", start_at: start }).queryKey;
        expect(scheduled).toEqual([...TARGET_SUGGESTION_KEY, 42, { priority: "high", start_at: start }]);
        expect(scheduled).not.toEqual(now);
        expect(ticketQueries.targetSuggestion(42, { priority: "high", start_at: "2026-12-21T09:00:00+07:00" }).queryKey).not.toEqual(scheduled);
        expect(ticketQueries.targetSuggestion(43, { priority: "high", start_at: start }).queryKey).not.toEqual(scheduled);
    });
});
