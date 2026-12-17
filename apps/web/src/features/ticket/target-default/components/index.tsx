import { zodResolver } from "@hookform/resolvers/zod";
import { useRef } from "react";
import { useForm } from "react-hook-form";
import {
    RequestTargetDefaultSchema, TARGET_DEFAULT_MAX_HOURS, TARGET_DEFAULT_MIN_HOURS,
    type ResponseTargetDefaultDTO,
} from "@ticketing/shared/ticket/target-default/target-default.schema";
import { Can } from "@/components/auth/can";
import { usePageTitle } from "@/components/providers/page-title";
import { Button } from "@/components/ui/button";
import { usePermissions } from "@/features/auth/use.permissions";
import { InputForm } from "@/components/ui/form/input";
import { Form } from "@/components/ui/form/main";
import { Skeleton } from "@/components/ui/skeleton";
import { isAuthError } from "@/lib/list-page";
import { STICKY_PAGE_FOOTER } from "@/lib/page-sticky";
import { cn } from "@/lib/utils";
import { handleApiFormError } from "@/lib/utils/error";
import { PERMISSIONS } from "@/shared/permissions";
import { useFormTargetDefaults, useTargetDefaults } from "../use.target-default";

const fields = { high_hours: "Tinggi", medium_hours: "Sedang", low_hours: "Rendah" } as const;
const fieldNames = Object.keys(fields) as (keyof typeof fields)[];

function TargetDefaultForm({ saved }: { saved: ResponseTargetDefaultDTO }) {
    const save = useFormTargetDefaults();
    const form = useForm({ resolver: zodResolver(RequestTargetDefaultSchema), defaultValues: saved });
    const submitting = useRef(false);
    const busy = form.formState.isSubmitting || save.isPending;
    const { has } = usePermissions();
    // DS-O03: a person with only the read key sees plain values, not fields that can never be saved.
    const readOnly = busy || !has(PERMISSIONS.ticketing.targetDefaultManage);

    async function submit(values: ResponseTargetDefaultDTO) {
        if (submitting.current) return;
        submitting.current = true;
        form.clearErrors("root");
        try {
            const result = await save.mutateAsync(values);
            form.reset(result);
        } catch (error) {
            if (!isAuthError(error) && !handleApiFormError(error, form.setError)) {
                form.setError("root", { message: "Target bawaan tidak dapat disimpan. Coba lagi." });
            }
        } finally {
            submitting.current = false;
        }
    }

    return (
        <Form methods={form} noValidate onSubmit={form.handleSubmit(submit)} className="grid gap-4 rounded-md border bg-card p-4">
            <div className="grid gap-4 sm:grid-cols-3">
                {fieldNames.map((name) => (
                    <InputForm key={name} name={name} control={form.control} label={fields[name]} type="number"
                        min={TARGET_DEFAULT_MIN_HOURS} max={TARGET_DEFAULT_MAX_HOURS} step={1}
                        required readOnly={readOnly} suffix={<span className="text-xs text-muted-foreground">jam</span>}
                        // The order rule links the fields (BR24): a fix in one field can clear the message of another.
                        // react-hook-form revalidates only the field that changed, so revalidate all three after a first submit.
                        onChange={() => { if (form.formState.isSubmitted) void form.trigger(); }} />
                ))}
            </div>
            {form.formState.errors.root?.message && <p role="alert" className="text-sm text-destructive">{form.formState.errors.root.message}</p>}
            <Can perm={PERMISSIONS.ticketing.targetDefaultManage}>
                {/* DS-F06: the page actions stay visible during scroll. */}
                <div className={cn("flex flex-wrap justify-end gap-2 border-t bg-card pt-4", STICKY_PAGE_FOOTER)}>
                    <Button type="button" variant="outline" disabled={busy || !form.formState.isDirty} onClick={() => form.reset(saved)}>Batal</Button>
                    <Button type="submit" variant="success" disabled={busy || !form.formState.isDirty}>{busy ? "Menyimpan..." : "Simpan"}</Button>
                </div>
            </Can>
        </Form>
    );
}

export function TargetDefaultPage() {
    usePageTitle("Target Bawaan");
    const defaults = useTargetDefaults();
    if (isAuthError(defaults.error)) throw defaults.error;
    return (
        <div className="max-w-3xl space-y-4">
            <header className="space-y-1">
                <h1 className="text-2xl font-bold tracking-tight">Target Bawaan</h1>
                <p className="text-sm text-muted-foreground">Dipakai sebagai usulan. Tiket lama tidak berubah.</p>
            </header>
            {defaults.isPending && <Skeleton className="h-40 w-full" />}
            {defaults.isError ? (
                <div role="alert" className="space-y-2 rounded-md border bg-card p-4">
                    <p>Target bawaan tidak dapat dimuat</p>
                    <Button type="button" variant="outline" disabled={defaults.isFetching} onClick={() => void defaults.refetch()}>Coba Lagi</Button>
                </div>
            ) : defaults.data && <TargetDefaultForm saved={defaults.data} />}
        </div>
    );
}
