import { beforeEach, describe, expect, test, vi, type Mock } from "vitest";
vi.mock("@/lib/api", () => ({ apiFetch: vi.fn() }));
import { apiFetch } from "@/lib/api";
import * as service from "@/features/category/category.service";

const apiFetchMock = apiFetch as Mock<typeof apiFetch>;
const ID = "3f0c1c5e-7b0e-4b6e-9a53-1d2f6c1d9a10";
beforeEach(() => apiFetchMock.mockReset());

describe("category.service", () => {
    test("list reads /categories with no query", async () => {
        apiFetchMock.mockResolvedValue({});
        await service.list();
        expect(apiFetchMock).toHaveBeenCalledWith("/categories");
    });

    test("create posts name and sort_order", async () => {
        apiFetchMock.mockResolvedValue({});
        await service.create({ name: "Jaringan", sort_order: 3 });
        expect(apiFetchMock).toHaveBeenCalledWith("/categories", { method: "POST", json: { name: "Jaringan", sort_order: 3 } });
    });

    test("update patches the id path with the changed fields", async () => {
        apiFetchMock.mockResolvedValue({});
        await service.update(ID, { name: "Jaringan 2" });
        expect(apiFetchMock).toHaveBeenCalledWith(`/categories/${ID}`, { method: "PATCH", json: { name: "Jaringan 2" } });
    });

    test("deactivate and activate post to their action paths with no body", async () => {
        apiFetchMock.mockResolvedValue({});
        await service.deactivate(ID);
        expect(apiFetchMock).toHaveBeenLastCalledWith(`/categories/${ID}/deactivate`, { method: "POST" });
        await service.activate(ID);
        expect(apiFetchMock).toHaveBeenLastCalledWith(`/categories/${ID}/activate`, { method: "POST" });
    });
});
