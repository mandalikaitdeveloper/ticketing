import { useQueryClient } from "@tanstack/react-query";
import type { TicketSenderRoleDTO } from "@ticketing/shared/enums";
import type { ResponseTicketDTO } from "@ticketing/shared/ticket/ticket.schema";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { usePermissions } from "@/features/auth/use.permissions";
import { PERMISSIONS } from "@/shared/permissions";
import { isAuthError, lastPage, outOfRangePage } from "@/lib/list-page";
import { cn, formatNumber, ParseDate } from "@/lib/utils";
import { TICKET_REPLY_KIND_LABELS } from "../../ticket.labels";
import { replyQueries } from "../reply.queries";
import { useReplies } from "../use.reply";
import { AttachmentList } from "./attachment-list";
import { ReplyComposer } from "./reply-composer";
import type { ReplyDeleteTarget } from "./reply-delete-dialog";

const pageSize = 20;
/** The detail header shows one of these as its primary action, so the composer button is not primary (DS-B01). */
const HEADER_PRIMARY_ACTIONS: readonly string[] = ["start", "resolve", "close", "reopen"];
const senderLabels: Record<TicketSenderRoleDTO, string> = {
    requester: "Pemohon", it_staff: "Staf IT", it_admin: "Admin IT",
};

export function ReplyThread({ ticket, page, onPageChange, onRemove }: {
    ticket: ResponseTicketDTO;
    page: number;
    onPageChange: (page: number) => void;
    onRemove: (target: ReplyDeleteTarget, trigger: HTMLButtonElement) => void;
}) {
    const client = useQueryClient();
    const { has } = usePermissions();
    // IT reads the ticket as the worker or the IT Admin; the Requester answers a question (composer text, work ui.md).
    const itViewer = has(PERMISSIONS.ticketing.ticketReadAll) || (has(PERMISSIONS.ticketing.ticketReadAssigned) && !has(PERMISSIONS.ticketing.ticketReadOwn));
    const query = { page, take: pageSize };
    const thread = useReplies(ticket.number, query);
    const data = thread.data;
    if (isAuthError(thread.error)) throw thread.error;
    const recoveryPage = data && outOfRangePage(data);

    function sent(replayed: boolean) {
        const updated = client.getQueryState(replyQueries.list(ticket.number, query).queryKey);
        const total = updated?.status === "success" && updated.data ? updated.data.total : (data?.total ?? 0) + (replayed ? 0 : 1);
        const next = lastPage(total, pageSize);
        if (next !== page) onPageChange(next);
    }

    return (
        <section id="balasan" className="scroll-mt-4 space-y-3 rounded-md border bg-card p-4">
            <h2 className="font-semibold">Balasan{data ? ` (${formatNumber(data.total)})` : ""}</h2>
            {thread.isPending && <Skeleton className="h-24 w-full" />}
            {thread.isError && (
                <div role="alert" className="space-y-2">
                    <p>Balasan tidak dapat dimuat</p>
                    <Button type="button" variant="outline" disabled={thread.isFetching}
                        onClick={() => void thread.refetch()}>Coba lagi</Button>
                </div>
            )}
            {recoveryPage && !thread.isError && <Button type="button" variant="outline"
                onClick={() => onPageChange(recoveryPage)}>Kembali ke halaman {recoveryPage}</Button>}
            {data && !thread.isError && data.items.length === 0 && !recoveryPage && (
                <div role="status" className="space-y-1">
                    <h3 className="text-sm font-medium">Belum ada balasan</h3>
                    <p className="text-sm text-muted-foreground">Balasan Anda tampil di sini.</p>
                </div>
            )}
            {data && !thread.isError && data.items.length > 0 && (
                <ul className="divide-y">
                    {data.items.map((reply) => (
                        <li className={cn("space-y-2 py-3", reply.kind === "question" && "border-l-4 border-warning pl-3")} key={reply.id}>
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div>
                                    <p className="text-sm font-medium">{reply.sender.name} <span className="font-normal text-muted-foreground">· {senderLabels[reply.sender_role]} · {TICKET_REPLY_KIND_LABELS[reply.kind]}</span></p>
                                    <small className="text-muted-foreground">{ParseDate(reply.created_at)}</small>
                                </div>
                                {!reply.deleted_at && reply.removable && <Button type="button" size="sm" variant="outline"
                                    onClick={(event) => onRemove({ kind: "reply", id: reply.id, label: ParseDate(reply.created_at),
                                        fileNames: reply.attachments.flatMap((file) => !file.deleted_at && file.original_name ? [file.original_name] : []),
                                    }, event.currentTarget)}>
                                    Hapus Balasan
                                </Button>}
                            </div>
                            {reply.deleted_at ? <p className="text-sm text-muted-foreground">Balasan dihapus · {ParseDate(reply.deleted_at)}</p> : (
                                <>
                                    <p className="whitespace-pre-wrap break-words text-sm">{reply.body}</p>
                                    <AttachmentList number={ticket.number} files={reply.attachments} onRemove={onRemove} />
                                </>
                            )}
                        </li>
                    ))}
                </ul>
            )}
            {data && !thread.isError && data.total > pageSize && (
                <nav aria-label="Halaman balasan" className="flex flex-wrap items-center justify-end gap-2">
                    <Button type="button" size="sm" variant="outline" disabled={page <= 1}
                        onClick={() => onPageChange(page - 1)}>Sebelumnya</Button>
                    <span className="text-xs text-muted-foreground">{page} / {lastPage(data.total, pageSize)}</span>
                    <Button type="button" size="sm" variant="outline" disabled={page >= lastPage(data.total, pageSize)}
                        onClick={() => onPageChange(page + 1)}>Berikutnya</Button>
                </nav>
            )}
            {ticket.allowed_actions.includes("reply") && <ReplyComposer number={ticket.number} version={ticket.version} onSent={sent}
                answering={ticket.status === "waiting_requester" && !itViewer}
                primary={!ticket.allowed_actions.some((action) => HEADER_PRIMARY_ACTIONS.includes(action))} />}
        </section>
    );
}
