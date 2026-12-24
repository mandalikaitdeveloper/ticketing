# Frontend forms — server errors, dialogs, unsaved changes

Moved from `SKILL.md` to keep the skill short. The rules it applies are listed in the skill;
this file holds the details. Rules: FF06, FD03, FT03, FU04.

## 5. Server errors (FF06)

`apiFetch` throws `ApiClientError(status, message, body)` for every non-2xx (FD03). A backend
validation error has status 400 (or 422) and `body.details: [{ path, message }]`.

`handleApiFormError` (`@/lib/utils/error`, real code) maps the details onto react-hook-form:

```ts
export function handleApiFormError<T extends FieldValues>(
    error: unknown,
    setError: UseFormSetError<T>,
    options?: {
        onUnmappedIssue?: (message: string) => void;
        mapPath?: (path: string | Array<string | number>) => Path<T> | null;
    },
): boolean
```

- It returns `false` (and does nothing) unless the error is an `ApiClientError` with status
  400 or 422 and an array `details`. It narrows the body with type guards (FT03).
- Each issue: the path (`"lines.0.qty"` or `["lines", 0, "qty"]`) becomes a dotted field name.
  `mapPath` overrides it (return `null` to skip). The field gets
  `setError(path, { type: "server", message })`.
- An issue without a usable path goes to `onUnmappedIssue`. Without that option, it is dropped.
- It returns `true` when it handled at least one issue.

Use the return value for the rest:

```ts
} catch (err) {
    const handled = handleApiFormError(err, form.setError, {
        onUnmappedIssue: (message) => setError({ message }),          // errorAtom toast
    });
    if (!handled && err instanceof Error) setServerError(err.message);  // form message
}
```

| Case | Where it shows |
|---|---|
| 400 / 422 detail with a field path | Under the field |
| Detail path that is not a form field | `mapPath` to the right field, or `onUnmappedIssue` → `errorAtom` toast |
| 409, 403, 4xx without details | Form message (`serverError` state in a `text-destructive` line) or `errorAtom` toast |
| 429 | `errorAtom` toast; the legacy `FetchError` uses the text "Anda terlalu sering melakukan permintaan, coba lagi setelah 5 menit" |
| 5xx, network | `errorAtom` toast; fields untouched |

- `errorAtom` and `notificationAtom` live in `@/shared/store`. `ErrorToastProvider` and
  `NotificationToastProvider` (`@/components/providers`) render them with `sonner`. Features
  set the atom with `useSetAtom(errorAtom)`; they do not call `toast()` from a hook.
- `FetchError` (`@/lib/utils/error`) is the legacy helper for the old axios shape; new code uses
  `handleApiFormError` plus `errorAtom`.
- Backend messages are shown as they come; the backend writes them for users. Never render a
  stack trace (FS06).
- A 401 never reaches the form: `apiFetch` refreshes once, retries, and clears the session on
  failure (`frontend-auth`).

## 6. Forms in dialogs

- The parent owns `open` and the edited `id` (`id === null` = create). The dialog component
  owns the form.
- The form stays mounted; a `useEffect` on `open` calls `form.reset(...)` with the loaded
  record or the empty values (accepted effect, FT05). While the record loads, the submit
  button shows "Memuat..." and stays disabled.
- Close only after `mutateAsync` resolves. A rejected mutation keeps the dialog open with the
  errors on the fields.
- On close, the parent clears the edited id: `onOpenChange={(open) => { setFormOpen(open); if (!open) setEditId(null); }}`.
- A dialog with an idempotency key resets the key on open (`form-component.md`).
- A confirmation without fields uses `ConfirmDialog`. A notice with one action uses
  `DialogAlert` (`@/components/ui/dialog/dialog.alert`).

## 7. Unsaved changes

Only the create-ticket page uses a page guard (`useBlocker` in
`features/ticket/components/ticket-create-page.tsx`). For a long page form (replenishment plan editor
size), use `useBlocker` from `@tanstack/react-router` with a shadcn `Dialog`, never
`window.confirm`:

```tsx
const isDirty = form.formState.isDirty && !form.formState.isSubmitSuccessful;
const blocker = useBlocker({
    shouldBlockFn: () => true,
    enableBeforeUnload: isDirty,
    disabled: !isDirty,
    withResolver: true,
});

<Dialog open={blocker.status === "blocked"}>
    <DialogContent>
        <DialogTitle>Perubahan belum disimpan</DialogTitle>
        <DialogDescription>Tinggalkan halaman tanpa menyimpan?</DialogDescription>
        <DialogFooter>
            <Button variant="outline" onClick={() => blocker.reset?.()}>Batal</Button>
            <Button variant="destructive" onClick={() => blocker.proceed?.()}>Tinggalkan</Button>
        </DialogFooter>
    </DialogContent>
</Dialog>
```

- Checked in react-router 1.170 `useBlocker.d.ts`: `shouldBlockFn`, `enableBeforeUnload`,
  `disabled`, `withResolver`, and the resolver `status` / `proceed` / `reset`.
- The browser shows its own dialog only for a tab close (`enableBeforeUnload`); it cannot be
  styled.
- Use the `useBlocker` guard for long page forms, as the create-ticket page does.
- A dialog with a free-text field (textarea or long text) guards unsaved input (DS-O05). Use the
  shared hook `useDiscardGuard({ dirty, busy, onClose })` (`components/ui/dialog/use-discard-guard.tsx`):
  - Pass `form.formState.isDirty` as `dirty`. A dialog with attachments also counts one or more
    files as dirty.
  - Wire `onOpenChange` to `Dialog`, `onInteractOutside` to `DialogContent`, and `onCancel` to
    "Batal". Render `confirm` inside the dialog.
  - While `busy`, no user action (Escape, X, Batal, outside click) closes the dialog. An outside click also does nothing while it is dirty.
  - When not busy, Escape, X, or "Batal" on a dirty dialog opens the `ConfirmDialog` "Buang isian?"
    with the verb "Buang". On a clean dialog they close it without a question.
