/** @vitest-environment jsdom */
import { describe, expect, test, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { Provider, createStore } from "jotai";
import type { ReactNode } from "react";
import type { ResponseIntegrationClientDTO } from "@ticketing/shared/integration/client/client.schema";
import { currentUserAtom } from "@/features/auth/auth.store";

const client: ResponseIntegrationClientDTO = {
    code: "pos_toko", name: "POS Toko", domain: null, description: null, scopes: [], status: "ACTIVE",
    active_key_count: 0, last_used_at: null, created_by: "a@test.local", updated_by: null,
    created_at: new Date("2026-10-15T00:00:00Z"), updated_at: new Date("2026-10-15T00:00:00Z"), api_keys: [],
};

// FQ03: a component test mocks the feature hook module, the boundary below the component.
const mutation = () => ({ mutate: vi.fn(), mutateAsync: vi.fn(), reset: vi.fn(), isPending: false, data: undefined });
vi.mock("@/features/integration-client/use.integration-client", () => ({
    useIntegrationClient: () => ({ client, isLoading: false, isError: false, error: null }),
    useActionIntegrationClient: () => ({ suspend: mutation(), activate: mutation(), createKey: mutation(), revokeKey: mutation() }),
    useFormIntegrationClient: () => ({ create: mutation(), update: mutation() }),
}));
vi.mock("@tanstack/react-router", async (importOriginal) => {
    const actual = await importOriginal<typeof import("@tanstack/react-router")>();
    return { ...actual, Link: ({ children }: { children: ReactNode }) => <span>{children}</span> };
});

import { makeSession } from "@/test/auth/session.fixture";
import { IntegrationClientDetail } from "@/features/integration-client/components/integration-client-detail";

describe("IntegrationClientDetail", () => {
    test("a read-only user sees the client and no edit button, and no stock outlet or SSO section", async () => {
        const store = createStore();
        store.set(currentUserAtom, makeSession({ permissions: ["ticketing:integration:read"] }));
        render(<Provider store={store}><IntegrationClientDetail code="pos_toko" /></Provider>);

        expect(await screen.findByText("POS Toko")).toBeTruthy();
        expect(screen.queryByRole("button", { name: /Ubah/ })).toBeNull();
        expect(screen.queryByText("Outlet stok")).toBeNull();
        expect(screen.queryByText("SSO")).toBeNull();
    });
});
