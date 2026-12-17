import { describe, expect, it } from "vitest";
import { TICKET_KEY, ticketQueries } from "@/features/ticket/ticket.queries";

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
});
