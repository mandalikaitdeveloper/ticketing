/**
 * The ticket detail with its "Papan" tab, for the UI tests. A test file that imports this mocks the ticket, reply, and board services.
 */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { Provider } from "jotai";
import { useState } from "react";
import { vi } from "vitest";
import type { ResponseTicketBoardDTO } from "@ticketing/shared/ticket/board/board.schema";
import type { ResponseTicketDTO } from "@ticketing/shared/ticket/ticket.schema";
import * as boards from "@/features/ticket/board/board.service";
import { TicketDetailPage } from "@/features/ticket/components/ticket-detail-page";
import * as replies from "@/features/ticket/reply/reply.service";
import * as tickets from "@/features/ticket/ticket.service";
import { PERMISSIONS } from "@/shared/permissions";
import { assignmentStore, makeTicket, stubFormObservers } from "@/test/ticket/ticket.fixture";
import { makeBoard } from "./board.fixture";

export const K = PERMISSIONS.ticketing;
export const STAFF: string[] = [K.ticketReadAssigned, K.ticketWork];
export const dimas = { id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd", name: "Dimas Staf IT" };
export const sari = { id: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee", name: "Sari Staf IT" };
export const activeTicket = (overrides: Partial<ResponseTicketDTO> = {}) =>
    makeTicket({ status: "in_progress", assignee: dimas, helpers: [sari], viewer_relation: "pic", allowed_actions: [], ...overrides });

export function prepareTicket() {
    stubFormObservers();
    vi.mocked(tickets.detail).mockResolvedValue(activeTicket());
    vi.mocked(tickets.changes).mockResolvedValue({ items: [], total: 0, page: 1, take: 20, query: { page: 1, take: 20 } });
    vi.mocked(replies.list).mockResolvedValue({ items: [], total: 0, page: 1, take: 20, query: { page: 1, take: 20 } });
}

export const newClient = () => new QueryClient({ defaultOptions: { queries: { retry: false } } });

function Detail({ initialTab }: { initialTab: string }) {
    const [tab, setTab] = useState(initialTab);
    return <TicketDetailPage number={1087} page={1} tab={tab} onTabChange={setTab} onHistoryPageChange={() => undefined} />;
}

export function setup({ permissions = STAFF, client = newClient(), tab = "papan" }: { permissions?: string[]; client?: QueryClient; tab?: string } = {}) {
    const store = assignmentStore(permissions);
    const { unmount } = render(<Provider store={store}><QueryClientProvider client={client}><Detail initialTab={tab} /></QueryClientProvider></Provider>);
    return { client, store, unmount };
}

/** The board answer of this visit, with the tab open. */
export async function open(answer: ResponseTicketBoardDTO = makeBoard(), options: Parameters<typeof setup>[0] = {}) {
    vi.mocked(boards.get).mockResolvedValue(answer);
    const result = setup(options);
    await screen.findByRole("tab", { name: "Papan" });
    return result;
}

export function deferred<T>() {
    let resolve: (value: T) => void = () => undefined;
    let reject: (error: unknown) => void = () => undefined;
    const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
    return { promise, resolve, reject };
}

export const pause = (ms = 0) => act(() => new Promise<void>((resolve) => setTimeout(resolve, ms)));
export const boardTab = () => screen.queryByRole("tab", { name: "Papan" });
// The page has other status regions; the drag library names its live region by id.
export const dragStatus = () => document.querySelector('[id^="DndLiveRegion"]')?.textContent ?? "";
export const column = (name: string) => within(screen.getByRole("region", { name }));
export const openMenu = async (name: string) => {
    fireEvent.keyDown(screen.getByRole("button", { name }), { key: "Enter" });
    return within(await screen.findByRole("menu"));
};
export const choose = async (menu: string, item: string) => fireEvent.click((await openMenu(menu)).getByRole("menuitem", { name: item }));
export const dialog = async (name: string | RegExp) => within(await screen.findByRole("dialog", { name }));
export const type = (scope: ReturnType<typeof within>, name: RegExp, value: string) =>
    fireEvent.change(scope.getByRole("textbox", { name }), { target: { value } });
