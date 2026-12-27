import { zodResolver } from "@hookform/resolvers/zod";
import { useRef, type ReactNode } from "react";
import { useForm } from "react-hook-form";
import { TICKET_BOARD_ERROR, type ResponseTicketBoardCardDTO } from "@ticketing/shared/ticket/board/board.schema";
import type { ResponseTicketDTO } from "@ticketing/shared/ticket/ticket.schema";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useDiscardGuard } from "@/components/ui/dialog/use-discard-guard";
import { DatePickerForm } from "@/components/ui/form/date-picker";
import { InputForm } from "@/components/ui/form/input";
import { Form } from "@/components/ui/form/main";
import { SelectForm } from "@/components/ui/form/select";
import { TextareaForm } from "@/components/ui/form/text.area";
import { ApiClientError, apiErrorCode } from "@/lib/api";
import { ParseDate } from "@/lib/utils";
import { handleApiFormError } from "@/lib/utils/error";
import { assigneeOptions, CardFormSchema, toCardFormValues, toCardUpdateRequest, type CardFormValues } from "@/features/ticket/board/board-form.schema";
import { BOARD_ASSIGNEE_INVALID_TEXT, BOARD_SAVE_FAILED_TEXT } from "@/features/ticket/board/board.errors";
import { useFormBoardCard } from "@/features/ticket/board/use.board";
import { formatCardDate } from "./board-card";

/** Above this number of people the picker gets a search box (DS-O02). */
const SEARCH_ABOVE = 12;

interface CardDialogProps {
    ticket: ResponseTicketDTO;
    card: ResponseTicketBoardCardDTO;
    /** The board turned read only while an edit was open: the draft stays, the save is blocked. */
    locked: boolean;
    /** The reason that shows while `locked` is true. */
    lockedText: string;
    onClose: () => void;
    onCloseAutoFocus: (event: Event) => void;
}

interface CardMetaProps { card: ResponseTicketBoardCardDTO }

const CardMeta = ({ card }: CardMetaProps) => (
    <p className="text-xs leading-relaxed text-muted-foreground">
        Dibuat {card.created_by.name} · {ParseDate(card.created_at)}<br />
        Diperbarui {card.updated_by.name} · {ParseDate(card.updated_at)}
    </p>
);

interface FactProps { label: string; children: ReactNode }

const Fact = ({ label, children }: FactProps) => (
    <div><dt className="text-xs font-semibold text-muted-foreground">{label}</dt><dd className="whitespace-pre-wrap wrap-anywhere text-sm">{children}</dd></div>
);

/** A reader sees the same fields as plain text, with no footer action (DS-O03). */
function CardView({ card, onClose, onCloseAutoFocus }: CardDialogProps) {
    return (
        <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
            <DialogContent fullScreenBelowSm className="sm:max-w-lg" onCloseAutoFocus={onCloseAutoFocus}>
                <DialogHeader>
                    <DialogTitle>Detail kartu</DialogTitle>
                    <DialogDescription className="sr-only">Isi kartu papan tiket ini.</DialogDescription>
                </DialogHeader>
                <div className="grid content-start gap-4">
                    <dl className="grid gap-3">
                        <Fact label="Judul">{card.title}</Fact>
                        <Fact label="Catatan">{card.notes || "–"}</Fact>
                        <Fact label="Target">{card.target_date ? formatCardDate(card.target_date) : "–"}</Fact>
                        <Fact label="Pelaksana">
                            {card.assignee ? `${card.assignee.name}${card.assignee.is_member ? "" : " (bukan anggota tiket lagi)"}` : "–"}
                        </Fact>
                    </dl>
                    <CardMeta card={card} />
                </div>
            </DialogContent>
        </Dialog>
    );
}

function CardEdit({ ticket, card, locked, lockedText, onClose, onCloseAutoFocus }: CardDialogProps) {
    const { update } = useFormBoardCard(ticket.number);
    const form = useForm<CardFormValues>({ resolver: zodResolver(CardFormSchema), defaultValues: toCardFormValues(card) });
    const submitting = useRef(false);
    const { errors, isSubmitting: busy, isDirty } = form.formState;
    const discard = useDiscardGuard({ dirty: isDirty, busy, onClose });
    const options = assigneeOptions(ticket.assignee, ticket.helpers, card.assignee);
    const problem = locked ? lockedText : errors.root?.message;

    async function submit(values: CardFormValues) {
        if (submitting.current || locked) return;
        const body = toCardUpdateRequest(values, card);
        if (!body) return onClose();
        submitting.current = true;
        form.clearErrors("root");
        try {
            await update.mutateAsync({ cardId: card.id, body });
            onClose();
        } catch (error) {
            if (apiErrorCode(error) === TICKET_BOARD_ERROR.BOARD_CARD_ASSIGNEE_INVALID) {
                form.setError("assignee_id", { message: BOARD_ASSIGNEE_INVALID_TEXT });
            } else if (error instanceof ApiClientError && (error.status === 404 || error.status === 409)) {
                // The card is gone or the board is read only: the hook toasts and the board reloads.
                onClose();
            } else if (!handleApiFormError(error, form.setError)) {
                form.setError("root", { message: BOARD_SAVE_FAILED_TEXT });
            }
        } finally {
            submitting.current = false;
        }
    }

    return (
        <Dialog open onOpenChange={discard.onOpenChange}>
            <DialogContent fullScreenBelowSm className="sm:max-w-lg" showCloseButton={!busy}
                onInteractOutside={discard.onInteractOutside} onCloseAutoFocus={onCloseAutoFocus}>
                <DialogHeader>
                    <DialogTitle>Ubah kartu</DialogTitle>
                    <DialogDescription className="sr-only">Ubah judul, catatan, target, dan pelaksana kartu.</DialogDescription>
                </DialogHeader>
                <Form methods={form} noValidate className="grid gap-4 max-sm:flex max-sm:flex-1 max-sm:flex-col" onSubmit={form.handleSubmit(submit)}>
                    {problem && <Alert variant="destructive"><AlertDescription>{problem}</AlertDescription></Alert>}
                    <InputForm control={form.control} name="title" label="Judul" required maxLength={120} autoComplete="off"
                        readOnly={busy} className="max-lg:h-11" />
                    <TextareaForm control={form.control} name="notes" label="Catatan" maxLength={2000} readOnly={busy} error={errors.notes} />
                                        <DatePickerForm control={form.control} name="target_date" label="Target" clearable disabled={busy}
                        error={errors.target_date} className="max-lg:[&_button]:min-h-11" />
                    <SelectForm name="assignee_id" control={form.control} label="Pelaksana" options={options} disabled={busy}
                        canSearching={options.length > SEARCH_ABOVE} error={errors.assignee_id} className="max-lg:[&_button]:h-11" />
                    <CardMeta card={card} />
                    <DialogFooter>
                        <Button type="button" variant="outline" className="max-lg:h-11" disabled={busy} onClick={discard.onCancel}>Batal</Button>
                        <Button type="submit" variant="success" className="max-lg:h-11" disabled={busy || locked}>{busy ? "Menyimpan..." : "Simpan"}</Button>
                    </DialogFooter>
                </Form>
            </DialogContent>
            {discard.confirm}
        </Dialog>
    );
}

type CardDialogModeProps = CardDialogProps & { editable: boolean };

export function CardDialog({ editable, ...props }: CardDialogModeProps) {
    return editable ? <CardEdit {...props} /> : <CardView {...props} />;
}
