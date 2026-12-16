/** @vitest-environment jsdom */
import { afterEach, describe, expect, test, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { Provider, createStore } from "jotai";
import type { ReactNode } from "react";
import type { ResponseIntegrationClientDTO } from "@ticketing/shared/integration/client/client.schema";
import { currentUserAtom } from "@/features/auth/auth.store";
import { makeSession } from "@/test/auth/session.fixture";

const client: ResponseIntegrationClientDTO = {
    code: "pos_toko", name: "POS Toko", domain: null, description: null, scopes: [], status: "ACTIVE",
    active_key_count: 0, last_used_at: null, created_by: "a@test.local", updated_by: null,
    created_at: new Date("2026-10-15T00:00:00Z"), updated_at: new Date("2026-10-15T00:00:00Z"), api_keys: [],
};

// FQ03: a page test mocks the feature hook module, the boundary below the component.
const mocks = vi.hoisted(() => ({
    useIntegrationClients: vi.fn(),
}));
const mutation = () => ({ mutate: vi.fn(), mutateAsync: vi.fn(), reset: vi.fn(), isPending: false, data: undefined });
vi.mock("@/features/integration-client/use.integration-client", () => ({
    useIntegrationClientTableState: () => ({
        queryParams: { page: 1, take: 25 },
        search: "",
        setSearch: vi.fn(),
        setPage: vi.fn(),
        setPageSize: vi.fn(),
    }),
    useIntegrationClients: mocks.useIntegrationClients,
    useFormIntegrationClient: () => ({ create: mutation(), update: mutation() }),
}));
vi.mock("@tanstack/react-router", async (importOriginal) => {
    const actual = await importOriginal<typeof import("@tanstack/react-router")>();
    return { ...actual, Link: ({ children }: { children: ReactNode }) => <span>{children}</span> };
});

import { IntegrationClientList } from "@/features/integration-client/components";

function renderPage(permissions: string[]) {
    const store = createStore();
    store.set(currentUserAtom, makeSession({ permissions }));
    return render(<Provider store={store}><IntegrationClientList /></Provider>);
}

afterEach(() => {
    vi.clearAllMocks();
});

describe("IntegrationClientList", () => {
    test("a reader sees the title, the search field, and the client rows, and no create action", async () => {
        mocks.useIntegrationClients.mockReturnValue({ clients: { items: [client], total: 1 }, isLoading: false, isFetching: false, isError: false });

        renderPage(["ticketing:integration:read"]);

        expect(screen.getByRole("heading", { level: 1, name: "Integrasi API" })).toBeTruthy();
        expect(screen.getByRole("textbox", { name: "Cari client integrasi" })).toBeTruthy();
        expect(await screen.findByText("POS Toko")).toBeTruthy();
        expect(screen.queryByRole("button", { name: /Tambah Client/ })).toBeNull();
    });

    test("a session with the manage key sees the create action", () => {
        mocks.useIntegrationClients.mockReturnValue({ clients: { items: [client], total: 1 }, isLoading: false, isFetching: false, isError: false });

        renderPage(["ticketing:integration:read", "ticketing:integration:manage"]);

        expect(screen.getByRole("button", { name: /Tambah Client/ })).toBeTruthy();
    });

    test("while the list loads, the page shows the skeleton instead of the table", () => {
        mocks.useIntegrationClients.mockReturnValue({ clients: { items: [client], total: 1 }, isLoading: true, isFetching: true, isError: false });

        renderPage(["ticketing:integration:read"]);

        expect(screen.getByRole("heading", { level: 1, name: "Integrasi API" })).toBeTruthy();
        expect(screen.queryByText("POS Toko")).toBeNull();
    });
});
