import { useId } from "react";
import { Controller, type Control, type FieldPath, type FieldValues } from "react-hook-form";
import { TimeField } from "../time-field";

export function TimeFieldForm<Values extends FieldValues>({ control, name, label, disabled, required, onValueChange }: {
    control: Control<Values>;
    name: FieldPath<Values>;
    label: string;
    disabled?: boolean;
    required?: boolean;
    onValueChange?: () => void;
}) {
    const id = useId();
    return <Controller control={control} name={name} render={({ field, fieldState: { error } }) => (
        <div className="space-y-1.5">
            <label htmlFor={id} className="block text-[10px] font-extrabold uppercase text-muted-foreground">
                {label}{required && <span aria-hidden="true" className="ml-1 text-destructive">*</span>}
            </label>
            <TimeField id={id} name={field.name} ref={field.ref} value={field.value ?? ""} onBlur={field.onBlur}
                disabled={disabled} required={required} aria-invalid={Boolean(error)} aria-describedby={error ? `${id}-error` : undefined}
                onValueChange={(value) => { field.onChange(value); onValueChange?.(); }} />
            {error?.message && <p id={`${id}-error`} role="alert" className="text-xs text-destructive">{error.message}</p>}
        </div>
    )} />;
}
