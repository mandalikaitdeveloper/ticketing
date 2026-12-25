import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import type {
    RequestTicketBoardCardMoveDTO, ResponseTicketBoardCardDTO, ResponseTicketBoardColumnDTO,
} from "@ticketing/shared/ticket/board/board.schema";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Form } from "@/components/ui/form/main";
import { RadioGroupForm } from "@/components/ui/form/radio-group";
import { SelectForm } from "@/components/ui/form/select";
import { MoveFormSchema, toCardMoveRequest, type MoveFormValues } from "../board-form.schema";
import { columnOfCard } from "../board.move";

const POSITIONS = [{ value: "top", label: "Paling atas" }, { value: "bottom", label: "Paling bawah" }] as const;

/** The keyboard and phone path of a card move (ui.md → Dialog Pindahkan kartu). */
export function MoveCardDialog({ card, columns, onMove, onClose, onCloseAutoFocus }: {
    card: ResponseTicketBoardCardDTO;
    columns: ResponseTicketBoardColumnDTO[];
    onMove: (body: RequestTicketBoardCardMoveDTO) => void;
    onClose: () => void;
    onCloseAutoFocus: (event: Event) => void;
}) {
    const form = useForm<MoveFormValues>({
        resolver: zodResolver(MoveFormSchema),
        defaultValues: { column_id: columnOfCard(columns, card.id)?.id ?? "", position: "top" },
    });

    function submit(values: MoveFormValues) {
        onMove(toCardMoveRequest(values, columns, card.id));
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
                    <SelectForm name="column_id" control={form.control} label="Kolom" className="max-lg:[&_button]:h-11"
                        options={columns.map((column) => ({ value: column.id, label: column.name }))} />
                    <RadioGroupForm name="position" control={form.control} label="Posisi" options={POSITIONS} />
                    <DialogFooter>
                        <Button type="button" variant="outline" className="max-lg:h-11" onClick={onClose}>Batal</Button>
                        <Button type="submit" className="max-lg:h-11">Pindahkan</Button>
                    </DialogFooter>
                </Form>
            </DialogContent>
        </Dialog>
    );
}
