/** @vitest-environment jsdom */
import { beforeEach, describe, expect, test, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Provider, createStore } from "jotai";
import type { ResponseIntegrationClientDTO } from "@ticketing/shared/integration/client/client.schema";
import { ApiClientError } from "@/lib/api";

const updateMock = vi.fn();
vi.mock("@/features/integration-client/integration-client.service", () => ({
    list: vi.fn(), detail: vi.fn(), create: vi.fn(), suspend: vi.fn(), activate: vi.fn(), createKey: vi.fn(), revokeKey: vi.fn(),
    update: (...args: unknown[]) => updateMock(...args),
}));

// jsdom tidak punya ResizeObserver (dipakai primitif dialog) dan scrollIntoView (dipakai cmdk).
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
Element.prototype.scrollIntoView ??= () => {};

import { IntegrationClientFormDialog } from "@/features/integration-client/components/integration-client-form-dialog";

const baseClient: ResponseIntegrationClientDTO = {
    code: "pos", name: "POS", domain: null, description: null, scopes: [], status: "ACTIVE",
    active_key_count: 1, last_used_at: null, created_by: "a@test.local", updated_by: null,
    created_at: new Date("2026-10-15T00:00:00Z"), updated_at: new Date("2026-10-15T00:00:00Z"), api_keys: [],
};
function renderDialog(client: ResponseIntegrationClientDTO) {
    return render(<Provider store={createStore()}><QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <IntegrationClientFormDialog client={client} open onOpenChange={() => {}} />
    </QueryClientProvider></Provider>);
}

beforeEach(() => { updateMock.mockReset(); });

describe("IntegrationClientFormDialog (review M8)", () => {
    test("a background refetch of the client does not overwrite what the admin is typing", () => {
        const qc = new QueryClient();
        const tree = (client: ResponseIntegrationClientDTO) => (
            <Provider store={createStore()}><QueryClientProvider client={qc}>
                <IntegrationClientFormDialog client={client} open onOpenChange={() => {}} />
            </QueryClientProvider></Provider>
        );
        const { rerender } = render(tree(baseClient));
        const name = () => document.querySelector<HTMLInputElement>("input[name=name]")!;
        expect(name().value).toBe("POS");
        fireEvent.change(name(), { target: { value: "POS yang sedang diketik" } });
        // refetch: referensi objek baru, last_used_at berubah (POS aktif memanggil API tiap menit)
        rerender(tree({ ...baseClient, last_used_at: new Date("2026-10-15T01:00:00Z"), scopes: [...baseClient.scopes] }));
        expect(name().value).toBe("POS yang sedang diketik");
    });

    test("shows no scope check box and no outlet picker: the scope registry is empty", () => {
        renderDialog(baseClient);

        expect(screen.queryAllByRole("checkbox")).toHaveLength(0);
        expect(screen.queryByText("Scope")).toBeNull();
    });

    test("Simpan sends an empty scope list and no outlet codes", async () => {
        updateMock.mockResolvedValue(baseClient);
        renderDialog(baseClient);

        fireEvent.click(screen.getByRole("button", { name: "Simpan" }));

        await waitFor(() => expect(updateMock).toHaveBeenCalled());
        expect(updateMock.mock.calls[0]?.[1]).toEqual({ name: "POS", domain: null, description: null, scopes: [] });
    });

    test("a server error without details shows as a root message", async () => {
        updateMock.mockRejectedValue(new ApiClientError(409, "Konflik"));
        renderDialog(baseClient);

        fireEvent.click(screen.getByRole("button", { name: "Simpan" }));

        expect(await screen.findByRole("alert")).toBeTruthy();
    });
});
