import { Link } from "@tanstack/react-router";
import { Ellipsis, Pencil } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import type { ResponseTicketDTO, TicketActionEnumDTO } from "@ticketing/shared/ticket/ticket.schema";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import { usePageTitle } from "@/components/providers/page-title";
import { usePermissions } from "@/features/auth/use.permissions";
import { BoardTab } from "../board/components/board-tab";
import { isBoardDenied } from "../board/board.errors";
import { useBoard } from "../board/use.board";
import { ApiClientError } from "@/lib/api";
import { isAuthError } from "@/lib/list-page";
import { STICKY_PAGE_HEADER } from "@/lib/page-sticky";
import { cn, ParseDate } from "@/lib/utils";
import { PERMISSIONS } from "@/shared/permissions";
import { formatPlannedStart, formatWaitMoment, helperNames, ticketNote, ticketNumber, TICKET_PRIORITY_LABELS, TICKET_TYPE_LABELS } from "../ticket.labels";
import { defaultAssignmentSearch } from "../ticket.queries";
import { useTicket } from "../use.ticket";
import { RequestInfoDialog } from "../work/components/request-info-dialog";
import { ResolveDialog } from "../work/components/resolve-dialog";
import { StillBrokenDialog } from "../work/components/still-broken-dialog";
import { WorkActionDialog } from "../work/components/work-action-dialog";
import { WorkHeaderActions } from "../work/components/work-header-actions";
import { defaultWorklistSearch } from "../work/work.queries";
import { backTarget, workHeaderEntries, type BackTarget } from "../work/work-actions";
import { TargetMarkPill } from "./target-mark-pill";
import { TicketStatusPill } from "./status-pill";
import { TicketCancelDialog } from "./ticket-cancel-dialog";
import { TicketEditDialog } from "./ticket-edit-dialog";
import { TicketSectionNav } from "./ticket-section-nav";
import { TicketHistory } from "./ticket-history";
import { AttachmentList } from "../reply/components/attachment-list";
import { ReplyDeleteDialog, type ReplyDeleteTarget } from "../reply/components/reply-delete-dialog";
import { ReplyThread } from "../reply/components/reply-thread";
import { assignmentAction } from "./assignment/assignment-action";
import { AssignmentDialog } from "./assignment/assignment-dialog";
import { ChangeTypeDialog } from "./assignment/change-type-dialog";
import { RejectDialog } from "./assignment/reject-dialog";

const BACK_LABELS: Record<BackTarget, string> = { assignment: "Penugasan Tiket", worklist: "Antrean Saya", mine: "Tiket Saya" };

function BackLink({ target, className, children }: { target: BackTarget; className?: string; children: ReactNode }) {
    if (target === "assignment") return <Link to="/ticket/assignment" search={defaultAssignmentSearch} className={className}>{children}</Link>;
    if (target === "worklist") return <Link to="/ticket/worklist" search={defaultWorklistSearch} className={className}>{children}</Link>;
    return <Link to="/ticket" className={className}>{children}</Link>;
}

function TicketBackLink({ target }: { target: BackTarget }) {
    return <BackLink target={target} className="text-sm font-medium text-primary hover:underline">{BACK_LABELS[target]}</BackLink>;
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
    return (
        <div className="min-w-0">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="break-words text-sm font-medium">{children}</dd>
        </div>
    );
}

export function TicketDetailPage({ number, tab, onTabChange, page, onHistoryPageChange, replyPage = 1, onReplyPageChange }: {
    number: number;
    tab: string;
    onTabChange: (tab: string) => void;
    page: number;
    onHistoryPageChange: (page: number) => void;
    replyPage?: number;
    onReplyPageChange?: (page: number) => void;
}) {
    usePageTitle(ticketNumber(number));
    const { has } = usePermissions();
    const query = useTicket(number);
    const [action, setAction] = useState<{ kind: TicketActionEnumDTO; ticket: ResponseTicketDTO } | null>(null);
    const [removal, setRemoval] = useState<{ target: ReplyDeleteTarget; version: number } | null>(null);
    const trigger = useRef<HTMLButtonElement>(null);
    const heading = useRef<HTMLHeadingElement>(null);
    // The board answer decides the "Papan" tab (BR3): only a 200 of this visit, never a cached answer (ui.md → Tab Papan).
    const canReadBoard = has(PERMISSIONS.ticketing.ticketReadAll) || has(PERMISSIONS.ticketing.ticketReadAssigned);
    const [openedAt] = useState(() => Date.now());
    const board = useBoard(number, canReadBoard);
    // `readAt` is the time of the GET: a write answer that updates the cache does not count as a read.
    const showBoard = canReadBoard && board.data !== undefined && board.data.readAt >= openedAt && !isBoardDenied(board.error);
    const activeTab = tab === "papan" && !showBoard ? "deskripsi" : tab;
    const ticket = query.data;
    // The person who reads every ticket returns to the queue, the assignee to the worklist (ui.md → Back link).
    const back = backTarget(has, ticket?.viewer_relation);

    if (isAuthError(query.error)) throw query.error;
    if (query.error instanceof ApiClientError && query.error.status === 404) {
        return (
            <div className="space-y-3 rounded-md border bg-card p-6">
                <h1 className="text-2xl font-bold">Tiket tidak ditemukan</h1>
                <p className="text-sm text-muted-foreground">Periksa nomor tiket atau kembali ke {BACK_LABELS[back]}.</p>
                <Button asChild variant="outline"><BackLink target={back}>{BACK_LABELS[back]}</BackLink></Button>
            </div>
        );
    }
    if (!ticket) {
        return query.isPending ? <Skeleton className="h-72 max-w-4xl" /> : (
            <div role="alert" className="space-y-3 rounded-md border bg-card p-6">
                <h1 className="text-2xl font-bold">Tiket tidak dapat dimuat</h1>
                <Button type="button" variant="outline" disabled={query.isFetching} onClick={() => void query.refetch()}>Coba Lagi</Button>
            </div>
        );
    }

    function restoreFocus(event: Event) {
        event.preventDefault();
        (trigger.current?.isConnected ? trigger.current : heading.current)?.focus();
    }

    const note = ticketNote(ticket, back !== "mine") ?? (ticket.status === "new" ? "Menunggu ditinjau tim IT." : undefined);
    const actionsReady = !query.isError && !query.isFetching;
    const canReclassify = actionsReady && ticket.allowed_actions.includes("change_type") && has(PERMISSIONS.ticketing.ticketReclassify);
    const canEdit = actionsReady && ticket.allowed_actions.includes("edit");
    const canCancel = actionsReady && ticket.allowed_actions.includes("cancel");
    const workEntries = actionsReady ? workHeaderEntries(ticket, has) : [];
    const assignment = actionsReady && assignmentAction(ticket.allowed_actions, has);
    const canReject = actionsReady && ticket.allowed_actions.includes("reject") && has(PERMISSIONS.ticketing.ticketReject);
    const adminEntries = [
        ...(assignment ? [assignment] : []),
        ...(canReject ? [{ kind: "reject", label: "Tolak Tiket", variant: "destructive" } as const] : []),
    ];
    // An IT Admin who also works the ticket sees both sets: the S5 actions go to "Lainnya" (ui.md → Ticket detail).
    const foldAdmin = workEntries.length > 0 && adminEntries.length > 0;
    function openAction(kind: TicketActionEnumDTO, element: HTMLButtonElement) {
        if (!ticket) return;
        trigger.current = element;
        setAction({ kind, ticket });
    }
    const adminDialog = { onClose: () => setAction(null), onCloseAutoFocus: restoreFocus, onMissing: () => { void query.refetch(); } };
    function beginRemoval(target: ReplyDeleteTarget, element: HTMLButtonElement) {
        if (!ticket) return;
        trigger.current = element;
        setRemoval({ target, version: ticket.version });
    }

    return (
        <Tabs value={activeTab} onValueChange={onTabChange} className="min-w-0 gap-4">
            {/* DS-F06: the title, the status, and the page actions stay visible during scroll. */}
            <header className={cn("contents md:block md:space-y-2", STICKY_PAGE_HEADER)}>
                <div className="space-y-3 pb-3">
                    <TicketBackLink target={back} />
                    <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0 space-y-2">
                            <h1 ref={heading} tabIndex={-1} className="break-words text-2xl font-bold tracking-tight">
                                <span className="block text-xs font-medium text-muted-foreground">{ticketNumber(number)}</span>{" "}
                                {ticket.title}
                            </h1>
                            <TicketStatusPill status={ticket.status} />
                        </div>
                        <div className="flex flex-wrap justify-end gap-2">
                            {canEdit && <Button type="button" variant="outline" onClick={(event) => openAction("edit", event.currentTarget)}>Ubah</Button>}
                            {canCancel && <Button type="button" variant="outline" className="text-destructive"
                                onClick={(event) => openAction("cancel", event.currentTarget)}>Batalkan Tiket</Button>}
                            <WorkHeaderActions entries={workEntries} onOpen={openAction} />
                            {!foldAdmin && adminEntries.map(({ kind, label, variant }) => (
                                <Button key={kind} type="button" variant={variant} onClick={(event) => openAction(kind, event.currentTarget)}>{label}</Button>
                            ))}
                            {foldAdmin && (
                                <DropdownMenu>
                                    <DropdownMenuTrigger asChild>
                                        <Button type="button" variant="outline" aria-label="Lainnya"><Ellipsis aria-hidden="true" />Lainnya</Button>
                                    </DropdownMenuTrigger>
                                    <DropdownMenuContent align="end">
                                        {adminEntries.map(({ kind, label }) => (
                                            <DropdownMenuItem key={kind} variant={kind === "reject" ? "destructive" : "default"}
                                                onSelect={() => setAction({ kind, ticket })}>{label}</DropdownMenuItem>
                                        ))}
                                    </DropdownMenuContent>
                                </DropdownMenu>
                            )}
                        </div>
                    </div>
                </div>
                {query.isError && <Alert variant="destructive"><AlertDescription>
                    Tiket tidak dapat dimuat
                    <Button type="button" variant="outline" disabled={query.isFetching} onClick={() => void query.refetch()}>Coba Lagi</Button>
                </AlertDescription></Alert>}
                {note && <Alert role="status"><AlertDescription>{note}</AlertDescription></Alert>}
                <TicketSectionNav tab={activeTab} number={number} replyPage={replyPage} showBoard={showBoard} />
            </header>
            <TabsContent value="deskripsi" className="space-y-4">
                <section className="space-y-2 rounded-md border bg-card p-4">
                    <h2 className="font-semibold">Deskripsi</h2>
                    <p className="whitespace-pre-wrap break-words text-sm">{ticket.description}</p>
                    {ticket.attachments.length > 0 && <div className="space-y-2 pt-2">
                        <h3 className="text-sm font-semibold">Lampiran</h3>
                        <AttachmentList number={ticket.number} files={ticket.attachments} onRemove={beginRemoval} />
                    </div>}
                </section>
                {ticket.status === "rejected" && ticket.reject_reason && <section className="space-y-2 rounded-md border bg-card p-4">
                    <h2 className="font-semibold">Alasan Penolakan</h2>
                    <p className="whitespace-pre-wrap wrap-anywhere text-sm">{ticket.reject_reason}</p>
                </section>}
                {ticket.close_reason && <section className="space-y-2 rounded-md border bg-card p-4">
                    <h2 className="font-semibold">Ditutup Tanpa Tanggapan</h2>
                    <p className="whitespace-pre-wrap wrap-anywhere text-sm">{ticket.close_reason}</p>
                </section>}
                {ticket.solution && <section className="space-y-2 rounded-md border bg-card p-4">
                    <h2 className="font-semibold">Solusi</h2>
                    <p className="text-xs text-muted-foreground">{ticket.solution.sender.name} · {ParseDate(ticket.solution.created_at)}</p>
                    <p className="whitespace-pre-wrap wrap-anywhere text-sm">{ticket.solution.body}</p>
                </section>}
                <section className="space-y-2 rounded-md border bg-card p-4">
                    <div className="flex items-center justify-between gap-2">
                        <h2 className="font-semibold">Informasi Tiket</h2>
                        {canReclassify && (
                            <Button type="button" variant="ghost" size="sm" className="text-primary max-md:h-11"
                                aria-label="Ubah Jenis dan Kategori" onClick={(event) => openAction("change_type", event.currentTarget)}>
                                <Pencil aria-hidden="true" />Ubah
                            </Button>
                        )}
                    </div>
                    <dl className="grid grid-cols-2 gap-3 md:grid-cols-3">
                        <Fact label="Jenis">{TICKET_TYPE_LABELS[ticket.type]}</Fact>
                        <Fact label="Kategori">{ticket.category.name}</Fact>
                        <Fact label="Departemen">{ticket.department?.display_name ?? ticket.department?.slug ?? "Tanpa departemen"}</Fact>
                    </dl>
                </section>
                <section className="space-y-2 rounded-md border bg-card p-4">
                    <h2 className="font-semibold">Penanganan</h2>
                    <dl className="grid grid-cols-2 gap-3 md:grid-cols-3">
                        <Fact label="Prioritas">{ticket.priority ? TICKET_PRIORITY_LABELS[ticket.priority] : "Belum ditetapkan"}</Fact>
                        <Fact label="Staf IT">
                            {ticket.assignee ? `${ticket.assignee.name} (PIC)` : "Belum ditugaskan"}
                            {ticket.helpers.length > 0 && <span className="block">Pendamping: {helperNames(ticket.helpers)}</span>}
                        </Fact>
                        <Fact label="Respons pertama">{ticket.first_responded_at ? ParseDate(ticket.first_responded_at) : "Belum ada"}</Fact>
                        {ticket.status === "resolved" && ticket.close_allowed_at && <Fact label="Dapat ditutup mulai">{ParseDate(ticket.close_allowed_at)}</Fact>}
                    </dl>
                </section>
                {/* DS-F03: the two targets are their own facts group. Only the finish carries the lateness mark (BR33). */}
                <section className="space-y-2 rounded-md border bg-card p-4">
                    <h2 className="font-semibold">Jadwal (WIB)</h2>
                    <dl className="grid grid-cols-2 gap-3 md:grid-cols-3">
                        <Fact label="Target Mulai">{formatPlannedStart(ticket.planned_start_at)}</Fact>
                        <Fact label="Target Selesai">
                            <span className="flex flex-wrap items-center gap-2">
                                {ticket.target_at ? formatWaitMoment(ticket.target_at) : "–"}
                                <TargetMarkPill mark={ticket.target_mark} />
                            </span>
                        </Fact>
                    </dl>
                </section>
                {/* DS-F03: a key-fact group shows at most 5 facts, so the two waiting dates have their own group. */}
                {ticket.status === "waiting_requester" && (ticket.priority_drop_at || ticket.no_response_close_at) && (
                    <section className="space-y-2 rounded-md border bg-card p-4">
                        <h2 className="font-semibold">Batas Waktu</h2>
                        <dl className="grid grid-cols-2 gap-3 md:grid-cols-3">
                            {ticket.priority_drop_at && <Fact label="Prioritas turun pada">{ParseDate(ticket.priority_drop_at)}</Fact>}
                            {ticket.no_response_close_at && <Fact label="Tutup tanpa tanggapan mulai">{ParseDate(ticket.no_response_close_at)}</Fact>}
                        </dl>
                    </section>
                )}
                <section className="space-y-2 rounded-md border bg-card p-4">
                    <h2 className="font-semibold">Pencatatan</h2>
                    <dl className="grid grid-cols-2 gap-3 md:grid-cols-3">
                        <Fact label="Pemohon">{ticket.requester.name}</Fact>
                        <Fact label="Dibuat">{ParseDate(ticket.created_at)}</Fact>
                        <Fact label="Diperbarui">{ParseDate(ticket.updated_at)}</Fact>
                    </dl>
                </section>
            </TabsContent>
            {/* Keep the draft and its selected files while the reader checks another tab. */}
            <TabsContent value="balasan" forceMount hidden={activeTab !== "balasan"}>
                <ReplyThread ticket={ticket} page={replyPage} onPageChange={(next) => onReplyPageChange?.(next)} onRemove={beginRemoval} />
            </TabsContent>
            <TabsContent value="riwayat">
                <TicketHistory number={number} page={page} onPageChange={onHistoryPageChange} />
            </TabsContent>
            {showBoard && (
                <TabsContent value="papan" className="min-w-0">
                    <BoardTab ticket={ticket} query={board} />
                </TabsContent>
            )}
            {action?.kind === "edit" && <TicketEditDialog ticket={action.ticket} onClose={() => setAction(null)} onCloseAutoFocus={restoreFocus} />}
            {action?.kind === "cancel" && <TicketCancelDialog ticket={action.ticket} onClose={() => setAction(null)} onCloseAutoFocus={restoreFocus} />}
            {action?.kind === "reject" && <RejectDialog ticket={action.ticket} {...adminDialog} />}
            {action?.kind === "change_type" && <ChangeTypeDialog ticket={action.ticket} {...adminDialog} />}
            {(action?.kind === "assign" || action?.kind === "reassign" || action?.kind === "change_priority") &&
                <AssignmentDialog action={action.kind} ticket={action.ticket} {...adminDialog} />}
            {(action?.kind === "start" || action?.kind === "close" || action?.kind === "close_without_response") &&
                <WorkActionDialog action={action.kind} ticket={action.ticket} {...adminDialog} />}
            {action?.kind === "request_info" && <RequestInfoDialog ticket={action.ticket} {...adminDialog} />}
            {action?.kind === "resolve" && <ResolveDialog ticket={action.ticket} {...adminDialog} />}
            {action?.kind === "reopen" && <StillBrokenDialog ticket={action.ticket} {...adminDialog} />}
            {removal && <ReplyDeleteDialog number={number} version={removal.version} target={removal.target}
                onClose={() => setRemoval(null)} onCloseAutoFocus={restoreFocus} />}
        </Tabs>
    );
}
