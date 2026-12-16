import { afterEach, expect, it, vi } from "vitest";
import { apiFetch } from "@/lib/api";
import { read, save } from "@/features/ticket/target-default/target-default.service";

vi.mock("@/lib/api", () => ({ apiFetch: vi.fn() }));
afterEach(() => vi.resetAllMocks());

it("reads the defaults and replaces only the three hours", async () => {
    const hours = { high_hours: 8, medium_hours: 24, low_hours: 48 };
    await read();
    await save(hours);
    expect(vi.mocked(apiFetch).mock.calls).toEqual([
        ["/target-defaults"],
        ["/target-defaults", { method: "PUT", json: hours }],
    ]);
});
