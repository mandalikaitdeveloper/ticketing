import { useRef, useState } from "react";
import { useSetAtom } from "jotai";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ApiClientError } from "@/lib/api";
import { errorAtom } from "@/shared/store";
import type { AssignmentDialogProps } from "../../components/assignment/dialog-feedback";

/**
 * Confirmation dialog of a work action that takes only the version (DS-M03). `conflictText` turns a 409 with its own
 * code into a toast text; any other 409 was already toasted by the hook, so the dialog only closes.
 */
export function WorkConfirmDialog({ question, ticketTitle, description, confirmLabel, busyLabel, failedText, pending, run, conflictText,
    onClose, onCloseAutoFocus, onMissing }: AssignmentDialogProps & {
    question: string;
    ticketTitle: string;
    description: string;
    confirmLabel: string;
    busyLabel: string;
    failedText: string;
    pending: boolean;
    run: () => Promise<unknown>;
    conflictText?: (error: unknown) => string | undefined;
}) {
    const showError = useSetAtom(errorAtom);
    const submitting = useRef(false);
    const [failed, setFailed] = useState(false);

    async function handleConfirm() {
        if (submitting.current) return;
        submitting.current = true;
        setFailed(false);
        try {
            await run();
            onClose();
        } catch (error) {
            const text = conflictText?.(error);
            if (text) {
                showError({ message: text });
                onClose();
            } else if (error instanceof ApiClientError && [403, 404, 409].includes(error.status)) {
                onClose();
                if (error.status === 404) onMissing?.();
            } else setFailed(true);
        } finally {
            submitting.current = false;
        }
    }

    return (
        <Dialog open onOpenChange={(open) => { if (!open && !pending) onClose(); }}>
            <DialogContent className="sm:max-w-md" showCloseButton={!pending} onCloseAutoFocus={onCloseAutoFocus}>
                <DialogHeader>
                    <DialogTitle>{question}</DialogTitle>
                    <DialogDescription className="break-words">{ticketTitle}</DialogDescription>
                </DialogHeader>
                <p className="text-sm text-muted-foreground">{description}</p>
                {failed && <p role="alert" className="text-sm text-destructive">{failedText}</p>}
                <DialogFooter>
                    <Button type="button" variant="outline" disabled={pending} onClick={onClose}>Batal</Button>
                    <Button type="button" autoFocus disabled={pending} onClick={() => void handleConfirm()}>{pending ? busyLabel : confirmLabel}</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
