/** @vitest-environment jsdom */
import { afterEach, describe, expect, test, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Provider, createStore } from "jotai";
import type { ReactNode } from "react";
import type { ResponseIntegrationClientDTO } from "@ticketing/shared/integration/client/client.schema";
import { currentUserAtom } from "@/features/auth/auth.store";

const base: ResponseIntegrationClientDTO = {
    code: "pos_toko", name: "POS Toko", domain: null, description: null, scopes: [], status: "ACTIVE",
    active_key_count: 0, last_used_at: null, created_by: "a@test.local", updated_by: null,
    created_at: new Date("2026-10-15T00:00:00Z"), updated_at: new Date("2026-10-15T00:00:00Z"), api_keys: [],
};

const withKey: ResponseIntegrationClientDTO = {
    ...base,
    active_key_count: 1,
    api_keys: [{
        key_prefix: "abcd1234", label: "prod", status: "ACTIVE", expires_at: null, revoked_at: null,
        revoked_by: null, last_used_at: null, last_used_ip: null, created_by: "a@test.local",
        created_at: new Date("2026-10-15T00:00:00Z"),
    }],
};

// FQ03: a component test mocks the feature hook module, the boundary below the component.
const mocks = vi.hoisted(() => ({
    client: null as unknown,
    activate: vi.fn(),
    suspendAsync: vi.fn(),
    revokeAsync: vi.fn(),
}));
const idle = { mutate: vi.fn(), mutateAsync: vi.fn(), reset: vi.fn(), isPending: false, data: undefined };
vi.mock("@/features/integration-client/use.integration-client", () => ({
    useIntegrationClient: () => ({ client: mocks.client, isLoading: false, isError: false, error: null }),
    useActionIntegrationClient: () => ({
        suspend: { ...idle, mutateAsync: mocks.suspendAsync },
        activate: { ...idle, mutate: mocks.activate },
        createKey: idle,
        revokeKey: { ...idle, mutateAsync: mocks.revokeAsync },
    }),
    useFormIntegrationClient: () => ({ create: idle, update: idle }),
}));
vi.mock("@tanstack/react-router", async (importOriginal) => {
    const actual = await importOriginal<typeof import("@tanstack/react-router")>();
    return { ...actual, Link: ({ children }: { children: ReactNode }) => <span>{children}</span> };
});

import { makeSession } from "@/test/auth/session.fixture";
import { IntegrationClientDetail } from "@/features/integration-client/components/integration-client-detail";

function renderDetail(client: ResponseIntegrationClientDTO, permissions: string[]) {
    mocks.client = client;
    const store = createStore();
    store.set(currentUserAtom, makeSession({ permissions }));
    render(<Provider store={store}><IntegrationClientDetail code={client.code} /></Provider>);
}

afterEach(() => {
    cleanup();
    vi.clearAllMocks();
});

describe("IntegrationClientDetail with the manage key", () => {
    test("an active client shows Ubah, Tangguhkan, and Buat API Key", () => {
        renderDetail(base, ["ticketing:integration:read", "ticketing:integration:manage"]);

        expect(screen.getByRole("button", { name: /Ubah/ })).toBeTruthy();
        expect(screen.getByRole("button", { name: /Tangguhkan/ })).toBeTruthy();
        expect(screen.queryByRole("button", { name: /Aktifkan/ })).toBeNull();
        expect((screen.getByRole("button", { name: /Buat API Key/ }) as HTMLButtonElement).disabled).toBe(false);
    });

    test("a suspended client shows Aktifkan, and Aktifkan calls the action with the code", () => {
        renderDetail({ ...base, status: "SUSPENDED" }, ["ticketing:integration:manage"]);

        expect(screen.queryByRole("button", { name: /Tangguhkan/ })).toBeNull();
        fireEvent.click(screen.getByRole("button", { name: /Aktifkan/ }));
        expect(mocks.activate).toHaveBeenCalledExactlyOnceWith("pos_toko");
    });

    test("Buat API Key is disabled when the client holds the maximum of active keys", () => {
        renderDetail({ ...base, active_key_count: 2 }, ["ticketing:integration:manage"]);

        expect((screen.getByRole("button", { name: /Buat API Key/ }) as HTMLButtonElement).disabled).toBe(true);
    });

    test("Revoke asks for confirmation, then calls the action with the code and the key prefix", async () => {
        renderDetail(withKey, ["ticketing:integration:manage"]);

        fireEvent.click(screen.getByRole("button", { name: /Revoke/ }));
        expect(mocks.revokeAsync).not.toHaveBeenCalled();
        const confirm = (await screen.findAllByRole("button", { name: "Revoke" })).at(-1) as HTMLElement;
        fireEvent.click(confirm);

        await waitFor(() => expect(mocks.revokeAsync).toHaveBeenCalledExactlyOnceWith({ code: "pos_toko", prefix: "abcd1234" }));
    });

    test("while the client is not loaded, the page shows a loading status and no action", () => {
        mocks.client = null;
        const store = createStore();
        store.set(currentUserAtom, makeSession({ permissions: ["ticketing:integration:manage"] }));
        render(<Provider store={store}><IntegrationClientDetail code="pos_toko" /></Provider>);

        expect(screen.getByRole("status").textContent).toContain("Memuat client");
        expect(screen.queryByRole("button", { name: /Tangguhkan/ })).toBeNull();
        expect(screen.queryByRole("button", { name: /Buat API Key/ })).toBeNull();
    });

    test("a read-only person sees no Ubah, Tangguhkan, Aktifkan, Buat API Key, or Revoke button", () => {
        renderDetail(withKey, ["ticketing:integration:read"]);

        expect(screen.queryByRole("button", { name: /Ubah/ })).toBeNull();
        expect(screen.queryByRole("button", { name: /Tangguhkan/ })).toBeNull();
        expect(screen.queryByRole("button", { name: /Aktifkan/ })).toBeNull();

        expect(screen.getByText("erp_abcd1234_…")).toBeTruthy();
        expect(screen.queryByRole("button", { name: /Buat API Key/ })).toBeNull();
        expect(screen.queryByRole("button", { name: /Revoke/ })).toBeNull();
    });
});
