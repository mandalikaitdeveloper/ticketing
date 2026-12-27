import { zodResolver } from "@hookform/resolvers/zod";
import { useRef } from "react";
import { useForm } from "react-hook-form";
import {
    RequestTicketBoardColumnNameSchema, TICKET_BOARD_ERROR, type RequestTicketBoardColumnNameDTO, type ResponseTicketBoardColumnDTO,
} from "@ticketing/shared/ticket/board/board.schema";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useDiscardGuard } from "@/components/ui/dialog/use-discard-guard";
import { InputForm } from "@/components/ui/form/input";
import { Form } from "@/components/ui/form/main";
import { ApiClientError, apiErrorCode } from "@/lib/api";
import { handleApiFormError } from "@/lib/utils/error";
import { BOARD_COLUMN_LIMIT_TEXT, BOARD_COLUMN_NAME_TAKEN_TEXT, BOARD_READ_ONLY_TEXT, BOARD_SAVE_FAILED_TEXT } from "@/features/ticket/board/board.errors";
import { useFormBoardColumn } from "@/features/ticket/board/use.board";

interface ColumnDialogProps {
    number: number;
    column?: ResponseTicketBoardColumnDTO;
    /** The board turned read only while the dialog was open. */
    readOnly: boolean;
    /** The reason that shows while `readOnly` is true. */
    lockedText: string;
    onClose: () => void;
    onCloseAutoFocus: (event: Event) => void;
}

/** Add a column, or rename `column`. */
export function ColumnDialog({ number, column, readOnly, lockedText, onClose, onCloseAutoFocus }: ColumnDialogProps) {
    const { add, rename } = useFormBoardColumn(number);
    const form = useForm<RequestTicketBoardColumnNameDTO>({
        resolver: zodResolver(RequestTicketBoardColumnNameSchema), defaultValues: { name: column?.name ?? "" },
    });
    const submitting = useRef(false);
    const busy = form.formState.isSubmitting;
    const discard = useDiscardGuard({ dirty: form.formState.isDirty, busy, onClose });

    async function submit(body: RequestTicketBoardColumnNameDTO) {
        if (submitting.current || readOnly) return;
        if (column && body.name === column.name) return onClose();
        submitting.current = true;
        form.clearErrors("root");
        try {
            if (column) await rename.mutateAsync({ columnId: column.id, body });
            else await add.mutateAsync(body);
            onClose();
        } catch (error) {
            const code = apiErrorCode(error);
            if (code === TICKET_BOARD_ERROR.BOARD_COLUMN_NAME_TAKEN) form.setError("name", { message: BOARD_COLUMN_NAME_TAKEN_TEXT });
            else if (code === TICKET_BOARD_ERROR.BOARD_COLUMN_LIMIT) form.setError("root", { message: BOARD_COLUMN_LIMIT_TEXT });
            else if (code === TICKET_BOARD_ERROR.BOARD_READ_ONLY) form.setError("root", { message: BOARD_READ_ONLY_TEXT });
            // The column is gone: the hook toasts and the board reloads.
            else if (error instanceof ApiClientError && error.status === 404) onClose();
            else if (!handleApiFormError(error, form.setError) && error instanceof ApiClientError && error.status === 422) {
                // The hook sends no toast for a 422, so the dialog must show it.
                form.setError("root", { message: BOARD_SAVE_FAILED_TEXT });
            }
        } finally {
            submitting.current = false;
        }
    }

    const title = column ? "Ubah nama kolom" : "Tambah kolom";
    const problem = readOnly ? lockedText : form.formState.errors.root?.message;
    return (
        <Dialog open onOpenChange={discard.onOpenChange}>
            <DialogContent fullScreenBelowSm className="sm:max-w-lg" showCloseButton={!busy}
                onInteractOutside={discard.onInteractOutside} onCloseAutoFocus={onCloseAutoFocus}>
                <DialogHeader>
                    <DialogTitle>{title}</DialogTitle>
                    <DialogDescription className="sr-only">{title} pada papan tiket ini.</DialogDescription>
                </DialogHeader>
                <Form methods={form} noValidate className="grid gap-4 max-sm:flex max-sm:flex-1 max-sm:flex-col" onSubmit={form.handleSubmit(submit)}>
                    {problem && <Alert variant="destructive"><AlertDescription>{problem}</AlertDescription></Alert>}
                    <InputForm control={form.control} name="name" label="Nama kolom" required maxLength={40} autoComplete="off"
                        readOnly={busy} className="max-lg:h-11" />
                    <DialogFooter>
                        <Button type="button" variant="outline" className="max-lg:h-11" disabled={busy} onClick={discard.onCancel}>Batal</Button>
                        <Button type="submit" variant={column ? "success" : "default"} className="max-lg:h-11" disabled={busy || readOnly}>
                            {column ? (busy ? "Menyimpan..." : "Simpan") : (busy ? "Menambahkan..." : "Tambah")}
                        </Button>
                    </DialogFooter>
                </Form>
            </DialogContent>
            {discard.confirm}
        </Dialog>
    );
}
