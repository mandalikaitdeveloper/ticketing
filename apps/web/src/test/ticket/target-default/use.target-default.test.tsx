/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { Provider, createStore } from "jotai";
import { Component, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiClientError } from "@/lib/api";
import { notificationAtom } from "@/shared/store";
import { TARGET_SUGGESTION_KEY } from "@/features/ticket/ticket.queries";
import { targetDefaultQueries } from "@/features/ticket/target-default/target-default.queries";
import * as service from "@/features/ticket/target-default/target-default.service";
import { useFormTargetDefaults, useTargetDefaults } from "@/features/ticket/target-default/use.target-default";

vi.mock("@/features/ticket/target-default/target-default.service", () => ({ read: vi.fn(), save: vi.fn() }));
beforeEach(() => vi.spyOn(console, "error").mockImplementation(() => undefined));
afterEach(() => { vi.restoreAllMocks(); vi.resetAllMocks(); });

const stored = { high_hours: 4, medium_hours: 8, low_hours: 24 };
const body = { high_hours: 2, medium_hours: 6, low_hours: 48 };

class Boundary extends Component<{ children: ReactNode; onCatch: (error: unknown) => void }, { failed: boolean }> {
    state = { failed: false };
    static getDerivedStateFromError() { return { failed: true }; }
    componentDidCatch(error: unknown) { this.props.onCatch(error); }
    render() { return this.state.failed ? null : this.props.children; }
}

function setup(onCatch: (error: unknown) => void = () => undefined) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const store = createStore();
    const invalidate = vi.spyOn(client, "invalidateQueries");
    const wrapper = ({ children }: { children: ReactNode }) => (
        <Provider store={store}>
            <QueryClientProvider client={client}><Boundary onCatch={onCatch}>{children}</Boundary></QueryClientProvider>
        </Provider>
    );
    return { client, store, invalidate, wrapper };
}

describe("target default hooks", () => {
    it("reads the defaults", async () => {
        vi.mocked(service.read).mockResolvedValueOnce(stored);
        const { wrapper } = setup();
        const { result } = renderHook(useTargetDefaults, { wrapper });

        await waitFor(() => expect(result.current.data).toEqual(stored));
        expect(service.read).toHaveBeenCalledOnce();
    });

    it("saves the exact body, caches the response, invalidates the suggestions, and notifies", async () => {
        const saved = { ...body };
        vi.mocked(service.save).mockResolvedValueOnce(saved);
        const { wrapper, client, invalidate, store } = setup();
        client.setQueryData(targetDefaultQueries.detail().queryKey, stored);
        const { result } = renderHook(useFormTargetDefaults, { wrapper });

        await act(() => result.current.mutateAsync(body));

        expect(service.save).toHaveBeenCalledExactlyOnceWith(body);
        expect(client.getQueryData(targetDefaultQueries.detail().queryKey)).toEqual(saved);
        expect(invalidate).toHaveBeenCalledExactlyOnceWith({ queryKey: TARGET_SUGGESTION_KEY });
        expect(store.get(notificationAtom)).toEqual({ title: "Target Bawaan", message: "Target bawaan disimpan" });
    });

    it("marks the target suggestion cache stale", async () => {
        vi.mocked(service.save).mockResolvedValueOnce(body);
        const { wrapper, client } = setup();
        const suggestionKey = [...TARGET_SUGGESTION_KEY, 12, { priority: "high" }];
        client.setQueryData(suggestionKey, { hours: 4 });
        const { result } = renderHook(useFormTargetDefaults, { wrapper });

        await act(() => result.current.mutateAsync(body));

        expect(client.getQueryState(suggestionKey)?.isInvalidated).toBe(true);
    });

    it.each([422, 409])("passes the %s error to the form without cache change, refresh, or toast", async (status) => {
        const error = new ApiClientError(status, "Failed");
        vi.mocked(service.save).mockRejectedValueOnce(error);
        const { wrapper, client, invalidate, store } = setup();
        client.setQueryData(targetDefaultQueries.detail().queryKey, stored);
        const { result } = renderHook(useFormTargetDefaults, { wrapper });

        await act(async () => { await expect(result.current.mutateAsync(body)).rejects.toBe(error); });

        await waitFor(() => expect(result.current.error).toBe(error));
        expect(client.getQueryData(targetDefaultQueries.detail().queryKey)).toEqual(stored);
        expect(invalidate).not.toHaveBeenCalled();
        expect(store.get(notificationAtom).message).toBe("");
    });

    it("throws a 403 to the error boundary", async () => {
        const caught: unknown[] = [];
        const error = new ApiClientError(403, "Forbidden");
        vi.mocked(service.save).mockRejectedValueOnce(error);
        const { wrapper, invalidate } = setup((thrown) => caught.push(thrown));
        const { result } = renderHook(useFormTargetDefaults, { wrapper });

        act(() => result.current.mutate(body));

        await waitFor(() => expect(caught).toEqual([error]));
        expect(invalidate).not.toHaveBeenCalled();
    });
});
