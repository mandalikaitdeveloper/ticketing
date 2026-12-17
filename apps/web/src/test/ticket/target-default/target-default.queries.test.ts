import { QueryClient } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { targetDefaultQueries } from "@/features/ticket/target-default/target-default.queries";
import * as service from "@/features/ticket/target-default/target-default.service";

vi.mock("@/features/ticket/target-default/target-default.service", () => ({ read: vi.fn(), save: vi.fn() }));
afterEach(() => vi.resetAllMocks());

describe("target default query options", () => {
    it("uses the fixed key and a 30 second stale time", () => {
        const options = targetDefaultQueries.detail();
        expect(options.queryKey).toEqual(["target-default"]);
        expect(options.staleTime).toBe(30_000);
    });

    it("reads the defaults through the service and never saves", async () => {
        const response = { high_hours: 4, medium_hours: 8, low_hours: 24 };
        vi.mocked(service.read).mockResolvedValueOnce(response);

        const data = await new QueryClient().fetchQuery(targetDefaultQueries.detail());

        expect(data).toBe(response);
        expect(service.read).toHaveBeenCalledOnce();
        expect(service.save).not.toHaveBeenCalled();
    });
});
