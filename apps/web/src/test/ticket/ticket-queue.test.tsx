/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { Provider, createStore } from "jotai";
import { expect, it, vi } from "vitest";
import type { QueryTicketAssignmentDTO } from "@ticketing/shared/ticket/ticket.schema";
import { TicketAssignmentPage } from "@/features/ticket/components/queue";
import * as service from "@/features/ticket/ticket.service";
import * as directory from "@/features/department/person/person.service";

const router = vi.hoisted(() => ({ search: vi.fn(), navigate: vi.fn() }));
vi.mock("@tanstack/react-router", async (importOriginal) => ({
    ...await importOriginal<typeof import("@tanstack/react-router")>(),
    useSearch: router.search,
    useNavigate: () => router.navigate,
}));
vi.mock("@/features/ticket/ticket.service", () => ({ assignments: vi.fn() }));
vi.mock("@/features/department/person/person.service", () => ({ list: vi.fn() }));

it("keeps common filters and drops assigned-only filters and page when switching tabs", async () => {
    const query = {
        view: "assigned", status: "in_progress", type: "incident", priority: "high", search: "VPN",
        assignee_id: "7fe500f9-e9fa-4e1a-8fa7-985bb6428df1", page: 2, take: 20,
    } as const;
    router.search.mockReturnValue(query);
    vi.mocked(service.assignments).mockResolvedValue({ items: [], total: 5, page: 2, take: 20, query });
    vi.mocked(directory.list).mockResolvedValue({
        items: [], total: 0, page: 1, take: 100, query: { it_staff: true, page: 1, take: 100 },
    });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<Provider store={createStore()}><QueryClientProvider client={client}><TicketAssignmentPage /></QueryClientProvider></Provider>);

    expect(await screen.findByText("Halaman ini tidak berisi tiket")).toBeTruthy();
    expect(screen.getByRole("textbox", { name: "Cari tiket" })).toHaveProperty("value", "VPN");
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Belum Ditugaskan" }), { button: 0 });
    const options = router.navigate.mock.calls[0]?.[0] as { search: (previous: QueryTicketAssignmentDTO) => QueryTicketAssignmentDTO };
    expect(options.search(query)).toMatchObject({
        view: "unassigned", search: "VPN", type: "incident", page: 1, take: 20,
        status: undefined, priority: undefined, assignee_id: undefined,
    });
});
