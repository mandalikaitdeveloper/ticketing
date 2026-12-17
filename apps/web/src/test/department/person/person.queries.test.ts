import { QueryClient } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { STAFF_OPTIONS_KEY, personQueries } from "@/features/department/person/person.queries";
import * as service from "@/features/department/person/person.service";

vi.mock("@/features/department/person/person.service", () => ({ list: vi.fn() }));
afterEach(() => vi.resetAllMocks());

describe("person query options", () => {
    it("uses the staff options key and a 30 second stale time", () => {
        expect(STAFF_OPTIONS_KEY).toEqual(["person", "it-staff"]);
        expect(personQueries.staff(true).queryKey).toEqual(["person", "it-staff"]);
        expect(personQueries.staff(true).staleTime).toBe(30_000);
    });

    it("loads at most 100 IT staff when active", async () => {
        const response = { items: [], total: 0, page: 1, take: 100 };
        vi.mocked(service.list).mockResolvedValueOnce(response as never);

        const data = await new QueryClient().query(personQueries.staff(true));

        expect(data).toBe(response);
        expect(service.list).toHaveBeenCalledExactlyOnceWith({ it_staff: true, take: 100 });
    });

    it("does not call the service when inactive", async () => {
        const client = new QueryClient();
        // skipToken has no queryFn: the client refuses the run itself, and only that error is expected.
        await expect(client.query(personQueries.staff(false))).rejects.toThrow(/skipToken|queryFn/i);

        expect(service.list).not.toHaveBeenCalled();
        expect(client.getQueryData(STAFF_OPTIONS_KEY)).toBeUndefined();
    });
});
