import { beforeEach, describe, expect, test, vi, type Mock } from "vitest";
vi.mock("@/lib/api", () => ({ apiFetch: vi.fn() }));
import { apiFetch } from "@/lib/api";
import * as service from "@/features/holiday/holiday.service";

const apiFetchMock = apiFetch as Mock<typeof apiFetch>;
beforeEach(() => apiFetchMock.mockReset());

describe("holiday.service", () => {
    test("list sends the year when given and nothing when not", async () => {
        apiFetchMock.mockResolvedValue({});
        await service.list({ year: 2027 });
        expect(apiFetchMock).toHaveBeenLastCalledWith("/holidays", { searchParams: { year: 2027 } });
        await service.list();
        expect(apiFetchMock).toHaveBeenLastCalledWith("/holidays", { searchParams: {} });
    });

    test("create posts start_date, end_date, and name", async () => {
        apiFetchMock.mockResolvedValue({});
        await service.create({ start_date: "2026-12-24", end_date: "2026-12-26", name: "Natal" });
        expect(apiFetchMock).toHaveBeenCalledWith("/holidays", {
            method: "POST",
            json: { start_date: "2026-12-24", end_date: "2026-12-26", name: "Natal" },
        });
    });

    test("rename patches the date path with the name only", async () => {
        apiFetchMock.mockResolvedValue({});
        await service.rename("2026-12-25", { name: "Hari Raya Natal" });
        expect(apiFetchMock).toHaveBeenCalledWith("/holidays/2026-12-25", { method: "PATCH", json: { name: "Hari Raya Natal" } });
    });

    test("remove deletes the date path", async () => {
        apiFetchMock.mockResolvedValue({});
        await service.remove("2026-12-25");
        expect(apiFetchMock).toHaveBeenCalledWith("/holidays/2026-12-25", { method: "DELETE" });
    });
});
