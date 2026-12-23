# Frontend forms — the form component and the idempotency key

Moved from `SKILL.md` to keep the skill short. The rules it applies are listed in the skill;
this file holds the code. Rules: FF01–FF08, FS10, FT05, FU04.

## 4. The form component — `DistributionCenterFormDialog`

Illustrative shape: Ticketing has no distribution-center module yet. A real Ticketing dialog:
`src/features/category/components/category-add-dialog.tsx` (create) and `category-edit-dialog.tsx` (edit).
The dialog owns `open`. The form owns validation, field errors, and the pending state.

```tsx
interface Props {
    id: number | null;                    // null = create
    open: boolean;
    onOpenChange: (open: boolean) => void;
}

const EMPTY: DistributionCenterFormValues = {
    code: "", name: "", region: "", status: "ACTIVE", lead_time_days: "",
};

export function DistributionCenterFormDialog({ id, open, onOpenChange }: Props) {
    const isEdit = id !== null;
    const { distributionCenter } = useDistributionCenter(undefined, id ?? undefined);   // detail via skipToken
    const { create, update } = useFormDistributionCenter();
    const form = useForm<DistributionCenterFormValues>({ resolver: zodResolver(DistributionCenterFormSchema), defaultValues: EMPTY });

    useEffect(() => {
        if (!open) return;
        // While the edited row loads, show an empty form, not the previous row (allowed effect, FT05).
        form.reset(isEdit && distributionCenter ? toFormValues(distributionCenter) : EMPTY);
    }, [open, isEdit, distributionCenter, form]);

    const onSubmit = async (values: DistributionCenterFormValues) => {
        const body = toDistributionCenterRequest(values);
        try {
            if (isEdit && id !== null) await update.mutateAsync({ id, body });
            else await create.mutateAsync(body);
            onOpenChange(false);                                   // close on success only
        } catch (error) {
            handleApiFormError(error, form.setError);              // FF06
        }
    };
    const pending = create.isPending || update.isPending;
    const detailLoading = isEdit && distributionCenter === undefined;

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent>
                <DialogHeader className="flex flex-row items-center gap-3">
                    <div className="rounded-md bg-primary/10 p-2.5"><Boxes className="size-5 text-primary" /></div>
                    <div>
                        <DialogTitle className="text-base font-bold text-foreground">{isEdit ? "Ubah Pusat Distribusi" : "Tambah Pusat Distribusi"}</DialogTitle>
                        <DialogDescription className="text-[11px] text-muted-foreground">Status menentukan apakah Pusat Distribusi masuk Perhitungan Rencana.</DialogDescription>
                    </div>
                </DialogHeader>
                <Form methods={form} onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-4">
                    {/* *Form fields (form-hook.md) */}
                    <DialogFooter>
                        <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Batal</Button>
                        <Button type="submit" variant={isEdit ? "success" : "default"} disabled={pending || detailLoading}>
                            {detailLoading ? "Memuat..." : pending ? "Menyimpan..." : isEdit ? "Simpan" : "Tambah"}
                        </Button>
                    </DialogFooter>
                </Form>
            </DialogContent>
        </Dialog>
    );
}
```

- The dialog header follows `docs/DESIGN.md` → Header dialog: icon tile, `DialogTitle`,
  `DialogDescription`. A dialog always has a title (FU05).
- "Simpan" (edit) uses `variant="success"`; "Tambah" or "Buat" (create) uses `variant="default"`.
  Cancel uses `variant="outline"` (DESIGN.md → Form, DS-B01).
- The hook shows the success toast (`notificationAtom`) and invalidates the root key. The form
  does not toast success itself.
- `handleSubmit` runs the resolver first; an invalid form never calls `onSubmit`.
- The disabled button is UX only. The backend is the guard against a replayed request (FS10).
- `<Form>` does not set `noValidate` yet (known deviation in `docs/DESIGN.md`). Pass
  `noValidate` when a wrapper forwards `required`, `min`, or `max` to the `<input>`; the
  a dialog with such a wrapper does this.

### Idempotency key (FS10)

Some shared request schemas carry `idempotency_key` (for example the approve and release actions of
a replenishment plan). The backend replays the first result for a reused key. No Ticketing file has this
pattern yet; follow the template. Example: `useFormReplenishmentPlanApprove(open)` in
`features/replenishment-plan/use.replenishment-plan.ts` with `ReplenishmentPlanApproveDialog`:

| Moment | Key |
|---|---|
| Dialog opens (`open` false → true) | New `crypto.randomUUID()` |
| Retry of the same payload after an error | Same key |
| Retry with a changed payload | New key (the hook compares the payload without the key) |
| Success | New key (`resetIdempotencyKey`) |

```tsx
const { mutateAsync, isPending, idempotencyKey } = useFormReplenishmentPlanApprove(open);
const form = useForm<RequestApproveReplenishmentPlanDTO>({
    resolver: zodResolver(RequestApproveReplenishmentPlanSchema),
    defaultValues: { /* ... */ idempotency_key: idempotencyKey },
});

useEffect(() => {
    if (!open) form.reset();
    else if (idempotencyKey) form.setValue("idempotency_key", idempotencyKey);
}, [open, idempotencyKey, form]);
```

| Where the key lives | Retry of the same submit | Dialog reopened | Verdict |
|---|---|---|---|
| Hook state, reset on open and on success | Same key | New key | **Use this** |
| Created inside `mutationFn` for every call | New key on every click | New key | Defeats the backend check: a retry after a timeout applies twice |
| Created once per page | Same key | Same key | A second entry replays the first response |

- The key lives in the request body as `idempotency_key`, as the shared schema defines it.
- Never render the key and never put it in the URL.
- `crypto.randomUUID()` exists only in a secure context (HTTPS or `localhost`). A dev machine
  reached over `http://<LAN-IP>` throws. Use `localhost` or HTTPS.
- The form sends ids, quantities, and user text. It never sends a computed total as the value
  to save (FD09, FS09).
