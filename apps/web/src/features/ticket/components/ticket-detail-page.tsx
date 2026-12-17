import { Link } from "@tanstack/react-router";
import { useRef, useState, type ReactNode } from "react";
import type { ResponseTicketDTO, TicketActionEnumDTO } from "@ticketing/shared/ticket/ticket.schema";
import { Can } from "@/components/auth/can";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { usePageTitle } from "@/components/providers/page-title";
import { usePermissions } from "@/features/auth/use.permissions";
import { ApiClientError } from "@/lib/api";
import { isAuthError } from "@/lib/list-page";
import { ParseDate } from "@/lib/utils";
import { PERMISSIONS } from "@/shared/permissions";
import { ticketNumber, TICKET_PRIORITY_LABELS, TICKET_TYPE_LABELS } from "../ticket.labels";
import { defaultAssignmentSearch } from "../ticket.queries";
import { useTicket } from "../use.ticket";
import { TicketStatusPill } from "./status-pill";
import { TicketCancelDialog } from "./ticket-cancel-dialog";
import { TicketEditDialog } from "./ticket-edit-dialog";
import { TicketHistory } from "./ticket-history";
import { AttachmentList } from "../reply/components/attachment-list";
import { ReplyDeleteDialog, type ReplyDeleteTarget } from "../reply/components/reply-delete-dialog";
import { ReplyThread } from "../reply/components/reply-thread";
import { AssignmentDialog } from "./assignment/assignment-dialog";
import { ChangeTypeDialog } from "./assignment/change-type-dialog";
import { RejectDialog } from "./assignment/reject-dialog";

/** Each action shows when the response lists it (relation and status) and the person holds its key (rbac ui.md). */
const adminActions = [
    { kind: "assign", label: "Tugaskan", variant: "default", perm: PERMISSIONS.ticketing.ticketAssign },
    { kind: "reassign", label: "Alihkan", variant: "outline", perm: PERMISSIONS.ticketing.ticketAssign },
    { kind: "change_type", label: "Ubah Jenis dan Kategori", variant: "outline", perm: PERMISSIONS.ticketing.ticketReclassify },
    { kind: "change_priority", label: "Ubah Prioritas dan Target", variant: "outline", perm: PERMISSIONS.ticketing.ticketAssign },
    { kind: "reject", label: "Tolak Tiket", variant: "destructive", perm: PERMISSIONS.ticketing.ticketReject },
] as const;

function TicketBackLink({ admin }: { admin: boolean }) {
    const className = "text-sm font-medium text-primary hover:underline";
    return admin ? <Link to="/ticket/assignment" search={defaultAssignmentSearch} className={className}>Penugasan Tiket</Link>
        : <Link to="/ticket" className={className}>Tiket Saya</Link>;
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
    return (
        <div className="min-w-0">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="break-words text-sm font-medium">{children}</dd>
        </div>
    );
}

export function TicketDetailPage({ number, page, onHistoryPageChange, replyPage = 1, onReplyPageChange }: {
    number: number;
    page: number;
    onHistoryPageChange: (page: number) => void;
    replyPage?: number;
    onReplyPageChange?: (page: number) => void;
}) {
    usePageTitle(ticketNumber(number));
    // Only the back link and the 404 text depend on this: the person who reads every ticket returns to the assignment queue.
    const admin = usePermissions().has(PERMISSIONS.ticketing.ticketReadAll);
    const query = useTicket(number);
    const [action, setAction] = useState<{ kind: TicketActionEnumDTO; ticket: ResponseTicketDTO } | null>(null);
    const [removal, setRemoval] = useState<{ target: ReplyDeleteTarget; version: number } | null>(null);
    const trigger = useRef<HTMLButtonElement>(null);
    const heading = useRef<HTMLHeadingElement>(null);
    const ticket = query.data;

    if (isAuthError(query.error)) throw query.error;
    if (query.error instanceof ApiClientError && query.error.status === 404) {
        return (
            <div className="space-y-3 rounded-md border bg-card p-6">
                <h1 className="text-2xl font-bold">Tiket tidak ditemukan</h1>
                <p className="text-sm text-muted-foreground">Periksa nomor tiket atau kembali ke {admin ? "Penugasan Tiket" : "Tiket Saya"}.</p>
                {admin ? (
                    <Button asChild variant="outline"><Link to="/ticket/assignment" search={defaultAssignmentSearch}>Penugasan Tiket</Link></Button>
                ) : <Button asChild variant="outline"><Link to="/ticket">Tiket Saya</Link></Button>}
            </div>
        );
    }
    if (!ticket) {
        return query.isPending ? <Skeleton className="h-72 max-w-4xl" /> : (
            <div role="alert" className="space-y-3 rounded-md border bg-card p-6">
                <h1 className="text-2xl font-bold">Tiket tidak dapat dimuat</h1>
                <Button type="button" variant="outline" disabled={query.isFetching} onClick={() => void query.refetch()}>Coba lagi</Button>
            </div>
        );
    }

    function restoreFocus(event: Event) {
        event.preventDefault();
        (trigger.current?.isConnected ? trigger.current : heading.current)?.focus();
    }

    const note = ticket.status === "new" ? ticket.assignee
        ? `Ditugaskan ke ${ticket.assignee.name}. Menunggu pekerjaan dimulai.` : "Menunggu ditinjau tim IT."
        : ticket.status === "cancelled" ? "Tiket dibatalkan. Tidak ada tindakan lanjutan."
            : ticket.status === "rejected" ? "Tiket ditolak. Tidak ada tindakan lanjutan." : undefined;
    const actionsReady = !query.isError && !query.isFetching;
    const canEdit = actionsReady && ticket.allowed_actions.includes("edit");
    const canCancel = actionsReady && ticket.allowed_actions.includes("cancel");
    const adminDialog = { onClose: () => setAction(null), onCloseAutoFocus: restoreFocus, onMissing: () => { void query.refetch(); } };
    function beginRemoval(target: ReplyDeleteTarget, element: HTMLButtonElement) {
        if (!ticket) return;
        trigger.current = element;
        setRemoval({ target, version: ticket.version });
    }

    return (
        <div className="flex min-w-0 flex-col gap-4">
            <header className="space-y-3">
                <TicketBackLink admin={admin} />
                <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 space-y-2">
                        <p className="text-xs font-medium text-muted-foreground">{ticketNumber(number)}</p>
                        <h1 ref={heading} tabIndex={-1} className="break-words text-2xl font-bold tracking-tight">{ticket.title}</h1>
                        <TicketStatusPill status={ticket.status} />
                    </div>
                    <div className="flex flex-wrap gap-2">
                        {canEdit && <Button type="button" variant="outline" onClick={(event) => {
                            trigger.current = event.currentTarget;
                            setAction({ kind: "edit", ticket });
                        }}>Ubah</Button>}
                        {canCancel && <Button type="button" variant="outline" className="text-destructive" onClick={(event) => {
                            trigger.current = event.currentTarget;
                            setAction({ kind: "cancel", ticket });
                        }}>Batalkan Tiket</Button>}
                        {actionsReady && adminActions.filter(({ kind }) => ticket.allowed_actions.includes(kind)).map(({ kind, label, variant, perm }) => (
                            <Can key={kind} perm={perm}>
                                <Button type="button" variant={variant} onClick={(event) => {
                                    trigger.current = event.currentTarget;
                                    setAction({ kind, ticket });
                                }}>{label}</Button>
                            </Can>
                        ))}
                    </div>
                </div>
            </header>
            {query.isError && <Alert variant="destructive"><AlertDescription>
                Tiket tidak dapat dimuat
                <Button type="button" variant="outline" disabled={query.isFetching} onClick={() => void query.refetch()}>Coba lagi</Button>
            </AlertDescription></Alert>}
            {note && <Alert role="status"><AlertDescription>{note}</AlertDescription></Alert>}
            <section className="space-y-2 rounded-md border bg-card p-4">
                <h2 className="font-semibold">Informasi Tiket</h2>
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
                    <Fact label="Target">{ticket.target_at ? ParseDate(ticket.target_at) : "–"}</Fact>
                    <Fact label="Staf IT">{ticket.assignee?.name ?? "Belum ditugaskan"}</Fact>
                </dl>
            </section>
            <section className="space-y-2 rounded-md border bg-card p-4">
                <h2 className="font-semibold">Pencatatan</h2>
                <dl className="grid grid-cols-2 gap-3 md:grid-cols-3">
                    <Fact label="Pemohon">{ticket.requester.name}</Fact>
                    <Fact label="Dibuat">{ParseDate(ticket.created_at)}</Fact>
                    <Fact label="Diperbarui">{ParseDate(ticket.updated_at)}</Fact>
                </dl>
            </section>
            <nav aria-label="Bagian tiket" className="flex flex-wrap gap-x-4 gap-y-2 text-sm font-medium text-primary">
                <a className="hover:underline" href="#deskripsi">Deskripsi</a>
                <a className="hover:underline" href="#balasan">Balasan</a>
                <a className="hover:underline" href="#riwayat">Riwayat</a>
            </nav>
            {ticket.status === "rejected" && ticket.reject_reason && <section className="space-y-2 rounded-md border bg-card p-4">
                <h2 className="font-semibold">Alasan Penolakan</h2>
                <p className="whitespace-pre-wrap wrap-anywhere text-sm">{ticket.reject_reason}</p>
            </section>}
            <section id="deskripsi" className="scroll-mt-4 space-y-2 rounded-md border bg-card p-4">
                <h2 className="font-semibold">Deskripsi</h2>
                <p className="whitespace-pre-wrap break-words text-sm">{ticket.description}</p>
                {ticket.attachments.length > 0 && <div className="space-y-2 pt-2">
                    <h3 className="text-sm font-semibold">Lampiran</h3>
                    <AttachmentList number={ticket.number} files={ticket.attachments} onRemove={beginRemoval} />
                </div>}
            </section>
            <ReplyThread ticket={ticket} page={replyPage} onPageChange={(next) => onReplyPageChange?.(next)} onRemove={beginRemoval} />
            <TicketHistory number={number} page={page} onPageChange={onHistoryPageChange} />
            {action?.kind === "edit" && <TicketEditDialog ticket={action.ticket} onClose={() => setAction(null)} onCloseAutoFocus={restoreFocus} />}
            {action?.kind === "cancel" && <TicketCancelDialog ticket={action.ticket} onClose={() => setAction(null)} onCloseAutoFocus={restoreFocus} />}
            {action?.kind === "reject" && <RejectDialog ticket={action.ticket} {...adminDialog} />}
            {action?.kind === "change_type" && <ChangeTypeDialog ticket={action.ticket} {...adminDialog} />}
            {(action?.kind === "assign" || action?.kind === "reassign" || action?.kind === "change_priority") &&
                <AssignmentDialog action={action.kind} ticket={action.ticket} {...adminDialog} />}
            {removal && <ReplyDeleteDialog number={number} version={removal.version} target={removal.target}
                onClose={() => setRemoval(null)} onCloseAutoFocus={restoreFocus} />}
        </div>
    );
}
