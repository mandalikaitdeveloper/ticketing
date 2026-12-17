import { QueryClient } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TICKET_KEY } from "@/features/ticket/ticket.queries";
import { REPLY_KEY, replyQueries } from "@/features/ticket/reply/reply.queries";
import * as service from "@/features/ticket/reply/reply.service";

vi.mock("@/features/ticket/reply/reply.service", () => ({ list: vi.fn() }));
afterEach(() => vi.resetAllMocks());

describe("reply query options", () => {
    it("keys the list by ticket number and query, under the ticket key", () => {
        const query = { page: 2, take: 20 };
        const options = replyQueries.list(12, query);
        expect(REPLY_KEY).toBe("replies");
        expect(options.queryKey).toEqual([TICKET_KEY, "replies", 12, query]);
        expect(options.staleTime).toBe(30_000);
        expect(replyQueries.list(13, query).queryKey).not.toEqual(options.queryKey);
        expect(replyQueries.list(12, { page: 3, take: 20 }).queryKey).not.toEqual(options.queryKey);
    });

    it("calls the service with the exact number and query", async () => {
        const query = { page: 2, take: 20 };
        const response = { items: [], total: 0, page: 2, take: 20, query };
        vi.mocked(service.list).mockResolvedValueOnce(response as never);

        const data = await new QueryClient().fetchQuery(replyQueries.list(12, query));

        expect(data).toBe(response);
        expect(service.list).toHaveBeenCalledExactlyOnceWith(12, query);
    });
});
