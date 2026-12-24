/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { Provider, createStore } from "jotai";
import { afterEach, describe, expect, it, vi } from "vitest";
import { currentUserAtom } from "@/features/auth/auth.store";
import { PERMISSIONS } from "@/shared/permissions";
import { stubTableContainerWidth } from "@/test/components/table/table-container.fixture";
import { makeSession } from "@/test/auth/session.fixture";
import type { ReactNode } from "react";
import type { QueryTicketDTO } from "@ticketing/shared/ticket/ticket.schema";
import { TicketList } from "@/features/ticket/components";
import * as service from "@/features/ticket/ticket.service";
import { ApiClientError } from "@/lib/api";
import { makeTicket } from "./ticket.fixture";

const router = vi.hoisted(() => ({ search: vi.fn(), navigate: vi.fn() }));
vi.mock("@tanstack/react-router", async (importOriginal) => ({
    ...await importOriginal<typeof import("@tanstack/react-router")>(),
    Link: ({ to, children }: { to: string; children: ReactNode }) => <a href={to}>{children}</a>,
    useSearch: router.search,
    useNavigate: () => router.navigate,
}));
vi.mock("@/features/ticket/ticket.service", () => ({ list: vi.fn() }));
afterEach(() => { vi.resetAllMocks(); vi.unstubAllGlobals(); });

function setup(query: QueryTicketDTO, permissions: string[] = []) {
    router.search.mockReturnValue(query);
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const store = createStore();
    store.set(currentUserAtom, makeSession({ permissions }));
    render(<Provider store={store}><QueryClientProvider client={client}><TicketList /></QueryClientProvider></Provider>);
}

const defaults = { page: 1, take: 20 };

// rbac ui.md → Buttons that gate by a key: Buat Tiket needs ticket:create.
describe("Buat Tiket gate", () => {
    it.each([
        [[PERMISSIONS.ticketing.ticketReadOwn, PERMISSIONS.ticketing.ticketCreate], true],
        [[PERMISSIONS.ticketing.ticketReadOwn], false],
    ])("with keys %j the header and the empty state show Buat Tiket: %s", async (permissions, shown) => {
        vi.mocked(service.list).mockResolvedValueOnce({ ...defaults, total: 0, query: defaults, items: [] });
        setup(defaults, permissions);
        const empty = (await screen.findByText("Belum ada tiket")).parentElement as HTMLElement;
        const header = screen.getByRole("heading", { name: "Tiket Saya" }).closest("header") as HTMLElement;
        expect(within(header).queryAllByRole("link", { name: "Buat Tiket" })).toHaveLength(shown ? 1 : 0);
        expect(within(empty).queryAllByRole("link", { name: "Buat Tiket" })).toHaveLength(shown ? 1 : 0);
    });
});

describe("Tiket Saya list", () => {
    it("shows the number, status, fallback priority, and Jakarta update time", async () => {
        vi.mocked(service.list).mockResolvedValueOnce({ ...defaults, total: 1, query: defaults, items: [makeTicket()] });
        setup(defaults);
        expect(await screen.findAllByText("TKT-1087")).not.toHaveLength(0);
        expect(screen.getAllByText("Baru")).not.toHaveLength(0);
        expect(screen.getByText(/Belum ditetapkan/, { selector: "dd" })).toBeTruthy();
        expect(screen.getByText("–")).toBeTruthy();
        expect(screen.getByText(/10[.:]00/, { selector: "dd" })).toBeTruthy();
    });

    it.each([[undefined, "Belum ada tiket"], ["tidak cocok", "Tiket tidak ditemukan"]])(
        "says why the list is empty for search=%s", async (search, message) => {
            const query = { ...defaults, search };
            vi.mocked(service.list).mockResolvedValueOnce({ ...defaults, total: 0, query, items: [] });
            setup(query);
            expect(await screen.findByText(message)).toBeTruthy();
            if (search) {
                fireEvent.click(screen.getByRole("button", { name: "Atur Ulang" }));
                expect(router.navigate.mock.lastCall?.[0].search(query)).toMatchObject({ search: undefined, page: 1 });
            }
        },
    );

    // AC19, AB9: React escapes text. This guards against raw HTML rendering of a title.
    it("renders a title with markup as literal text", async () => {
        const title = "<script>alert(1)</script><img src=x onerror=alert(2)>";
        vi.mocked(service.list).mockResolvedValueOnce({ ...defaults, total: 1, query: defaults, items: [makeTicket({ title })] });
        setup(defaults);
        expect(await screen.findAllByText(title)).not.toHaveLength(0);
        expect(document.body.querySelector("script, img[src='x']")).toBeNull();
    });

    it("retries a load error with the current filters", async () => {
        const query = { ...defaults, status: "new" } as const;
        vi.mocked(service.list).mockRejectedValueOnce(new ApiClientError(500, "Debug information"))
            .mockResolvedValueOnce({ ...defaults, total: 0, query, items: [] });
        setup(query);
        await screen.findByText("Tiket tidak dapat dimuat");
        fireEvent.click(screen.getByRole("button", { name: "Coba Lagi" }));
        await screen.findByText("Tiket tidak ditemukan");
        expect(vi.mocked(service.list).mock.calls).toEqual([[query], [query]]);
    });
});


describe("Tiket Saya responsive columns", () => {
    async function renderAtWidth(width: number) {
        stubTableContainerWidth(width);
        const ticket = makeTicket({ target_at: new Date("2027-01-11T11:00:00Z"), target_mark: "overdue" });
        vi.mocked(service.list).mockResolvedValueOnce({ ...defaults, total: 1, query: defaults, items: [ticket] });
        setup(defaults);
        await screen.findAllByText("VPN gudang");
        return screen.getByRole("table");
    }

    it("moves Jenis, Prioritas, and Diperbarui into the pop-in line", async () => {
        const table = await renderAtWidth(700);
        expect([...table.querySelectorAll("thead th")].map((cell) => cell.textContent)).toEqual(["Tiket", "Status", "Target"]);
        expect([...table.querySelectorAll("dl dt")].map((label) => label.textContent)).toEqual(["Jenis", "Prioritas", "Diperbarui"]);
        expect(table.querySelector("dl > div:nth-child(2) dd")?.textContent).toContain("Belum ditetapkan");
        expect(table.querySelector("dl > div:last-child dd.tabular-nums")).toBeTruthy();
    });

    it("aligns Target and Diperbarui to the right with tabular figures in full mode", async () => {
        const table = await renderAtWidth(1200);
        for (const id of ["target", "updated"]) {
            expect(table.querySelector(`th[data-column-id="${id}"] .justify-end`)).toBeTruthy();
            expect(table.querySelector(`td[data-column-id="${id}"].text-right.tabular-nums`)).toBeTruthy();
        }
        expect(table.querySelector('td[data-column-id="target"] .flex.justify-end')).toBeTruthy();
    });
});
