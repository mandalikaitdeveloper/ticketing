import { zodResolver } from "@hookform/resolvers/zod";
import { Plus } from "lucide-react";
import { useEffect, useRef } from "react";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Form } from "@/components/ui/form/main";
import { InputForm } from "@/components/ui/form/input";
import { ApiClientError } from "@/lib/api";
import { handleApiFormError } from "@/lib/utils/error";
import { BOARD_SAVE_FAILED_TEXT } from "../board.errors";
import { QuickAddFormSchema, toCardCreateRequest, type QuickAddFormValues } from "../board-form.schema";
import { useFormBoardCard } from "../use.board";

function QuickAddForm({ number, columnId, onClose }: { number: number; columnId: string; onClose: () => void }) {
    const { add } = useFormBoardCard(number);
    const form = useForm<QuickAddFormValues>({ resolver: zodResolver(QuickAddFormSchema), defaultValues: { card_title: "" } });
    const submitting = useRef(false);
    const { setFocus } = form;
    useEffect(() => { setFocus("card_title"); }, [setFocus]);

    async function submit(values: QuickAddFormValues) {
        if (submitting.current) return;
        submitting.current = true;
        try {
            await add.mutateAsync(toCardCreateRequest(values, columnId));
            // The input stays open for the next card (ui.md → + Kartu).
            form.reset();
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
        <Form methods={form} noValidate className="space-y-2 rounded-md border bg-card p-2" onSubmit={form.handleSubmit(submit)}>
            <InputForm control={form.control} name="card_title" label="Judul kartu" maxLength={120} autoComplete="off"
                readOnly={add.isPending} className="max-lg:h-11"
                onKeyDown={(event) => { if (event.key === "Escape") onClose(); }} />
            <div className="flex gap-2">
                <Button type="submit" variant="outline" size="sm" className="max-lg:h-11" disabled={add.isPending}>Tambah</Button>
                <Button type="button" variant="ghost" size="sm" className="max-lg:h-11" onClick={onClose}>Batal</Button>
            </div>
        </Form>
    );
}

/** "+ Kartu" at the bottom of a column: one inline input, open in one column at a time. */
export function QuickAdd({ number, columnId, open, onOpen, onClose }: {
    number: number; columnId: string; open: boolean; onOpen: () => void; onClose: () => void;
}) {
    if (open) return <QuickAddForm number={number} columnId={columnId} onClose={onClose} />;
    return (
        <Button type="button" variant="ghost" size="sm" className="w-full justify-start text-primary max-lg:h-11" onClick={onOpen}>
            <Plus aria-hidden="true" />Kartu
        </Button>
    );
}
