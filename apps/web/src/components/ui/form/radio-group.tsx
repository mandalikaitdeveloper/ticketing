import { FormLabel } from "./form-label";
import { useId } from "react";
import { Controller, type Control, type FieldPath, type FieldValues } from "react-hook-form";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";

interface RadioGroupFormProps<Values extends FieldValues> {
    control: Control<Values>;
    name: FieldPath<Values>;
    label: string;
    options: readonly { value: string; label: string; description?: string }[];
    disabled?: boolean;
    onValueChange?: (value: string) => void;
}

export function RadioGroupForm<Values extends FieldValues>({ control, name, label, options, disabled, onValueChange }: RadioGroupFormProps<Values>) {
    const id = useId();
    return (
        <Controller control={control} name={name} render={({ field, fieldState: { error } }) => (
            <fieldset className="space-y-2">
                <FormLabel as="legend" id={`${id}-label`}>{label} <span aria-hidden="true" className="text-destructive">*</span></FormLabel>
                <RadioGroup name={field.name} value={field.value ?? ""} onValueChange={(value) => {
                    field.onChange(value);
                    onValueChange?.(value);
                }}
                    onBlur={field.onBlur} required disabled={disabled} aria-labelledby={`${id}-label`}
                    aria-invalid={Boolean(error)} aria-describedby={error ? `${id}-error` : undefined}
                    className="grid gap-2 sm:grid-cols-2">
                    {options.map((option, index) => {
                        const optionId = `${id}-${option.value}`;
                        return (
                            <label key={option.value} htmlFor={optionId} className="flex cursor-pointer items-start gap-2 rounded-md border border-input bg-card p-3 has-data-[state=checked]:border-primary">
                                <RadioGroupItem id={optionId} value={option.value} ref={index === 0 ? field.ref : undefined}
                                    aria-labelledby={`${optionId}-label`} aria-describedby={option.description ? `${optionId}-help` : undefined} className="mt-0.5" />
                                <span className="grid gap-0.5">
                                    <span id={`${optionId}-label`} className="text-sm font-medium">{option.label}</span>
                                    {option.description && <span id={`${optionId}-help`} className="text-xs text-muted-foreground">{option.description}</span>}
                                </span>
                            </label>
                        );
                    })}
                </RadioGroup>
                {error?.message && <p id={`${id}-error`} role="alert" className="text-xs text-destructive">{error.message}</p>}
            </fieldset>
        )} />
    );
}
