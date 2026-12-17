/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Provider, createStore } from "jotai";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ReplyComposer } from "@/features/ticket/reply/components/reply-composer";
import * as service from "@/features/ticket/reply/reply.service";
import { ApiClientError } from "@/lib/api";
import { stubFormObservers } from "../ticket.fixture";

vi.mock("@/features/ticket/reply/reply.service", () => ({ post: vi.fn() }));

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const created = (replayed = false) => ({ replayed }) as never;

beforeEach(() => { stubFormObservers(); });
afterEach(() => { vi.resetAllMocks(); vi.unstubAllGlobals(); });

function setup() {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const onSent = vi.fn();
    render(<Provider store={createStore()}><QueryClientProvider client={client}>
        <ReplyComposer number={1087} version={6} onSent={onSent} />
    </QueryClientProvider></Provider>);
    return onSent;
}

const bodyBox = () => screen.getByRole("textbox", { name: /Balasan/ });
const type = (value: string) => fireEvent.change(bodyBox(), { target: { value } });
const send = () => fireEvent.click(screen.getByRole("button", { name: "Balas" }));
const bodyOf = (call: number) => vi.mocked(service.post).mock.calls[call]![1];

describe("reply composer", () => {
    it("sends the body with the current ticket version and an idempotency key", async () => {
        vi.mocked(service.post).mockResolvedValueOnce(created());
        const onSent = setup();
        type("Sudah dicek, mohon coba lagi.");
        send();
        await waitFor(() => expect(onSent).toHaveBeenCalledExactlyOnceWith(false));
        expect(service.post).toHaveBeenCalledOnce();
        expect(bodyOf(0)).toEqual({ body: "Sudah dicek, mohon coba lagi.", version: 6, idempotency_key: expect.stringMatching(uuid) });
        expect(vi.mocked(service.post).mock.calls[0]![0]).toBe(1087);
        expect(vi.mocked(service.post).mock.calls[0]![2]).toEqual([]);
    });

    it("reuses the key for the same payload after a failed try and rotates it after a success", async () => {
        vi.mocked(service.post)
            .mockRejectedValueOnce(new ApiClientError(500, "Boom"))
            .mockResolvedValueOnce(created(true))
            .mockResolvedValueOnce(created());
        const onSent = setup();
        type("Balasan satu");
        send();
        expect((await screen.findByRole("alert")).textContent).toBe("Balasan tidak dapat dikirim. Coba lagi.");
        send();
        await waitFor(() => expect(onSent).toHaveBeenCalledExactlyOnceWith(true));
        expect(bodyOf(1).idempotency_key).toBe(bodyOf(0).idempotency_key);
        await waitFor(() => expect(bodyBox()).toHaveProperty("value", ""));
        type("Balasan satu");
        send();
        await waitFor(() => expect(onSent).toHaveBeenCalledTimes(2));
        expect(bodyOf(2).idempotency_key).toMatch(uuid);
        expect(bodyOf(2).idempotency_key).not.toBe(bodyOf(0).idempotency_key);
    });

    it("uses a new key when the text changes after a failed try", async () => {
        vi.mocked(service.post)
            .mockRejectedValueOnce(new ApiClientError(500, "Boom"))
            .mockResolvedValueOnce(created());
        const onSent = setup();
        type("Teks pertama");
        send();
        await screen.findByRole("alert");
        type("Teks kedua");
        send();
        await waitFor(() => expect(onSent).toHaveBeenCalledOnce());
        expect(bodyOf(1).idempotency_key).not.toBe(bodyOf(0).idempotency_key);
    });

    it("maps a 422 with field details to the body field", async () => {
        vi.mocked(service.post).mockRejectedValueOnce(new ApiClientError(422, "Invalid", {
            details: [{ path: ["body"], message: "Isi balasan ditolak server" }],
        }));
        const onSent = setup();
        type("Halo");
        send();
        expect(await screen.findByText("Isi balasan ditolak server")).toBeTruthy();
        expect(onSent).not.toHaveBeenCalled();
    });

    it("refuses an empty body and sends nothing", async () => {
        setup();
        type("   ");
        send();
        expect(await screen.findByText("Isi balasan wajib diisi")).toBeTruthy();
        expect(service.post).not.toHaveBeenCalled();
    });

    it("shows the conflict message on IDEMPOTENCY_CONFLICT and uses a new key for the next send", async () => {
        vi.mocked(service.post)
            .mockRejectedValueOnce(new ApiClientError(409, "Conflict", { code: "IDEMPOTENCY_CONFLICT" }))
            .mockResolvedValueOnce(created());
        const onSent = setup();
        type("Halo");
        send();
        expect((await screen.findByRole("alert")).textContent)
            .toBe("Balasan dari isian ini sudah dikirim dengan isi lain. Periksa daftar balasan sebelum mengirim lagi.");
        expect(onSent).not.toHaveBeenCalled();
        send();
        await waitFor(() => expect(onSent).toHaveBeenCalledOnce());
        expect(bodyOf(1).idempotency_key).not.toBe(bodyOf(0).idempotency_key);
    });

    it("shows the busy text and sends once for two clicks", async () => {
        let finish: (value: never) => void = () => {};
        vi.mocked(service.post).mockReturnValueOnce(new Promise((resolve) => { finish = resolve; }));
        const onSent = setup();
        type("Halo");
        const button = screen.getByRole("button", { name: "Balas" });
        fireEvent.click(button);
        fireEvent.click(button);
        const busy = await screen.findByRole("button", { name: "Mengirim..." });
        expect(busy).toHaveProperty("disabled", true);
        expect(bodyBox()).toHaveProperty("readOnly", true);
        finish(created());
        await waitFor(() => expect(onSent).toHaveBeenCalledOnce());
        expect(service.post).toHaveBeenCalledOnce();
    });
});
