/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Provider, createStore } from "jotai";
import { afterEach, expect, it, vi } from "vitest";
import { currentUserAtom } from "@/features/auth/auth.store";
import { TargetDefaultPage } from "@/features/ticket/target-default/components";
import * as service from "@/features/ticket/target-default/target-default.service";
import { PERMISSIONS } from "@/shared/permissions";
import { makeSession } from "@/test/auth/session.fixture";

vi.mock("@/features/ticket/target-default/target-default.service", () => ({ read: vi.fn(), save: vi.fn() }));
afterEach(() => vi.resetAllMocks());

it("resets unsaved edits and submits only valid replacement hours", async () => {
    const initial = { high_hours: 8, medium_hours: 24, low_hours: 48 };
    vi.mocked(service.read).mockResolvedValue(initial);
    vi.mocked(service.save).mockResolvedValue({ ...initial, high_hours: 12 });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const store = createStore();
    store.set(currentUserAtom, makeSession({ permissions: [PERMISSIONS.ticketing.targetDefaultManage] }));
    render(<Provider store={store}><QueryClientProvider client={client}><TargetDefaultPage /></QueryClientProvider></Provider>);

    const high = await screen.findByRole("spinbutton", { name: /Tinggi/ });
    const save = screen.getByRole("button", { name: "Simpan" });
    expect(high).toHaveProperty("value", "8");
    fireEvent.change(high, { target: { value: "721" } });
    fireEvent.click(save);
    expect(await screen.findByText(/maksimal 720 jam/)).toBeTruthy();
    expect(service.save).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Batal" }));
    expect(high).toHaveProperty("value", "8");
    fireEvent.change(high, { target: { value: "12" } });
    fireEvent.click(save);
    await waitFor(() => expect(service.save).toHaveBeenCalledExactlyOnceWith({ ...initial, high_hours: 12 }));
    await waitFor(() => expect(save).toHaveProperty("disabled", true));
});
