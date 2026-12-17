import { useCallback, useRef, useState } from "react";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { RefreshCw } from "lucide-react";
import { QueryTicketWorklistSchema, type QueryTicketWorklistDTO, type ResponseTicketWorklistItemDTO } from "@ticketing/shared/ticket/work/work.schema";
import { TICKET_WORKLIST_TABS } from "@ticketing/shared/ticket/ticket.schema";
import { usePageTitle } from "@/components/providers/page-title";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { TableSkeleton } from "@/components/ui/usage/table.skeleton";
import { isAuthError, normalizeSearchInput, outOfRangePage } from "@/lib/list-page";
import { searchOrDefaults } from "@/lib/route-input";
import { formatNumber } from "@/lib/utils";
import { useDebouncedUrlInput } from "@/shared/hooks";
import { TICKET_WORKLIST_TAB_LABELS } from "../../../ticket.labels";
import type { WorkAction } from "../../work-actions";
import { useTicketWorklist } from "../../use.work";
import { WorkActionDialog } from "../work-action-dialog";
import { WorklistFilters, worklistHasFilters } from "./worklist-filters";
import { WorklistRows } from "./worklist-rows";

const emptyTitle: Record<QueryTicketWorklistDTO["tab"], { headline: string; text?: string }> = {
    active: { headline: "Tidak ada tiket aktif", text: "Tiket yang ditugaskan kepada Anda muncul di sini." },
    to_close: { headline: "Tidak ada tiket yang perlu ditutup", text: "Tiket yang sudah selesai dan siap ditutup muncul di sini." },
    history: { headline: "Belum ada riwayat", text: "Tiket yang sudah Anda tutup muncul di sini." },
};

export function TicketWorklistPage() {
    usePageTitle("Antrean Saya");
    const query = searchOrDefaults(QueryTicketWorklistSchema, useSearch({ from: "/(application)/ticket/worklist" }));
    const navigate = useNavigate({ from: "/ticket/worklist" });
    const list = useTicketWorklist(query);
    const [selection, setSelection] = useState<{ action: WorkAction; row: ResponseTicketWorklistItemDTO } | null>(null);
    const trigger = useRef<HTMLButtonElement | null>(null);
    const heading = useRef<HTMLHeadingElement>(null);
    const data = list.data;
    const patch = useCallback((next: Partial<QueryTicketWorklistDTO>) => {
        void navigate({ search: (previous) => ({ ...previous, ...next }) });
    }, [navigate]);
    const commitSearch = useCallback((value: string) => patch({ search: normalizeSearchInput(value), page: 1 }), [patch]);
    const { value: search, setValue: setSearch } = useDebouncedUrlInput(query.search ?? "", commitSearch);
    const filtered = worklistHasFilters(query);
    const recoveryPage = data && outOfRangePage(data);

    // A tab switch drops `status` and `page`, and keeps `search` and `priority` (ui.md → List state in the URL).
    function changeTab(next: string) {
        const tab = TICKET_WORKLIST_TABS.find((item) => item === next);
        if (tab) patch({ tab, status: undefined, page: 1 });
    }

    function resetFilters() {
        setSearch("");
        patch({ search: undefined, status: undefined, priority: undefined, page: 1 });
    }

    const openAction = useCallback((action: WorkAction, row: ResponseTicketWorklistItemDTO, origin: HTMLButtonElement | null) => {
        trigger.current = origin;
        setSelection({ action, row });
    }, []);
    if (isAuthError(list.error)) throw list.error;
    const empty = emptyTitle[query.tab];

    return (
        <div className="min-w-0 space-y-4">
            <header className="space-y-1">
                <h1 ref={heading} tabIndex={-1} className="text-2xl font-bold tracking-tight">Antrean Saya</h1>
                <p className="text-sm text-muted-foreground">Tiket yang ditugaskan kepada Anda.</p>
            </header>
            <Tabs value={query.tab} onValueChange={changeTab}>
                <TabsList aria-label="Tampilan antrean">
                    {TICKET_WORKLIST_TABS.map((tab) => <TabsTrigger key={tab} value={tab}>{TICKET_WORKLIST_TAB_LABELS[tab]}</TabsTrigger>)}
                </TabsList>
                <TabsContent value={query.tab} className="space-y-4">
                    <WorklistFilters query={query} search={search} setSearch={setSearch}
                        update={(next) => patch({ ...next, page: 1 })} reset={resetFilters} />
                    <section className="min-w-0 space-y-3" aria-label="Daftar tiket antrean">
                        <div className="flex items-center justify-between gap-2">
                            <h2 className="text-sm font-semibold" aria-live="polite">Tiket{data ? ` (${formatNumber(data.total)})` : ""}</h2>
                            <Button type="button" size="sm" variant="ghost" disabled={list.isFetching} onClick={() => void list.refetch()}>
                                <RefreshCw aria-hidden="true" />{list.isFetching ? "Memuat ulang..." : "Muat Ulang"}
                            </Button>
                        </div>
                        {list.isPending && <TableSkeleton />}
                        {list.isError && <div role="alert" className="space-y-2 rounded-md border bg-card p-5 text-center">
                            <p className="font-semibold">Antrean tidak dapat dimuat</p>
                            <Button type="button" variant="outline" disabled={list.isFetching} onClick={() => void list.refetch()}>Coba Lagi</Button>
                        </div>}
                        {data && !list.isError && (data.items.length > 0 ? (
                            <WorklistRows data={data} tab={query.tab} onAction={openAction} onPageChange={(page) => patch({ page })}
                                onPageSizeChange={(take) => patch({ take, page: 1 })} />
                        ) : (
                            <div role="status" className="space-y-2 rounded-md border bg-card p-6 text-center">
                                <p className="font-semibold">{recoveryPage ? "Halaman ini tidak berisi tiket" : filtered ? "Tiket tidak ditemukan" : empty.headline}</p>
                                {recoveryPage ? (
                                    <Button type="button" variant="outline" onClick={() => patch({ page: recoveryPage })}>
                                        Kembali ke halaman {recoveryPage}
                                    </Button>
                                ) : (filtered || empty.text) && (
                                    <p className="text-sm text-muted-foreground">{filtered ? "Ubah pencarian atau filter." : empty.text}</p>
                                )}
                            </div>
                        ))}
                    </section>
                </TabsContent>
            </Tabs>
            {selection && <WorkActionDialog action={selection.action} ticket={selection.row} onClose={() => setSelection(null)}
                onCloseAutoFocus={(event) => {
                    event.preventDefault();
                    (trigger.current?.isConnected ? trigger.current : heading.current)?.focus();
                }}
                onMissing={() => { void list.refetch(); }} />}
        </div>
    );
}
