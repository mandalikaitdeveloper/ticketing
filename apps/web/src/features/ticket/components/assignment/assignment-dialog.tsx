import { zodResolver } from "@hookform/resolvers/zod";
import { useSetAtom } from "jotai";
import { useEffect, useRef, useState } from "react";
import { useForm, type Resolver } from "react-hook-form";
import { TICKET_PRIORITY, TicketPriorityEnumSchema, type TicketTypeDTO } from "@ticketing/shared/enums";
import type { ResponseTicketAssignmentItemDTO } from "@ticketing/shared/ticket/ticket.schema";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DatePickerForm } from "@/components/ui/form/date-picker";
import { Form } from "@/components/ui/form/main";
import { MultiSelectForm } from "@/components/ui/form/multi.select";
import { RadioGroupForm } from "@/components/ui/form/radio-group";
import { SelectForm } from "@/components/ui/form/select";
import { TimeFieldForm } from "@/components/ui/form/time-field";
import { ApiClientError } from "@/lib/api";
import { isAuthError } from "@/lib/list-page";
import { personLabels } from "@/lib/person-label";
import { parseWibTarget, toWibFields } from "@/lib/wib-datetime";
import { notificationAtom } from "@/shared/store";
import {
    assignmentFieldsSchema, changedHelpers, changedStart, changedTarget, targetOrderError, withoutPerson, type AssignmentFields,
} from "../../assignment-form.schema";
import { formatWaitMoment, TICKET_PRIORITY_LABELS, ticketNumber } from "../../ticket.labels";
import { useFormTicketAssign, useFormTicketChangePriority, useFormTicketReassign, useTicketStaffOptions, useTicketTargetSuggestion } from "../../use.ticket";
import { assignmentFormError, type AssignmentDialogProps } from "./dialog-feedback";

type TargetAction = "assign" | "reassign" | "change_priority";
type TargetTicket = Pick<ResponseTicketAssignmentItemDTO,
    "number" | "title" | "assignee" | "helpers" | "priority" | "type" | "target_at" | "planned_start_at" | "version" | "allowed_actions">;
/** `auto`: a proposal replaces the finish. `manual`: the person owns the finish and a proposal only shows as help (BR31). */
type FinishSource = "auto" | "manual";
const copy = {
    assign: { title: "Tugaskan Tiket", confirm: "Tugaskan", busy: "Menugaskan..." },
    reassign: { title: "Alihkan Tiket", confirm: "Alihkan", busy: "Mengalihkan..." },
    change_priority: { title: "Ubah Penugasan", confirm: "Simpan", busy: "Menyimpan..." },
} as const;
const priorityOptions = TICKET_PRIORITY.map((value) => ({ value, label: TICKET_PRIORITY_LABELS[value] }));
const startModeOptions = [{ value: "now", label: "Mulai sekarang" }, { value: "scheduled", label: "Jadwalkan" }] as const;
// The types without a target proposal: the IT Admin types the target (assignment BR8, ticket BR40).
const manualTargetHelp: Partial<Record<TicketTypeDTO, string>> = {
    project: "Tiket proyek tidak punya usulan. Isi target sendiri.",
    procurement: "Tiket pengadaan tidak punya usulan. Isi target sendiri.",
};

// A phone can shrink the form after the time input has already received focus.
function keepInputVisible(body: HTMLDivElement | null) {
    if (!body) return;
    const observer = new ResizeObserver(() => {
        const input = document.activeElement;
        if (body.clientHeight && input instanceof HTMLInputElement && body.contains(input)) {
            input.scrollIntoView({ block: "nearest" });
        }
    });
    observer.observe(body);
    return () => observer.disconnect();
}

export function AssignmentDialog({ action, ticket, onClose, onCloseAutoFocus, onMissing }: AssignmentDialogProps & {
    action: TargetAction;
    ticket: TargetTicket;
}) {
    const needsStaff = action !== "change_priority";
    const currentPic = action === "change_priority" && ticket.allowed_actions.includes("reassign") ? ticket.assignee : null;
    const showPic = needsStaff || !!currentPic;
    const targetLocked = action !== "assign" && !ticket.allowed_actions.includes("change_target");
    // The assign action sets the start itself. An edit needs `change_start`: it is missing after work begins (flow.md → Web flow).
    const startEditable = action === "assign" || ticket.allowed_actions.includes("change_start");
    const asksProposal = !targetLocked && !manualTargetHelp[ticket.type];
    const initialStart = toWibFields(ticket.planned_start_at);
    const initialTarget = toWibFields(ticket.target_at);
    const previous = {
        start_date: initialStart.date, start_time: initialStart.time, target_date: initialTarget.date, target_time: initialTarget.time,
    };
    // The schema follows the values at validation time: the start is required only for "Jadwalkan", and for an edit only when a start is stored.
    const resolver: Resolver<AssignmentFields> = (values, context, options) => zodResolver(assignmentFieldsSchema({
        needsStaff, requiresTarget: action === "assign",
        requiresStart: startEditable && values.start_mode === "scheduled" && (action === "assign" || previous.start_date !== ""),
    }))(values, context, options);
    // Editing starts with the saved helpers (AC98, AC99).
    const savedHelperIds = ticket.helpers.map((helper) => helper.id);
    const form = useForm<AssignmentFields>({
        resolver,
        defaultValues: {
            priority: ticket.priority ?? undefined, start_mode: action === "assign" ? "now" : "scheduled", ...previous,
            assignee_id: currentPic?.id, helper_ids: savedHelperIds,
        },
    });
    // Every dialog loads the staff: the PIC field and the Pendamping field both read it.
    const { staff } = useTicketStaffOptions(true);
    const staffLabels = personLabels(staff.data?.items ?? []);
    const toOption = (person: { id: string; name: string; open_tickets: number }) =>
        ({ value: person.id, label: `${staffLabels.get(person.id) ?? person.name} (${person.open_tickets} tiket terbuka)` });
    const staffOptions = (staff.data?.items ?? []).filter((person) => person.id !== ticket.assignee?.id).map(toOption);
    const picOptions = currentPic
        ? [{ value: currentPic.id, label: `${currentPic.name} (saat ini)` }, ...staffOptions]
        : staffOptions;
    const assign = useFormTicketAssign(ticket.number);
    const reassign = useFormTicketReassign(ticket.number);
    const changePriority = useFormTicketChangePriority(ticket.number);
    const suggest = useTicketTargetSuggestion(ticket.number);
    const notify = useSetAtom(notificationAtom);
    const submitting = useRef(false);
    const proposalSequence = useRef(0);
    // A new assignment starts automatic. An edit opens with the stored finish as manual, so a change never replaces it.
    const finishSourceRef = useRef<FinishSource>(action === "assign" ? "auto" : "manual");
    const [finishSource, setFinishSourceState] = useState<FinishSource>(finishSourceRef.current);
    const [proposed, setProposed] = useState<Date | string | null>(null);
    const [proposing, setProposing] = useState(false);
    const [proposalIssue, setProposalIssue] = useState<"failed" | "empty" | null>(null);
    const [authError, setAuthError] = useState<unknown>();
    const busy = form.formState.isSubmitting || assign.isPending || reassign.isPending || changePriority.isPending;
    const dialogContent = useRef<HTMLDivElement>(null);
    const picField = useRef<HTMLDivElement>(null);
    const picDisabled = busy || staff.isPending || staff.isError || !staffOptions.length;

    useEffect(() => {
        if (!showPic || picDisabled || !dialogContent.current) return;
        const keepInitialFocus = document.activeElement === dialogContent.current;
        dialogContent.current = null;
        if (keepInitialFocus) picField.current?.querySelector<HTMLButtonElement>('button[role="combobox"]')?.focus();
    }, [showPic, picDisabled]);

    const values = form.watch();
    const replacingPic = (id?: string) => !!currentPic && !!id && id !== currentPic.id;
    const transferring = replacingPic(values.assignee_id);
    const { title } = copy[action];
    const { confirm, busy: busyLabel } = copy[transferring ? "reassign" : action];
    // While an automatic finish waits for its proposal, the old value is not judged yet.
    const orderError = proposing && finishSource === "auto" ? undefined : targetOrderError(values, ticket, previous, { startEditable });
    const picId = showPic ? values.assignee_id : ticket.assignee?.id;
    // A saved helper stays an option, also when the person left the IT staff list (A16).
    const listedStaff = staff.data?.items ?? [];
    const helperOptions = [
        ...listedStaff.map(toOption),
        ...ticket.helpers.filter((helper) => !listedStaff.some((person) => person.id === helper.id)).map((helper) => ({ value: helper.id, label: helper.name })),
    ].filter((option) => option.value.toLowerCase() !== picId?.toLowerCase());

    if (authError) throw authError;

    function setFinishSource(next: FinishSource) {
        finishSourceRef.current = next;
        setFinishSourceState(next);
    }

    function applyFinish(moment: Date | string) {
        const next = toWibFields(moment);
        form.setValue("target_date", next.date);
        form.setValue("target_time", next.time);
        form.clearErrors(["target_date", "target_time"]);
    }

    // A typed finish is manual. The answer of the active request stays and shows as help (BR31).
    function keepManualTarget() {
        setFinishSource("manual");
        setProposalIssue(null);
        setProposing(false);
        form.clearErrors(["target_date", "target_time"]);
    }

    function applyProposal() {
        if (proposed === null) return;
        applyFinish(proposed);
        setProposed(null);
        setFinishSource("auto");
    }

    // The latest proposal failed or is empty: an automatic finish from an earlier answer no longer fits the new priority.
    // A new assignment clears it. An edit restores the stored finish, so a change of priority alone still saves.
    function dropAutomaticFinish() {
        if (finishSourceRef.current !== "auto") return false;
        form.setValue("target_date", action === "assign" ? "" : previous.target_date);
        form.setValue("target_time", action === "assign" ? "" : previous.target_time);
        return true;
    }

    /**
     * The anchor comes from the stored schedule, apart from the right to edit it (ADR 0024). `ask` is false while a typed
     * start is incomplete. `startAt` is empty when the server anchors at now: "Mulai sekarang" or a ticket without a start.
     */
    function proposalAnchor(current: AssignmentFields): { ask: boolean; startAt?: string } {
        const stored = ticket.planned_start_at === null ? undefined : new Date(ticket.planned_start_at).toISOString();
        if (!startEditable) return { ask: true, startAt: stored };
        if (current.start_mode === "now") return { ask: true };
        // A new assignment has no stored start: Jadwalkan waits for the typed start. An edit keeps its stored start, or none (older ticket).
        if (action !== "assign" && current.start_date === previous.start_date && current.start_time === previous.start_time) {
            return { ask: true, startAt: stored };
        }
        const startAt = parseWibTarget(current.start_date, current.start_time);
        return startAt ? { ask: true, startAt } : { ask: false };
    }

    /** Asks again after a change of priority, start mode, or start time. Only the answer of the latest call applies (BR31). */
    async function propose() {
        const sequence = ++proposalSequence.current;
        setProposed(null);
        setProposalIssue(null);
        setProposing(false);
        if (!asksProposal) return;
        const current = form.getValues();
        const priority = TicketPriorityEnumSchema.safeParse(current.priority);
        if (!priority.success) return;
        const { ask, startAt } = proposalAnchor(current);
        if (!ask) return;
        setProposing(true);
        try {
            const proposal = await suggest(priority.data, startAt);
            if (sequence !== proposalSequence.current) return;
            if (startAt && new Date(proposal.start_at).getTime() !== Date.parse(startAt)) return;
            if (!proposal.suggested_at) {
                // An automatic finish is dropped; a manual finish stays. Both show the hint.
                dropAutomaticFinish();
                setProposalIssue("empty");
                return;
            }
            if (finishSourceRef.current === "auto") applyFinish(proposal.suggested_at);
            else setProposed(proposal.suggested_at);
        } catch (error) {
            if (sequence !== proposalSequence.current) return;
            if (isAuthError(error)) setAuthError(error);
            else if (error instanceof ApiClientError && error.status === 404) {
                onClose();
                onMissing?.();
            } else {
                dropAutomaticFinish();
                setProposalIssue("failed");
            }
        } finally {
            if (sequence === proposalSequence.current) setProposing(false);
        }
    }

    async function submit(submitted: AssignmentFields) {
        const transfer = action === "reassign" || replacingPic(submitted.assignee_id);
        const needsSelection = action === "assign" || transfer;
        if (submitting.current || proposing || (needsSelection && (staff.isError || !submitted.assignee_id))) return;
        form.clearErrors("root");
        if (needsSelection && !staffOptions.some(({ value }) => value === submitted.assignee_id)) {
            form.setError("assignee_id", { message: "Pilih staf IT yang tersedia." });
            return;
        }
        const start = changedStart(submitted, previous, { locked: !startEditable, required: action === "assign" });
        if (start.error || (action === "assign" && !start.start)) {
            form.setError(start.field ?? "start_date", { message: start.error ?? "Target mulai wajib diisi." });
            return;
        }
        const { target_at, error, field } = changedTarget(submitted, previous, targetLocked);
        if (error || (action === "assign" && !target_at)) {
            form.setError(field ?? "target_date", { message: error ?? "Target selesai wajib diisi." });
            return;
        }
        // The message sits beside the finish already (`orderError`); the save waits for a fix.
        if (targetOrderError(submitted, ticket, previous, { startEditable })) return;
        // Reassign and change-priority send the list only when it differs from the saved one (AC98, AC99).
        const helper_ids = changedHelpers(submitted.helper_ids, savedHelperIds);
        const changes = {
            ...(submitted.priority !== ticket.priority && { priority: submitted.priority }),
            ...(target_at && { target_at }),
            ...start.start,
            ...(helper_ids && { helper_ids }),
        };
        submitting.current = true;
        try {
            if (action === "assign" && submitted.assignee_id && target_at && start.start) {
                await assign.mutateAsync({
                    assignee_id: submitted.assignee_id, priority: submitted.priority, target_at, ...start.start,
                    ...(submitted.helper_ids.length > 0 && { helper_ids: submitted.helper_ids }), version: ticket.version,
                });
            } else if (transfer && submitted.assignee_id) {
                await reassign.mutateAsync({ assignee_id: submitted.assignee_id, ...changes, version: ticket.version });
            } else if (action === "change_priority" && Object.keys(changes).length) {
                await changePriority.mutateAsync({ ...changes, version: ticket.version });
            } else {
                notify({ title: "Penugasan Tiket", message: "Perubahan disimpan" });
            }
            onClose();
        } catch (failure) {
            assignmentFormError(failure, form.setError, onClose, onMissing,
                { target_at: "target_date", planned_start_at: "start_date", start_mode: "start_mode", helper_ids: "helper_ids" });
        } finally {
            submitting.current = false;
        }
    }

    // An item rule ("helper_ids.1", not a guid) reports on the item, so the field shows the first item message when the list has none.
    const helperIssues = form.formState.errors.helper_ids;
    const helperError = helperIssues?.message ? helperIssues : Array.isArray(helperIssues) ? helperIssues.find(Boolean) : undefined;

    const helperField = (
        <div className="space-y-2">
            <MultiSelectForm name="helper_ids" control={form.control} label="Pendamping" options={helperOptions}
                placeholder="Pilih pendamping" isLoading={staff.isPending} disabled={busy || staff.isError}
                error={helperError} />
            {!showPic && staff.isError && <div className="text-sm">
                <p role="alert">Staf IT tidak dapat dimuat.</p>
                <Button type="button" size="sm" variant="link" disabled={staff.isFetching}
                    onClick={() => void staff.refetch()}>Coba Lagi</Button>
            </div>}
        </div>
    );

    return (
        <Dialog open onOpenChange={(open) => { if (!open && !busy) onClose(); }}>
            <DialogContent fullScreenBelowSm className="sm:max-w-xl max-sm:p-4"
                showCloseButton={!busy} onCloseAutoFocus={onCloseAutoFocus}
                onBlur={(event) => {
                    if (event.target === dialogContent.current) dialogContent.current = null;
                }}
                onOpenAutoFocus={(event) => {
                    if (!showPic || !(event.target instanceof HTMLDivElement)) return;
                    event.preventDefault();
                    const pic = picField.current?.querySelector<HTMLButtonElement>('button[role="combobox"]:enabled');
                    dialogContent.current = pic ? null : event.target;
                    (pic ?? event.target).focus();
                }}>
                <DialogHeader className="pr-6 text-left wrap-anywhere">
                    <DialogTitle>{title} {ticketNumber(ticket.number)}</DialogTitle>
                    <DialogDescription>{action === "reassign" ? ticket.assignee?.name ?? ticket.title : ticket.title}</DialogDescription>
                </DialogHeader>
                <Form methods={form} noValidate onSubmit={form.handleSubmit(submit)} className="max-sm:flex max-sm:flex-1 max-sm:flex-col grid min-w-0 gap-4 max-sm:min-h-0 max-sm:[&_fieldset]:min-w-0">
                    <div ref={keepInputVisible} className="sm:contents max-sm:-mx-4 max-sm:min-h-0 max-sm:flex-1 max-sm:grid max-sm:content-start max-sm:gap-4 max-sm:overflow-y-auto max-sm:scroll-py-8 max-sm:px-4 max-sm:py-1">
                        {showPic && <div ref={picField} className="space-y-2">
                            <SelectForm name="assignee_id" control={form.control} label="PIC" options={picOptions}
                                placeholder="Pilih staf IT" searchPlaceholder="Cari staf IT" emptyMessage="Staf IT tidak ditemukan"
                                canSearching required isLoading={staff.isPending}
                                disabled={picDisabled} error={form.formState.errors.assignee_id}
                                onValueChange={(personId) => form.setValue("helper_ids", withoutPerson(form.getValues("helper_ids"), personId))} />
                            {transferring && <p role="status" className="text-sm text-muted-foreground">
                                Pilih Alihkan untuk mengganti {currentPic?.name} sebagai PIC.
                            </p>}
                            {staff.isError && <div className="text-sm">
                                <p role="alert">Staf IT tidak dapat dimuat.</p>
                                <Button type="button" size="sm" variant="link" disabled={staff.isFetching}
                                    onClick={() => void staff.refetch()}>Coba Lagi</Button>
                            </div>}
                            {staff.isSuccess && !staffOptions.length && <div className="text-sm">
                                <p role="status" className="text-muted-foreground">
                                    {action === "assign" ? "Tidak ada staf IT" : "Belum ada staf IT lain yang bisa menggantikan PIC saat ini."}
                                </p>
                                <Button type="button" size="sm" variant="link" className="px-0 max-sm:min-h-11"
                                    disabled={staff.isFetching} onClick={() => void staff.refetch()}>
                                    {staff.isFetching ? "Memuat staf IT..." : "Muat Ulang Staf IT"}
                                </Button>
                            </div>}
                        </div>}
                        {showPic && helperField}
                        <div className="[&_[role=radiogroup]]:grid-cols-3 max-sm:[&_label]:items-center max-sm:[&_label]:justify-center max-sm:[&_label]:gap-1 max-sm:[&_label]:px-1 max-sm:[&_label_span]:text-xs">
                            <RadioGroupForm name="priority" control={form.control} label="Prioritas" options={priorityOptions}
                                disabled={busy} onValueChange={() => void propose()} />
                        </div>
                        {startEditable ? (
                            <div className="space-y-2 min-[375px]:[&_[role=radiogroup]]:grid-cols-2">
                                <RadioGroupForm name="start_mode" control={form.control} label="Target mulai (WIB)" options={startModeOptions}
                                    disabled={busy} onValueChange={() => void propose()} />
                                <p className="text-xs text-muted-foreground">Pekerjaan dimulai saat staf memilih Mulai Proses.</p>
                                {values.start_mode === "scheduled" && <div className="grid gap-2 min-[375px]:grid-cols-[minmax(0,1fr)_7rem] sm:grid-cols-2">
                                    <DatePickerForm control={form.control} name="start_date" label="Tanggal mulai" required
                                        disabled={busy} onChange={() => void propose()} error={form.formState.errors.start_date} />
                                    <TimeFieldForm control={form.control} name="start_time" label="Jam mulai" required
                                        disabled={busy} onValueChange={() => void propose()} />
                                </div>}
                            </div>
                        ) : (
                            <fieldset className="space-y-1">
                                <legend className="text-xs font-semibold text-muted-foreground">Target mulai (WIB)</legend>
                                <p className="text-sm">{ticket.planned_start_at ? formatWaitMoment(ticket.planned_start_at) : "Belum ditetapkan"}</p>
                            </fieldset>
                        )}
                        <fieldset className="space-y-2">
                            <legend className="text-xs font-semibold text-muted-foreground">Target selesai (WIB)</legend>
                            <div className="grid gap-2 min-[375px]:grid-cols-[minmax(0,1fr)_7rem] sm:grid-cols-2">
                                <DatePickerForm control={form.control} name="target_date" label="Tanggal selesai" required={action === "assign"}
                                    disabled={busy || targetLocked} onChange={keepManualTarget} error={form.formState.errors.target_date} />
                                <TimeFieldForm control={form.control} name="target_time" label="Jam selesai" required={action === "assign"}
                                    disabled={busy || targetLocked} onValueChange={keepManualTarget} />
                            </div>
                            {targetLocked && <p className="text-xs text-muted-foreground">Target tidak dapat diubah saat tiket menunggu pemohon.</p>}
                            {!targetLocked && manualTargetHelp[ticket.type] && <p className="text-xs text-muted-foreground">{manualTargetHelp[ticket.type]}</p>}
                            {proposing && <p role="status" className="text-xs text-muted-foreground">Memuat usulan target...</p>}
                            {proposalIssue === "failed" && <p role="alert" className="text-sm">Usulan tidak dapat dimuat. Isi target sendiri.</p>}
                            {proposalIssue === "empty" && <p role="status" className="text-xs text-muted-foreground">Tidak ada usulan target. Isi target sendiri.</p>}
                            {orderError && <p role="alert" className="text-sm text-destructive">{orderError}</p>}
                            {proposed !== null && finishSource === "manual" && <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                                <span>Usulan: {formatWaitMoment(proposed)}</span>
                                <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={applyProposal}>Gunakan usulan</Button>
                            </div>}
                        </fieldset>
                        {!showPic && helperField}
                        {form.formState.errors.root?.message &&<p role="alert" className="text-sm text-destructive">{form.formState.errors.root.message}</p>}
                    </div>
                    <DialogFooter className="max-sm:-bottom-4 max-sm:-mx-4 max-sm:-mb-4 max-sm:flex-row max-sm:justify-end max-sm:px-4 max-sm:pb-4 max-sm:[&_button]:h-11">
                        <Button type="button" variant="outline" disabled={busy} onClick={onClose}>Batal</Button>
                        <Button type="submit" variant={action === "change_priority" && !transferring ? "success" : "default"} disabled={busy || proposing || ((needsStaff || transferring) && (!staffOptions.length || staff.isError))}>
                            {busy ? busyLabel : confirm}
                        </Button>
                    </DialogFooter>
                </Form>
            </DialogContent>
        </Dialog>
    );
}
