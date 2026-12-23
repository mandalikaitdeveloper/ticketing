# Frontend forms — form wrapper and field components

Moved from `SKILL.md` to keep the skill short. The rules it applies are listed in the skill;
this file holds the details. Rules: FF01, FF04, FU01, FU05, FT01.

## 2. Form wrapper and field components — `src/components/ui/form/`

The app has no form hook factory. Each feature calls `useForm` from `react-hook-form` with
`zodResolver`, and renders the shared wrappers. The wrappers exist once; features never copy
or redefine them.

```tsx
// src/components/ui/form/main.tsx (real code)
interface FormProps {
    children: React.ReactNode;
    methods: UseFormReturn<any>;          // accepted FT01 exception: generic primitive
    className?: string;
    onSubmit?: (e: React.FormEvent) => void;
}

export const Form = ({ children, methods, className, onSubmit, ...rest }: FormProps) => (
    <FormProvider {...methods}>
        <form {...rest} onSubmit={onSubmit} className={cn(className)}>{children}</form>
    </FormProvider>
);
```

```tsx
// Feature usage
const form = useForm<DistributionCenterFormValues>({
    resolver: zodResolver(DistributionCenterFormSchema),
    defaultValues: EMPTY,
});

<Form methods={form} onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-4">
    <InputForm name="name" control={form.control} label="Nama Pusat Distribusi" placeholder="Pusat Distribusi Jakarta"
        error={form.formState.errors.name} />
    <SelectForm name="status" control={form.control} label="Status" options={STATUS_OPTIONS}
        error={form.formState.errors.status} />
    <InputForm name="lead_time_days" control={form.control} label="Lead time (hari)" inputMode="decimal" numberAsString
        error={form.formState.errors.lead_time_days} />
</Form>
```

- Type the form with the form values type: `useForm<DistributionCenterFormValues>`. A feature
  component that owns its schema never uses `Control<any>` (FT01).
- The `control?: any` prop of the wrappers (`input.tsx`, `select.tsx`, `text.area.tsx`,
  `multi.select.tsx`, `slider.tsx`) and `UseFormReturn<any>` in `main.tsx` are the one accepted
  `any` exception: generic primitives that every schema uses. `CheckboxForm` and
  `DatePickerForm` already take a typed `Control<TFieldValues>`; new wrappers follow them.
- `EnhancedCreatableCombobox` reads the form through `useController({ name })` from the
  `<Form>` context. It works only inside `<Form methods={form}>`.
- Pass `error={form.formState.errors.<field>}` when the field needs the message of a nested
  path. Without it, the wrapper shows its own `fieldState.error`.

### Field rules

| Rule | Detail |
|---|---|
| Label | Rule (DS-T04): a new wrapper or a custom label renders sentence case with `text-xs font-semibold text-muted-foreground`, no `uppercase`, and no `tracking-*`. The existing `*Form` wrappers still render `text-[10px] font-extrabold uppercase` (Known Deviation). Always pass a label or an `aria-label` (FU05) |
| Error | The wrapper renders the message as `<p role="alert" className="text-destructive text-xs">` |
| Required mark | `required` adds a red `*` |
| Read-only | `readOnly` on `InputForm`, `disabled` on `SelectForm` / `CheckboxForm` (for example a system record) |
| Number input | `InputForm type="number"` returns a number (empty → `0`). `blankNumberValue={null}` returns `null` for empty. `numberAsString` returns the raw text; the converter parses it. The wheel does not change the value |
| Decimal with comma | `inputMode="decimal"` + `numberAsString`, then `Number(text.replace(",", "."))` in the converter |
| Search in a select | `canSearching` filters options locally; `onSearchChange` hands the text to a server-side query |

### Conversion at the form boundary (FF04)

The wire schema is strict: numbers are `z.number()`, booleans `z.boolean()`. The form converts
before the service call, never with `z.coerce.*` (F007 fails the gate).

```ts
// Form (strings) → wire body (strict numbers / null). Called after the schema validated the input.
export function toDistributionCenterRequest(values: DistributionCenterFormValues): RequestDistributionCenterDTO {
    return {
        code: values.code, name: values.name, region: values.region,
        status: values.status,
        lead_time_days: values.status === "ACTIVE"
            ? Number(values.lead_time_days.replace(",", "."))
            : null,
    };
}
```

- A select with "no value" uses `""` in the form and `null` on the wire.
- A hidden field (shown only for one choice) is cleared when the choice changes:
  `onValueChange={(status) => { if (status !== "ACTIVE") form.setValue("lead_time_days", ""); }}`,
  and the converter ignores a stale value.
- Read the current value of another field with `useWatch({ control: form.control, name })`.

### Missing wrapper

A new field type is a new primitive in `src/components/ui/form/` (`frontend-ui`, DS-N04,
DS-N05): semantic tokens, keyboard and focus ring, `className` through `cn()`, a typed
`Control<TFieldValues>`, no business logic.
