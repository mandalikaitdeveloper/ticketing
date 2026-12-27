import { zodResolver } from "@hookform/resolvers/zod";
import { useRef } from "react";
import { useForm } from "react-hook-form";
import type {
    RequestTicketBoardCardMoveDTO, ResponseTicketBoardCardDTO, ResponseTicketBoardColumnDTO,
} from "@ticketing/shared/ticket/board/board.schema";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Form } from "@/components/ui/form/main";
import { RadioGroupForm } from "@/components/ui/form/radio-group";
import { SelectForm } from "@/components/ui/form/select";
import { MoveFormSchema, toCardMoveRequest, type MoveFormValues } from "@/features/ticket/board/board-form.schema";
import { columnOfCard } from "@/features/ticket/board/board.move";

const POSITIONS = [{ value: "top", label: "Paling atas" }, { value: "bottom", label: "Paling bawah" }] as const;

interface MoveCardDialogProps {
    card: ResponseTicketBoardCardDTO;
    columns: ResponseTicketBoardColumnDTO[];
    /** The board turned read only while the dialog was open. */
    readOnly: boolean;
    /** The reason that shows while `readOnly` is true. */
    lockedText: string;
    onMove: (body: RequestTicketBoardCardMoveDTO) => void;
    onClose: () => void;
    onCloseAutoFocus: (event: Event) => void;
}

/** The keyboard and phone path of a card move (ui.md → Dialog Pindahkan kartu). */
export function MoveCardDialog({ card, columns, readOnly, lockedText, onMove, onClose, onCloseAutoFocus }: MoveCardDialogProps) {
    const form = useForm<MoveFormValues>({
        resolver: zodResolver(MoveFormSchema),
        defaultValues: { column_id: columnOfCard(columns, card.id)?.id ?? "", position: "top" },
    });
    // The validation is async, so two quick submits both reach `submit`.
    const sent = useRef(false);

    function submit(values: MoveFormValues) {
        if (readOnly || sent.current) return;
        if (!columns.some((column) => column.id === values.column_id)) {
            form.setError("column_id", { message: "Kolom ini sudah tidak ada. Pilih kolom lain." });
            return;
        }
        sent.current = true;
        onMove(toCardMoveRequest(values));
        onClose();
    }

    return (
        <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
            <DialogContent fullScreenBelowSm className="sm:max-w-lg" onCloseAutoFocus={onCloseAutoFocus}>
                <DialogHeader>
                    <DialogTitle>Pindahkan kartu</DialogTitle>
                    <DialogDescription className="wrap-anywhere">{card.title}</DialogDescription>
                </DialogHeader>
                <Form methods={form} noValidate className="grid gap-4 max-sm:flex max-sm:flex-1 max-sm:flex-col" onSubmit={form.handleSubmit(submit)}>
                    {readOnly && <Alert variant="destructive"><AlertDescription>{lockedText}</AlertDescription></Alert>}
                    <SelectForm name="column_id" control={form.control} label="Kolom" className="max-lg:[&_button]:h-11"
                        error={form.formState.errors.column_id}
                        options={columns.map((column) => ({ value: column.id, label: column.name }))} />
                    <RadioGroupForm name="position" control={form.control} label="Posisi" options={POSITIONS} />
                    <DialogFooter>
                        <Button type="button" variant="outline" className="max-lg:h-11" onClick={onClose}>Batal</Button>
                        <Button type="submit" className="max-lg:h-11" disabled={readOnly || form.formState.isSubmitting}>Pindahkan</Button>
                    </DialogFooter>
                </Form>
            </DialogContent>
        </Dialog>
    );
}
