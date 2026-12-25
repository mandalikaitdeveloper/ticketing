import { zodResolver } from "@hookform/resolvers/zod";
import { Plus } from "lucide-react";
import { useEffect, useRef } from "react";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Form } from "@/components/ui/form/main";
import { InputForm } from "@/components/ui/form/input";
import { ApiClientError } from "@/lib/api";
import { handleApiFormError } from "@/lib/utils/error";
import { BOARD_SAVE_FAILED_TEXT } from "@/features/ticket/board/board.errors";
import { QuickAddFormSchema, toCardCreateRequest, type QuickAddFormValues } from "@/features/ticket/board/board-form.schema";
import { useBoardCardAdding, useFormBoardCard } from "@/features/ticket/board/use.board";

interface QuickAddFormProps {
    number: number;
    columnId: string;
    onClose: () => void;
}

function QuickAddForm({ number, columnId, onClose }: QuickAddFormProps) {
    const { add } = useFormBoardCard(number);
    const { adding, isAdding } = useBoardCardAdding(number);
    const form = useForm<QuickAddFormValues>({ resolver: zodResolver(QuickAddFormSchema), defaultValues: { card_title: "" } });
    const submitting = useRef(false);
    const { setFocus } = form;
    useEffect(() => { setFocus("card_title"); }, [setFocus]);
    // A form that closed during its create could be opened again and send the same card twice.
    const close = () => { if (!submitting.current && !isAdding()) onClose(); };

    async function submit(values: QuickAddFormValues) {
        if (submitting.current || isAdding()) return;
        submitting.current = true;
        try {
            await add.mutateAsync(toCardCreateRequest(values, columnId));
            // The input stays open for the next card (ui.md → + Kartu). `resetField` keeps the input registered for the focus.
            form.resetField("card_title");
            setFocus("card_title");
        } catch (error) {
            // Other failures show as a toast of the hook; the typed title stays.
            const mapped = handleApiFormError(error, form.setError, { mapPath: () => "card_title" });
            if (!mapped && error instanceof ApiClientError && error.status === 422) {
                form.setError("card_title", { message: BOARD_SAVE_FAILED_TEXT });
            }
        } finally {
            submitting.current = false;
        }
    }

    return (
        // Escape closes the form from the input and from its buttons.
        <div onKeyDown={(event) => { if (event.key === "Escape") close(); }}>
            <Form methods={form} noValidate className="space-y-2 rounded-md border bg-card p-2" onSubmit={form.handleSubmit(submit)}>
                <InputForm control={form.control} name="card_title" label="Judul kartu" maxLength={120} autoComplete="off"
                    readOnly={adding} className="max-lg:h-11" />
                <div className="flex gap-2">
                    <Button type="submit" variant="outline" size="sm" className="max-lg:h-11" disabled={adding}>Tambah</Button>
                    <Button type="button" variant="ghost" size="sm" className="max-lg:h-11" disabled={adding} onClick={close}>Batal</Button>
                </div>
            </Form>
        </div>
    );
}

interface QuickAddProps extends QuickAddFormProps {
    open: boolean;
    onOpen: () => void;
}

/** "+ Kartu" at the bottom of a column: one inline input, open in one column at a time. */
export function QuickAdd({ number, columnId, open, onOpen, onClose }: QuickAddProps) {
    const { adding } = useBoardCardAdding(number);
    const trigger = useRef<HTMLButtonElement>(null);
    // Only a close by the person returns the focus, not a form that another column or a dialog replaced.
    const closed = useRef(false);
    useEffect(() => {
        if (open || !closed.current) return;
        closed.current = false;
        trigger.current?.focus();
    }, [open]);

    if (open) return <QuickAddForm number={number} columnId={columnId} onClose={() => { closed.current = true; onClose(); }} />;
    return (
        <Button ref={trigger} type="button" variant="ghost" size="sm" className="w-full justify-start text-primary max-lg:h-11"
            disabled={adding} onClick={onOpen}>
            <Plus aria-hidden="true" />Kartu
        </Button>
    );
}
