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
    // An issue on an array item ("helper_ids.1") goes to the field of the array.
    const mapPath = (path: string | Array<string | number>) => {
        const parts = Array.isArray(path) ? path : path.split(".");
        return fieldMap[parts.join(".")] ?? fieldMap[String(parts[0])] ?? null;
    };
    if (!handleApiFormError(error, setError, { mapPath })) {
        setError("root", { message: "Perubahan tidak dapat disimpan. Coba lagi." });
    }
}
