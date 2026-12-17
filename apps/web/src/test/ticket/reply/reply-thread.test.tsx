/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { TicketActionEnumDTO } from "@ticketing/shared/ticket/ticket.schema";
import type { ResponseTicketReplyDTO } from "@ticketing/shared/ticket/reply/reply.schema";
import { ReplyThread } from "@/features/ticket/reply/components/reply-thread";
import * as service from "@/features/ticket/reply/reply.service";
import { ApiClientError } from "@/lib/api";
import { createdAt, makeTicket } from "../ticket.fixture";

vi.mock("@/features/ticket/reply/reply.service", () => ({ list: vi.fn(), post: vi.fn() }));
afterEach(() => vi.resetAllMocks());

const reply: ResponseTicketReplyDTO = {
    id: "r1", sender: { name: "Rina" }, sender_role: "requester", kind: "reply", body: "Saya cek ulang.",
    created_at: createdAt, deleted_at: null, removable: false, attachments: [],
};

function setup(actions: TicketActionEnumDTO[]) {
    const onPageChange = vi.fn();
    const onRemove = vi.fn();
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<QueryClientProvider client={client}>
        <ReplyThread ticket={makeTicket({ version: 4, allowed_actions: actions })} page={1}
            onPageChange={onPageChange} onRemove={onRemove} />
    </QueryClientProvider>);
    return { onPageChange, onRemove };
}

describe("ticket reply thread", () => {
    it("keeps the thread readable when the server gives no write action", async () => {
        vi.mocked(service.list).mockResolvedValue({ items: [reply], total: 1, page: 1, take: 20, query: { page: 1, take: 20 } });
        setup([]);
        expect(await screen.findByText("Saya cek ulang.")).toBeTruthy();
        expect(screen.queryByRole("button", { name: "Balas" })).toBeNull();
        expect(screen.queryByRole("button", { name: "Hapus Balasan" })).toBeNull();
    });

    // work AC38 (BR15), screen part only: the thread shows the sender name that the API gives. That the API gives the current name
    // after an ERP rename and a login is proven by `reply.read.service.test.ts` (AC38) and `ticket.read.service.test.ts` (department AC20).
    it("work AC38 (screen): shows the sender name of the API for an entry of IT Staff", async () => {
        const entry: ResponseTicketReplyDTO = { ...reply, id: "r2", sender: { name: "Rani P." }, sender_role: "it_staff", body: "Kami cek." };
        vi.mocked(service.list).mockResolvedValue({ items: [entry], total: 1, page: 1, take: 20, query: { page: 1, take: 20 } });
        setup([]);

        const name = await screen.findByText(/Rani P\./);

        expect(name.textContent).toContain("Staf IT");
        expect(screen.queryByText(/Rani Pratama/)).toBeNull();
    });

    // reply AC32 (BR17), screen part only: the screen shows the safe name of the API. That the API stores `../../etc/passwd.png` under a
    // random key and answers `passwd.png` is proven by `reply.post.service.test.ts` (AC32).
    it("reply AC32 (screen): shows the safe file name of the API and no path part", async () => {
        const file = { id: "f1", kind: "png" as const, original_name: "passwd.png", size_bytes: 2048, created_at: createdAt, deleted_at: null, removable: false };
        vi.mocked(service.list).mockResolvedValue({ items: [{ ...reply, attachments: [file] }], total: 1, page: 1, take: 20, query: { page: 1, take: 20 } });
        setup([]);

        expect(await screen.findByText("passwd.png")).toBeTruthy();
        expect(document.body.textContent).not.toContain("etc/passwd");
        expect(document.body.textContent).not.toContain("..");
    });

    // AC19, AB9: React escapes text. This guards against raw HTML rendering of a reply body.
    it("renders a reply body with markup as literal text", async () => {
        const body = "<script>alert(1)</script><img src=x onerror=alert(2)>";
        vi.mocked(service.list).mockResolvedValue({ items: [{ ...reply, body }], total: 1, page: 1, take: 20, query: { page: 1, take: 20 } });
        setup([]);
        expect(await screen.findByText(body)).toBeTruthy();
        expect(document.body.querySelector("script, img[src='x']")).toBeNull();
    });

    it("retains the draft and key on network failure, then clears the reply and opens the last page", async () => {
        const page = { page: 1, take: 20, query: { page: 1, take: 20 } };
        vi.mocked(service.list).mockResolvedValueOnce({ ...page, items: [reply], total: 20 })
            .mockResolvedValue({ ...page, items: [reply], total: 21 });
        vi.mocked(service.post).mockRejectedValueOnce(new TypeError("Network error"))
            .mockResolvedValueOnce({ ...reply, id: "sent", replayed: false });
        const { onPageChange } = setup(["reply"]);
        await screen.findByText("Saya cek ulang.");
        const input = screen.getByRole("textbox", { name: /Balasan/ });
        fireEvent.change(input, { target: { value: "  Sudah normal.  " } });
        fireEvent.click(screen.getByRole("button", { name: "Balas" }));
        await screen.findByText(/Unggahan terputus/);
        expect(input).toHaveProperty("value", "  Sudah normal.  ");
        fireEvent.click(screen.getByRole("button", { name: "Balas" }));
        await waitFor(() => expect(onPageChange).toHaveBeenCalledWith(2));
        expect(input).toHaveProperty("value", "");
        const posts = vi.mocked(service.post).mock.calls;
        expect(posts).toHaveLength(2);
        expect(posts[0]?.[1]).toMatchObject({ body: "Sudah normal.", version: 4 });
        expect(posts[1]).toEqual(posts[0]);
    });

    it("refetches a stale ticket while preserving the composed text", async () => {
        vi.mocked(service.list).mockResolvedValue({ items: [reply], total: 1, page: 1, take: 20, query: { page: 1, take: 20 } });
        vi.mocked(service.post).mockRejectedValueOnce(new ApiClientError(409, "Stale", { code: "STALE_VERSION" }));
        setup(["reply"]);
        const input = screen.getByRole("textbox", { name: /Balasan/ });
        fireEvent.change(input, { target: { value: "Belum normal." } });
        fireEvent.click(screen.getByRole("button", { name: "Balas" }));
        await waitFor(() => expect(service.list).toHaveBeenCalledTimes(2));
        expect(input).toHaveProperty("value", "Belum normal.");
    });
});
