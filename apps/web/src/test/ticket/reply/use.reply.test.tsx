/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { Provider, createStore } from "jotai";
import { Component, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiClientError } from "@/lib/api";
import { errorAtom, notificationAtom } from "@/shared/store";
import { SUMMARY_KEY } from "@/features/ticket/summary/summary.queries";
import { TICKET_KEY } from "@/features/ticket/ticket.queries";
import { replyQueries } from "@/features/ticket/reply/reply.queries";
import * as service from "@/features/ticket/reply/reply.service";
import {
    isReplyKeyConflict, useActionDeleteAttachment, useActionDeleteReply, useAttachmentLink, useFormTicketReply,
    useReplies,
} from "@/features/ticket/reply/use.reply";

vi.mock("@/features/ticket/reply/reply.service", () => ({
    list: vi.fn(), post: vi.fn(), remove: vi.fn(), removeAttachment: vi.fn(), issueLink: vi.fn(),
}));
beforeEach(() => vi.spyOn(console, "error").mockImplementation(() => undefined));
afterEach(() => { vi.restoreAllMocks(); vi.resetAllMocks(); });

const key = "7fe500f9-e9fa-4e1a-8fa7-985bb6428df1";
const invalidation = { queryKey: [TICKET_KEY], type: "all" };
// A reply can change the status of the ticket, so the sidebar badges refresh with the ticket views (F5b).
const counters = { queryKey: [SUMMARY_KEY, "counters"] };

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

const conflict = (code?: string) => new ApiClientError(409, "Conflict", code ? { code } : undefined);

describe("reply list hook", () => {
    it("loads the list through the service with the exact arguments", async () => {
        const query = { page: 1, take: 20 };
        const response = { items: [], total: 0, page: 1, take: 20, query };
        vi.mocked(service.list).mockResolvedValueOnce(response as never);
        const { wrapper, client } = setup();
        const { result } = renderHook(() => useReplies(12, query), { wrapper });

        await waitFor(() => expect(result.current.data).toBe(response));
        expect(service.list).toHaveBeenCalledExactlyOnceWith(12, query);
        expect(client.getQueryData(replyQueries.list(12, query).queryKey)).toBe(response);
    });
});

describe("reply mutations", () => {
    it("invalidates every ticket view after post, delete reply, and delete attachment", async () => {
        const { wrapper, invalidate, store } = setup();
        vi.mocked(service.post).mockResolvedValueOnce({ replayed: false } as never);
        vi.mocked(service.remove).mockResolvedValueOnce({} as never);
        vi.mocked(service.removeAttachment).mockResolvedValueOnce({} as never);
        const { result } = renderHook(() => ({
            post: useFormTicketReply(12), remove: useActionDeleteReply(12, "r/1"), file: useActionDeleteAttachment(12, "f/1"),
        }), { wrapper });
        const file = new File(["x"], "log.txt");
        const body = { body: "Siap", version: 3, idempotency_key: key };

        await act(() => result.current.post.mutateAsync({ body, files: [file] }));
        expect(store.get(notificationAtom)).toEqual({ title: "Tiket Saya", message: "Balasan dikirim" });
        await act(() => result.current.remove.mutateAsync({ version: 4 }));
        expect(store.get(notificationAtom)).toMatchObject({ message: "Balasan dihapus" });
        await act(() => result.current.file.mutateAsync({ version: 5 }));
        expect(store.get(notificationAtom)).toMatchObject({ message: "Lampiran dihapus" });

        expect(service.post).toHaveBeenCalledExactlyOnceWith(12, body, [file]);
        expect(service.remove).toHaveBeenCalledExactlyOnceWith(12, "r/1", { version: 4 });
        expect(service.removeAttachment).toHaveBeenCalledExactlyOnceWith(12, "f/1", { version: 5 });
        expect(invalidate.mock.calls).toEqual(Array.from({ length: 3 }, () => [[invalidation], [counters]]).flat());
    });

    it("refetches an active reply list after a post", async () => {
        const query = { page: 1, take: 20 };
        vi.mocked(service.list).mockResolvedValue({ items: [], total: 0, page: 1, take: 20, query } as never);
        vi.mocked(service.post).mockResolvedValueOnce({ replayed: false } as never);
        const { wrapper } = setup();
        const { result } = renderHook(() => ({ list: useReplies(12, query), post: useFormTicketReply(12) }), { wrapper });
        await waitFor(() => expect(result.current.list.isSuccess).toBe(true));

        await act(() => result.current.post.mutateAsync({ body: { body: "Siap", version: 1, idempotency_key: key }, files: [] }));

        await waitFor(() => expect(service.list).toHaveBeenCalledTimes(2));
    });

    it.each([
        ["post", () => useFormTicketReply(12), service.post, (m: { mutateAsync: (v: never) => Promise<unknown> }) =>
            m.mutateAsync({ body: { body: "x", version: 1, idempotency_key: key }, files: [] } as never),
            "Tiket tidak ditemukan. Data dimuat ulang."],
        ["delete reply", () => useActionDeleteReply(12, "r1"), service.remove, (m: { mutateAsync: (v: never) => Promise<unknown> }) =>
            m.mutateAsync({ version: 1 } as never), "Balasan tidak ditemukan. Data dimuat ulang."],
        ["delete attachment", () => useActionDeleteAttachment(12, "f1"), service.removeAttachment, (m: { mutateAsync: (v: never) => Promise<unknown> }) =>
            m.mutateAsync({ version: 1 } as never), "Lampiran tidak ditemukan. Data dimuat ulang."],
    ])("on %s, shows a toast and refreshes for 404 and for 409", async (_name, hook, fn, run, missing) => {
        for (const [error, message] of [
            [new ApiClientError(404, "Not found"), missing],
            [conflict("VERSION_CONFLICT"), "Tiket sudah berubah. Data dimuat ulang."],
        ] as const) {
            const { wrapper, invalidate, store } = setup();
            vi.mocked(fn as typeof service.remove).mockRejectedValueOnce(error);
            const { result } = renderHook(() => (hook as () => unknown)(), { wrapper });

            await act(async () => { await expect(run(result.current as never)).rejects.toBe(error); });

            expect(store.get(errorAtom)).toMatchObject({ message });
            expect(invalidate.mock.calls).toEqual([[invalidation], [counters]]);
            expect(store.get(notificationAtom).message).toBe("");
        }
    });

    it("keeps an idempotency conflict for the form without a toast or refresh", async () => {
        const { wrapper, invalidate, store } = setup();
        const error = conflict("IDEMPOTENCY_CONFLICT");
        vi.mocked(service.post).mockRejectedValueOnce(error);
        const { result } = renderHook(() => useFormTicketReply(12), { wrapper });

        await act(async () => {
            await expect(result.current.mutateAsync({ body: { body: "x", version: 1, idempotency_key: key }, files: [] }))
                .rejects.toBe(error);
        });

        expect(isReplyKeyConflict(error)).toBe(true);
        expect(isReplyKeyConflict(conflict("VERSION_CONFLICT"))).toBe(false);
        expect(isReplyKeyConflict(conflict())).toBe(false);
        expect(isReplyKeyConflict(new ApiClientError(404, "x", { code: "IDEMPOTENCY_CONFLICT" }))).toBe(false);
        expect(store.get(errorAtom).message).toBe("");
        expect(invalidate).not.toHaveBeenCalled();
    });

    it.each([413, 422, 502])("leaves the %s error to the form without a toast or refresh", async (status) => {
        const { wrapper, invalidate, store } = setup();
        const error = new ApiClientError(status, "Failed");
        vi.mocked(service.post).mockRejectedValueOnce(error);
        const { result } = renderHook(() => useFormTicketReply(12), { wrapper });

        await act(async () => {
            await expect(result.current.mutateAsync({ body: { body: "x", version: 1, idempotency_key: key }, files: [] }))
                .rejects.toBe(error);
        });

        await waitFor(() => expect(result.current.error).toBe(error));
        expect(store.get(errorAtom).message).toBe("");
        expect(invalidate).not.toHaveBeenCalled();
    });

    it.each([
        ["post", () => useFormTicketReply(12), service.post, (m: { mutate: (v: never) => void }) =>
            m.mutate({ body: { body: "x", version: 1, idempotency_key: key }, files: [] } as never)],
        ["delete reply", () => useActionDeleteReply(12, "r1"), service.remove, (m: { mutate: (v: never) => void }) =>
            m.mutate({ version: 1 } as never)],
        ["delete attachment", () => useActionDeleteAttachment(12, "f1"), service.removeAttachment, (m: { mutate: (v: never) => void }) =>
            m.mutate({ version: 1 } as never)],
    ])("throws a 403 on %s to the error boundary without a toast or refresh", async (_name, hook, fn, run) => {
        const caught: unknown[] = [];
        const { wrapper, invalidate, store } = setup((error) => caught.push(error));
        const error = new ApiClientError(403, "Forbidden");
        vi.mocked(fn as typeof service.remove).mockRejectedValueOnce(error);
        const { result } = renderHook(() => (hook as () => unknown)(), { wrapper });

        act(() => run(result.current as never));

        await waitFor(() => expect(caught).toEqual([error]));
        expect(store.get(errorAtom).message).toBe("");
        expect(invalidate).not.toHaveBeenCalled();
    });
});

describe("attachment link hook", () => {
    it("returns the safe URL for the issued link", async () => {
        vi.mocked(service.issueLink).mockResolvedValueOnce({ url: "https://files.example.test/log.txt" } as never);
        const { wrapper, invalidate } = setup();
        const { result } = renderHook(() => useAttachmentLink(12), { wrapper });

        await expect(result.current("f1")).resolves.toBe("https://files.example.test/log.txt");
        expect(service.issueLink).toHaveBeenCalledExactlyOnceWith(12, "f1");
        expect(invalidate).not.toHaveBeenCalled();
    });

    it("shows a toast, refreshes, and rethrows on 404", async () => {
        const error = new ApiClientError(404, "Not found");
        vi.mocked(service.issueLink).mockRejectedValueOnce(error);
        const { wrapper, invalidate, store } = setup();
        const { result } = renderHook(() => useAttachmentLink(12), { wrapper });

        await expect(result.current("f1")).rejects.toBe(error);

        expect(store.get(errorAtom)).toMatchObject({ message: "File tidak ditemukan. Data dimuat ulang." });
        expect(invalidate).toHaveBeenCalledExactlyOnceWith(invalidation);
    });

    it("rethrows an unsafe link as a 502 without a toast or refresh", async () => {
        vi.mocked(service.issueLink).mockResolvedValueOnce({ url: "javascript:alert(1)" } as never);
        const { wrapper, invalidate, store } = setup();
        const { result } = renderHook(() => useAttachmentLink(12), { wrapper });

        await expect(result.current("f1")).rejects.toMatchObject({ status: 502 });

        expect(store.get(errorAtom).message).toBe("");
        expect(invalidate).not.toHaveBeenCalled();
    });
});
