import type { UseQueryResult } from "@tanstack/react-query";
import { Info, Plus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { ResponseTicketDTO } from "@ticketing/shared/ticket/ticket.schema";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { columnOfCard, isBoardWindowOpen, type CardPlace } from "@/features/ticket/board/board.move";
import { boardLockedText } from "@/features/ticket/board/board.errors";
import type { BoardRead } from "@/features/ticket/board/board.queries";
import { useActionBoard, useBoardCardAdding, useShownBoard } from "@/features/ticket/board/use.board";
import { BoardColumns } from "./board-columns";
import { cardButtonId, cardMenuId } from "./board-card";
import { columnMenuId } from "./board-column";
import { CardDialog } from "./card-dialog";
import { ColumnDialog } from "./column-dialog";
import { DeleteDialog } from "./delete-dialog";
import { MoveCardDialog } from "./move-card-dialog";
import { QuickAdd } from "./quick-add";
import type { BoardDialog } from "./board-dialog";

interface LoadFailedProps { retrying: boolean; onRetry: () => void }

function LoadFailed({ retrying, onRetry }: LoadFailedProps) {
    return (
        <div role="alert" className="grid justify-items-center gap-3 rounded-md border bg-card px-4 py-10 text-center">
            <p className="text-sm font-medium">Papan gagal dimuat.</p>
            <Button type="button" variant="outline" className="max-lg:h-11" disabled={retrying} onClick={onRetry}>Coba lagi</Button>
        </div>
    );
}

interface BoardTabProps {
    ticket: ResponseTicketDTO;
    /** `null` is a refused read; the page shows no tab for it. */
    query: UseQueryResult<BoardRead>;
}

/** The content of the "Papan" tab. The ticket detail owns the query, because its answer also shows the tab. */
export function BoardTab({ ticket, query }: BoardTabProps) {
    const { number } = ticket;
    const actions = useActionBoard(number);
    const [dialog, setDialog] = useState<BoardDialog>();
    const [quickAdd, setQuickAdd] = useState<string>();
    const root = useRef<HTMLDivElement>(null);
    const shown = useShownBoard(number, query.data);
    const { adding } = useBoardCardAdding(number);
    const retry = () => { void query.refetch(); };
    // A card in another column is a new element. The focus follows a moved card there, also back after a failed write.
    const [moved, setMoved] = useState<{ cardId: string; focusId: string }>();
    const movedColumn = moved ? columnOfCard(shown?.board?.columns ?? [], moved.cardId)?.id : undefined;
    useEffect(() => {
        const focused = document.activeElement;
        if (moved && (!focused || focused === document.body)) document.getElementById(moved.focusId)?.focus();
    }, [moved, movedColumn]);
    const moveCard = (cardId: string, place: CardPlace, focusId: string) => {
        setMoved({ cardId, focusId });
        actions.moveCard.mutate({ cardId, body: { column_id: place.columnId, position: place.position } });
    };

    if (!shown) {
        if (query.isError) return <LoadFailed retrying={query.isFetching} onRetry={retry} />;
        return (
            <div aria-busy="true" aria-label="Memuat papan" className="flex gap-3">
                {[0, 1, 2].map((index) => <Skeleton key={index} className="h-48 w-[85vw] shrink-0 md:w-72" />)}
            </div>
        );
    }

    const { board, can_edit: editable } = shown;
    const lockedText = boardLockedText(query.data?.editRefused);
    // A delete confirmation has no draft, so it closes when the board turns read only (DS-O03).
    if (!editable && (dialog?.kind === "delete-column" || dialog?.kind === "delete-card")) setDialog(undefined);
    const open = (next: BoardDialog) => {
        // The quick add stays while its create is pending.
        if (!adding) setQuickAdd(undefined);
        setDialog(next);
    };
    // A late answer of one dialog never closes a dialog that opened after it.
    const close = () => setDialog((current) => (current === dialog ? undefined : current));
    const focusOnClose = (id: string) => (event: Event) => {
        event.preventDefault();
        // After a delete the card or column is gone, so the board takes the focus.
        (document.getElementById(id) ?? root.current)?.focus();
    };

    return (
        <div ref={root} tabIndex={-1} data-testid="board" className="min-w-0 space-y-4 outline-none">
            {query.isError && <LoadFailed retrying={query.isFetching} onRetry={retry} />}
            {!board ? (
                <div className="grid justify-items-center gap-3 rounded-md border bg-card px-4 py-10 text-center">
                    <p className="text-sm font-medium">Belum ada papan untuk tiket ini.</p>
                    {editable && (
                        <Button type="button" variant="outline" className="max-lg:h-11" disabled={actions.create.isPending}
                            onClick={() => actions.create.mutate()}>Buat papan</Button>
                    )}
                </div>
            ) : (
                <>
                    {!editable && !isBoardWindowOpen(ticket) && (
                        <Alert role="status" className="border-info/25 bg-info/10 text-info">
                            <Info aria-hidden="true" />
                            <AlertDescription className="text-foreground">Papan hanya bisa dibaca karena tiket tidak aktif.</AlertDescription>
                        </Alert>
                    )}
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0 flex-1 space-y-1.5 md:max-w-sm">
                            <p className="text-sm font-medium tabular-nums">{board.progress.done} dari {board.progress.total} kartu selesai</p>
                            <Progress aria-label="Progres papan"
                                value={board.progress.total === 0 ? 0 : (board.progress.done / board.progress.total) * 100} />
                        </div>
                        {editable && (
                            <Button type="button" variant="outline" className="max-lg:h-11" onClick={() => open({ kind: "add-column" })}>
                                <Plus aria-hidden="true" />Kolom
                            </Button>
                        )}
                    </div>
                    <BoardColumns columns={board.columns} editable={editable}
                        onMoveCard={(cardId, place) => moveCard(cardId, place, cardButtonId(cardId))}
                        onMoveColumn={(columnId, position) => actions.moveColumn.mutate({ columnId, position })}
                        onColumnAction={(action, column) => {
                            if (action === "rename") open({ kind: "rename-column", column });
                            else if (action === "delete") open({ kind: "delete-column", column });
                            else if (action === "mark-done") actions.markDone.mutate({ columnId: column.id });
                            else actions.moveColumn.mutate({ columnId: column.id, position: column.position + (action === "left" ? -1 : 1) });
                        }}
                        onCardAction={(action, card) => {
                            if (action === "move") open({ kind: "move-card", card });
                            else if (action === "delete") open({ kind: "delete-card", card });
                            else open({ kind: "card", card, editable, returnId: action === "edit" ? cardMenuId(card.id) : cardButtonId(card.id) });
                        }}
                        footer={(columnId) => (
                            <QuickAdd number={number} columnId={columnId} open={quickAdd === columnId}
                                onOpen={() => setQuickAdd(columnId)} onClose={() => setQuickAdd(undefined)} />
                        )} />
                </>
            )}
            {(dialog?.kind === "add-column" || dialog?.kind === "rename-column") && (
                <ColumnDialog number={number} column={dialog.kind === "rename-column" ? dialog.column : undefined} readOnly={!editable}
                    lockedText={lockedText} onClose={close}
                    onCloseAutoFocus={dialog.kind === "rename-column" ? focusOnClose(columnMenuId(dialog.column.id)) : () => undefined} />
            )}
            {dialog?.kind === "card" && (
                <CardDialog ticket={ticket} card={dialog.card} editable={dialog.editable} locked={dialog.editable && !editable} lockedText={lockedText} onClose={close}
                    onCloseAutoFocus={focusOnClose(dialog.returnId)} />
            )}
            {dialog?.kind === "delete-column" && (
                <DeleteDialog title={`Hapus kolom ${dialog.column.name}?`} description="Kolom yang kosong dihapus permanen."
                    onDelete={() => actions.deleteColumn.mutateAsync({ columnId: dialog.column.id })} onClose={close}
                    onCloseAutoFocus={focusOnClose(columnMenuId(dialog.column.id))} />
            )}
            {dialog?.kind === "delete-card" && (
                <DeleteDialog title={`Hapus kartu ${dialog.card.title}?`} description="Kartu dihapus permanen."
                    onDelete={() => actions.deleteCard.mutateAsync({ cardId: dialog.card.id })} onClose={close}
                    onCloseAutoFocus={focusOnClose(cardMenuId(dialog.card.id))} />
            )}
            {dialog?.kind === "move-card" && board && (
                <MoveCardDialog card={dialog.card} columns={board.columns} readOnly={!editable} lockedText={lockedText} onClose={close}
                    onCloseAutoFocus={focusOnClose(cardMenuId(dialog.card.id))}
                    onMove={(body) => moveCard(dialog.card.id, { columnId: body.column_id, position: body.position }, cardMenuId(dialog.card.id))} />
            )}
        </div>
    );
}
