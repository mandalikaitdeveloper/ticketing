import { useCallback, useRef, useState } from "react";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { RefreshCw } from "lucide-react";
import { QueryTicketAssignmentSchema, TICKET_QUEUE_VIEWS, type QueryTicketAssignmentDTO,
    type ResponseTicketAssignmentItemDTO } from "@ticketing/shared/ticket/ticket.schema";
import { usePageTitle } from "@/components/providers/page-title";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { TableSkeleton } from "@/components/ui/usage/table.skeleton";
import { isAuthError, normalizeSearchInput, outOfRangePage } from "@/lib/list-page";
import { searchOrDefaults } from "@/lib/route-input";
import { formatNumber } from "@/lib/utils";
import { useDebouncedUrlInput } from "@/shared/hooks";
import { useTicketAssignments } from "../../use.ticket";
import { WorkActionDialog } from "../../work/components/work-action-dialog";
import { AssignmentDialog } from "../assignment/assignment-dialog";
import { RejectDialog } from "../assignment/reject-dialog";
import { QueueFilters, queueHasFilters } from "./queue-filters";
import { QueueRows, type QueueAction } from "./queue-rows";

export function TicketAssignmentPage() {
    usePageTitle("Penugasan Tiket");
    const query = searchOrDefaults(QueryTicketAssignmentSchema, useSearch({ from: "/(application)/ticket/assignment" }));
    const navigate = useNavigate({ from: "/ticket/assignment" });
    const list = useTicketAssignments(query);
    const [selection, setSelection] = useState<{ action: QueueAction; row: ResponseTicketAssignmentItemDTO } | null>(null);
    const trigger = useRef<HTMLButtonElement | null>(null);
    const queue = useRef<HTMLElement>(null);
    const heading = useRef<HTMLHeadingElement>(null);
    const data = list.data;
    const patch = useCallback((next: Partial<QueryTicketAssignmentDTO>) => {
        void navigate({ search: (previous) => ({ ...previous, ...next }) });
    }, [navigate]);
    const commitSearch = useCallback((value: string) => patch({ search: normalizeSearchInput(value), page: 1 }), [patch]);
    const { value: search, setValue: setSearch } = useDebouncedUrlInput(query.search ?? "", commitSearch);
    const filtered = queueHasFilters(query);
    const recoveryPage = data && outOfRangePage(data);
    const assigned = query.view === "assigned";

    function changeView(next: string) {
        const view = TICKET_QUEUE_VIEWS.find((item) => item === next);
        if (view) patch({ view, status: undefined, priority: undefined, assignee_id: undefined, page: 1 });
    }

    function resetFilters() {
        setSearch("");
        patch({ search: undefined, status: undefined, type: undefined, priority: undefined, assignee_id: undefined, page: 1 });
    }

    const openAction = useCallback((action: QueueAction, row: ResponseTicketAssignmentItemDTO, origin: HTMLButtonElement | null) => {
        trigger.current = origin;
        setSelection({ action, row });
    }, []);
    const dialogProps = {
        onClose: () => setSelection(null),
        onCloseAutoFocus: (event: Event) => {
            event.preventDefault();
            // A resize can hide the original button while its dialog stays open.
            const key = trigger.current?.dataset.queueTrigger;
            const buttons = queue.current?.querySelectorAll<HTMLButtonElement>("[data-queue-trigger]") ?? [];
            const visible = Array.from(buttons).find((button) => button.dataset.queueTrigger === key && button.getClientRects().length);
            (visible ?? heading.current)?.focus();
        },
        onMissing: selection ? () => {
            void navigate({ to: "/ticket/$number", params: { number: String(selection.row.number) } });
        } : undefined,
    };
    if (isAuthError(list.error)) throw list.error;

    return (
        <div className="flex w-full min-w-0 flex-col gap-5">
            <header className="space-y-1">
                <h1 ref={heading} tabIndex={-1} className="text-2xl font-bold tracking-tight">Penugasan Tiket</h1>
                <p className="text-sm text-muted-foreground">Tiket dari semua pemohon.</p>
            </header>
            <Tabs className="min-w-0 gap-3" value={query.view} onValueChange={changeView}>
                <TabsList className="max-lg:h-auto max-lg:w-full" aria-label="Tampilan penugasan">
                    <TabsTrigger className="max-lg:min-h-11 max-sm:px-1 max-sm:text-xs max-sm:whitespace-normal" value="unassigned">Belum Ditugaskan</TabsTrigger>
                    <TabsTrigger className="max-lg:min-h-11 max-sm:px-1 max-sm:text-xs max-sm:whitespace-normal" value="assigned">Sudah Ditugaskan</TabsTrigger>
                </TabsList>
                <TabsContent value={query.view} className="space-y-4">
                    <QueueFilters total={list.isError ? undefined : data?.total} query={query} search={search} setSearch={setSearch}
                        update={(next) => patch({ ...next, page: 1 })} reset={resetFilters} />
                    <section ref={queue} className="min-w-0 space-y-3" aria-label="Daftar tiket penugasan">
                        <div className="flex items-center justify-between gap-2">
                            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                                <h2 className="text-sm font-semibold" aria-live="polite">Tiket{data ? ` (${formatNumber(data.total)})` : ""}</h2>
                                <span className="text-xs text-muted-foreground">{assigned ? "Terakhir diperbarui" : "Terlama dahulu"}</span>
                            </div>
                            <Button type="button" size="sm" variant="ghost" className="max-lg:h-11" disabled={list.isFetching} onClick={() => void list.refetch()}>
                                <RefreshCw aria-hidden="true" />{list.isFetching ? "Memuat ulang..." : "Muat Ulang"}
                            </Button>
                        </div>
                        {list.isPending && <TableSkeleton />}
                        {list.isError && <div role="alert" className="space-y-2 rounded-md border bg-card p-5 text-center">
                            <p className="font-semibold">Antrean tidak dapat dimuat</p>
                            <Button type="button" variant="outline" disabled={list.isFetching} onClick={() => void list.refetch()}>Coba Lagi</Button>
                        </div>}
                        {data && !list.isError && (data.items.length > 0 ? (
                            <QueueRows data={data} view={query.view} onAction={openAction} onPageChange={(page) => patch({ page })}
                                onPageSizeChange={(take) => patch({ take, page: 1 })} />
                        ) : (
                            <div role="status" className="space-y-2 rounded-md border bg-card p-6 text-center">
                                <p className="font-semibold">{recoveryPage ? "Halaman ini tidak berisi tiket" : filtered ? "Tiket tidak ditemukan"
                                    : assigned ? "Belum ada tiket yang ditugaskan" : "Tidak ada tiket yang menunggu penugasan"}</p>
                                {recoveryPage ? (
                                    <Button type="button" variant="outline" onClick={() => patch({ page: recoveryPage })}>
                                        Kembali ke halaman {recoveryPage}
                                    </Button>
                                ) : (
                                    <p className="text-sm text-muted-foreground">{filtered ? "Ubah pencarian atau filter." : assigned
                                        ? "Tugaskan tiket dari tab Belum Ditugaskan." : "Tiket baru dari pemohon muncul di sini."}</p>
                                )}
                            </div>
                        ))}
                    </section>
                </TabsContent>
            </Tabs>
            {selection?.action === "reject" && <RejectDialog ticket={selection.row} {...dialogProps} />}
            {(selection?.action === "close" || selection?.action === "close_without_response") &&
                <WorkActionDialog action={selection.action} ticket={selection.row} {...dialogProps} />}
            {(selection?.action === "assign" || selection?.action === "reassign" || selection?.action === "change_priority") &&
                <AssignmentDialog action={selection.action} ticket={selection.row} {...dialogProps} />}
        </div>
    );
}
