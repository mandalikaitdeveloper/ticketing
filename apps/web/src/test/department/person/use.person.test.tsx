/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiClientError } from "@/lib/api";
import * as service from "@/features/department/person/person.service";
import { useStaffOptions } from "@/features/department/person/use.person";

vi.mock("@/features/department/person/person.service", () => ({ list: vi.fn() }));
afterEach(() => vi.resetAllMocks());

function setup() {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    return { wrapper };
}

describe("useStaffOptions", () => {
    it("returns the staff list loaded with the IT staff filter", async () => {
        const response = { items: [], total: 0, page: 1, take: 100 };
        vi.mocked(service.list).mockResolvedValueOnce(response as never);
        const { wrapper } = setup();
        const { result } = renderHook(() => useStaffOptions(), { wrapper });

        await waitFor(() => expect(result.current.data).toBe(response));
        expect(service.list).toHaveBeenCalledExactlyOnceWith({ it_staff: true, take: 100 });
    });

    it("stays idle while inactive", () => {
        const { wrapper } = setup();
        const { result } = renderHook(() => useStaffOptions(false), { wrapper });

        expect(result.current.fetchStatus).toBe("idle");
        expect(service.list).not.toHaveBeenCalled();
    });

    it.each([403, 422])("exposes the %s error", async (status) => {
        const error = new ApiClientError(status, "Failed");
        vi.mocked(service.list).mockRejectedValueOnce(error);
        const { wrapper } = setup();
        const { result } = renderHook(() => useStaffOptions(), { wrapper });

        await waitFor(() => expect(result.current.error).toBe(error));
        expect(result.current.data).toBeUndefined();
    });
});
