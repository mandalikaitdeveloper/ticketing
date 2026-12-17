import { beforeEach, describe, expect, test, vi, type Mock } from "vitest";
vi.mock("@/lib/api", () => ({ apiFetch: vi.fn() }));
import { apiFetch } from "@/lib/api";
import * as service from "@/features/it-calendar/it-calendar.service";

const apiFetchMock = apiFetch as Mock<typeof apiFetch>;
beforeEach(() => apiFetchMock.mockReset());

describe("it-calendar.service", () => {
    test("entries reads GET /it-calendar/entries with the window and the filters", async () => {
        apiFetchMock.mockResolvedValue({ entries: [], holidays: [] });
        await service.entries({ from: "2026-12-28", to: "2027-01-31", label: "scheduled", mine: true });
        expect(apiFetchMock).toHaveBeenCalledWith("/it-calendar/entries", {
            searchParams: { from: "2026-12-28", to: "2027-01-31", label: "scheduled", mine: true },
        });
    });

    test("itStaff reads GET /it-calendar/it-staff", async () => {
        apiFetchMock.mockResolvedValue({ items: [] });
        await service.itStaff();
        expect(apiFetchMock).toHaveBeenCalledWith("/it-calendar/it-staff");
    });
});
