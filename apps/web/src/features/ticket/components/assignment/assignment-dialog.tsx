import { zodResolver } from "@hookform/resolvers/zod";
import { useSetAtom } from "jotai";
import { useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { TICKET_PRIORITY, TicketPriorityEnumSchema, type TicketTypeDTO } from "@ticketing/shared/enums";
import type { ResponseTicketAssignmentItemDTO } from "@ticketing/shared/ticket/ticket.schema";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DatePickerForm } from "@/components/ui/form/date-picker";
import { Form } from "@/components/ui/form/main";
import { RadioGroupForm } from "@/components/ui/form/radio-group";
import { SelectForm } from "@/components/ui/form/select";
import { TimeFieldForm } from "@/components/ui/form/time-field";
import { useStaffOptions } from "@/features/department/person/use.person";
import { ApiClientError } from "@/lib/api";
import { isAuthError } from "@/lib/list-page";
import { personLabels } from "@/lib/person-label";
import { toWibFields } from "@/lib/wib-datetime";
import { notificationAtom } from "@/shared/store";
import { assignmentFieldsSchema, changedTarget, type AssignmentFields } from "../../assignment-form.schema";
import { TICKET_PRIORITY_LABELS, ticketNumber } from "../../ticket.labels";
import { useFormTicketAssign, useFormTicketChangePriority, useFormTicketReassign, useTicketTargetSuggestion } from "../../use.ticket";
import { assignmentFormError, type AssignmentDialogProps } from "./dialog-feedback";

type TargetAction = "assign" | "reassign" | "change_priority";
type TargetTicket = Pick<ResponseTicketAssignmentItemDTO, "number" | "title" | "assignee" | "priority" | "type" | "target_at" | "version" | "allowed_actions">;
const copy = {
    assign: { title: "Tugaskan Tiket", confirm: "Tugaskan", busy: "Menugaskan..." },
    reassign: { title: "Alihkan Tiket", confirm: "Alihkan", busy: "Mengalihkan..." },
    change_priority: { title: "Ubah Prioritas dan Target", confirm: "Simpan", busy: "Menyimpan..." },
} as const;
const priorityOptions = TICKET_PRIORITY.map((value) => ({ value, label: TICKET_PRIORITY_LABELS[value] }));
// The types without a target proposal: the IT Admin types the target (assignment BR8, ticket BR40).
const manualTargetHelp: Partial<Record<TicketTypeDTO, string>> = {
    project: "Tiket proyek tidak punya usulan. Isi target sendiri.",
    procurement: "Tiket pengadaan tidak punya usulan. Isi target sendiri.",
};

export function AssignmentDialog({ action, ticket, onClose, onCloseAutoFocus, onMissing }: AssignmentDialogProps & {
    action: TargetAction;
    ticket: TargetTicket;
}) {
    const needsStaff = action !== "change_priority";
    const targetLocked = action !== "assign" && !ticket.allowed_actions.includes("change_target");
    const initial = toWibFields(ticket.target_at);
    const previous = { target_date: initial.date, target_time: initial.time };
    const form = useForm<AssignmentFields>({
        resolver: zodResolver(assignmentFieldsSchema({ needsStaff, requiresTarget: action === "assign" })),
        defaultValues: { priority: ticket.priority ?? undefined, ...previous },
    });
    const staff = useStaffOptions(needsStaff);
    const staffLabels = personLabels(staff.data?.items ?? []);
    const staffOptions = (staff.data?.items ?? []).filter((person) => person.id !== ticket.assignee?.id)
        .map((person) => ({ value: person.id, label: `${staffLabels.get(person.id) ?? person.name} (${person.open_tickets} tiket terbuka)` }));
    const assign = useFormTicketAssign(ticket.number);
    const reassign = useFormTicketReassign(ticket.number);
    const changePriority = useFormTicketChangePriority(ticket.number);
    const suggest = useTicketTargetSuggestion(ticket.number);
    const notify = useSetAtom(notificationAtom);
    const submitting = useRef(false);
    const proposalSequence = useRef(0);
    const [proposing, setProposing] = useState(false);
    const [proposalIssue, setProposalIssue] = useState(false);
    const [authError, setAuthError] = useState<unknown>();
    const busy = form.formState.isSubmitting || assign.isPending || reassign.isPending || changePriority.isPending;
    const { title, confirm, busy: busyLabel } = copy[action];

    if (needsStaff && isAuthError(staff.error)) throw staff.error;
    if (authError) throw authError;

    function keepManualTarget() {
        proposalSequence.current += 1;
        setProposalIssue(false);
        setProposing(false);
        form.clearErrors(["target_date", "target_time"]);
    }

    async function propose(value: string) {
        const priority = TicketPriorityEnumSchema.safeParse(value);
        if (targetLocked || !priority.success) return;
        const sequence = ++proposalSequence.current;
        setProposalIssue(false);
        setProposing(true);
        try {
            const proposal = await suggest(priority.data);
            if (sequence !== proposalSequence.current || !proposal.suggested_at) return;
            const next = toWibFields(proposal.suggested_at);
            form.setValue("target_date", next.date);
            form.setValue("target_time", next.time);
            form.clearErrors(["target_date", "target_time"]);
        } catch (error) {
            if (sequence !== proposalSequence.current) return;
            if (isAuthError(error)) setAuthError(error);
            else if (error instanceof ApiClientError && error.status === 404) {
                onClose();
                onMissing?.();
            } else setProposalIssue(true);
        } finally {
            if (sequence === proposalSequence.current) setProposing(false);
        }
    }

    async function submit(values: AssignmentFields) {
        if (submitting.current || proposing || (needsStaff && (staff.isError || !values.assignee_id))) return;
        form.clearErrors("root");
        if (needsStaff && !staffOptions.some(({ value }) => value === values.assignee_id)) {
            form.setError("assignee_id", { message: "Pilih staf IT yang tersedia." });
            return;
        }
        const { target_at, error, field } = changedTarget(values, previous, targetLocked);
        if (error || (action === "assign" && !target_at)) {
            form.setError(field ?? "target_date", { message: error ?? "Target wajib diisi." });
            return;
        }
        const changes = {
            ...(values.priority !== ticket.priority && { priority: values.priority }),
            ...(target_at && { target_at }),
        };
        submitting.current = true;
        try {
            if (action === "assign" && values.assignee_id && target_at) {
                await assign.mutateAsync({ assignee_id: values.assignee_id, priority: values.priority, target_at, start_mode: "now", version: ticket.version });
            } else if (action === "reassign" && values.assignee_id) {
                await reassign.mutateAsync({ assignee_id: values.assignee_id, ...changes, version: ticket.version });
            } else if (action === "change_priority" && Object.keys(changes).length) {
                await changePriority.mutateAsync({ ...changes, version: ticket.version });
            } else {
                notify({ title: "Penugasan Tiket", message: "Perubahan disimpan" });
            }
            onClose();
        } catch (error) {
            assignmentFormError(error, form.setError, onClose, onMissing, { target_at: "target_date" });
        } finally {
            submitting.current = false;
        }
    }

    return (
        <Dialog open onOpenChange={(open) => { if (!open && !busy) onClose(); }}>
            <DialogContent className="sm:max-w-xl" showCloseButton={!busy} onCloseAutoFocus={onCloseAutoFocus}>
                <DialogHeader>
                    <DialogTitle>{title} {ticketNumber(ticket.number)}</DialogTitle>
                    <DialogDescription>{action === "reassign" ? ticket.assignee?.name ?? ticket.title : ticket.title}</DialogDescription>
                </DialogHeader>
                <Form methods={form} noValidate onSubmit={form.handleSubmit(submit)} className="grid gap-4">
                    {needsStaff && <div className="space-y-2">
                        <SelectForm name="assignee_id" control={form.control} label="Staf IT" options={staffOptions}
                            placeholder="Pilih staf IT" searchPlaceholder="Cari staf IT" emptyMessage="Staf IT tidak ditemukan"
                            canSearching required isLoading={staff.isPending}
                            disabled={busy || staff.isError || !staffOptions.length} error={form.formState.errors.assignee_id} />
                        {staff.isError && <div className="text-sm">
                            <p role="alert">Staf IT tidak dapat dimuat.</p>
                            <Button type="button" size="sm" variant="link" disabled={staff.isFetching}
                                onClick={() => void staff.refetch()}>Coba Lagi</Button>
                        </div>}
                        {staff.isSuccess && !staffOptions.length && <p role="status" className="text-sm text-muted-foreground">Tidak ada staf IT</p>}
                    </div>}
                    <RadioGroupForm name="priority" control={form.control} label="Prioritas" options={priorityOptions}
                        disabled={busy} onValueChange={(value) => void propose(value)} />
                    <fieldset className="space-y-2">
                        <legend className="text-sm font-semibold">Target Selesai (WIB)</legend>
                        <div className="grid gap-2 sm:grid-cols-2">
                            <DatePickerForm control={form.control} name="target_date" label="Tanggal Target" required={action === "assign"}
                                disabled={busy || targetLocked} onChange={keepManualTarget} error={form.formState.errors.target_date} />
                            <TimeFieldForm control={form.control} name="target_time" label="Jam Target" required={action === "assign"}
                                disabled={busy || targetLocked} onValueChange={keepManualTarget} />
                        </div>
                        {targetLocked && <p className="text-xs text-muted-foreground">Target tidak dapat diubah saat tiket menunggu pemohon.</p>}
                        {!targetLocked && manualTargetHelp[ticket.type] && <p className="text-xs text-muted-foreground">{manualTargetHelp[ticket.type]}</p>}
                        {proposing && <p role="status" className="text-xs text-muted-foreground">Memuat usulan target...</p>}
                        {proposalIssue && <p role="alert" className="text-sm">Usulan tidak dapat dimuat. Isi target sendiri.</p>}
                    </fieldset>
                    {form.formState.errors.root?.message && <p role="alert" className="text-sm text-destructive">{form.formState.errors.root.message}</p>}
                    <DialogFooter>
                        <Button type="button" variant="outline" disabled={busy} onClick={onClose}>Batal</Button>
                        <Button type="submit" disabled={busy || proposing || (needsStaff && (!staffOptions.length || staff.isError))}>
                            {busy ? busyLabel : confirm}
                        </Button>
                    </DialogFooter>
                </Form>
            </DialogContent>
        </Dialog>
    );
}
