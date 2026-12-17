import type { FieldValues, Path, UseFormSetError } from "react-hook-form";
import { ApiClientError } from "@/lib/api";
import { handleApiFormError } from "@/lib/utils/error";

export interface AssignmentDialogProps {
    onClose: () => void;
    onCloseAutoFocus?: (event: Event) => void;
    onMissing?: () => void;
}

export function assignmentFormError<Fields extends FieldValues>(
    error: unknown, setError: UseFormSetError<Fields>, onClose: () => void, onMissing?: () => void,
    fieldMap: Readonly<Record<string, Path<Fields>>> = {},
) {
    if (error instanceof ApiClientError) {
        if (error.status === 403) return;
        if (error.status === 404) {
            onClose();
            onMissing?.();
            return;
        }
        if (error.status === 409) {
            onClose();
            return;
        }
    }
    if (!handleApiFormError(error, setError, { mapPath: (path) => fieldMap[Array.isArray(path) ? path.join(".") : path] ?? null })) {
        setError("root", { message: "Perubahan tidak dapat disimpan. Coba lagi." });
    }
}
