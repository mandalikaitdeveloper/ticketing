import { FileDropzone } from "@/components/ui/file-dropzone";
import { TICKET_ATTACHMENT_MAX_FILES } from "@ticketing/shared/ticket/ticket.schema";
import { attachmentError, TICKET_ATTACHMENT_ACCEPT } from "../attachment-files";

export function TicketAttachmentsField({ files, error, disabled, onChange, onError }: {
    files: readonly File[]; error?: string; disabled: boolean;
    onChange: (files: File[]) => void; onError: (message: string | undefined) => void;
}) {
    return (
        <FileDropzone label="Lampiran" accept={TICKET_ATTACHMENT_ACCEPT} files={files} error={error} disabled={disabled}
            help={`Seret file ke sini atau pilih file. Maksimal ${TICKET_ATTACHMENT_MAX_FILES} file PDF, JPG, PNG, atau TXT, 5 MB per file.`}
            onAdd={(added) => {
                const next = [...files, ...added];
                const problem = attachmentError(next);
                onError(problem ?? undefined);
                if (!problem) onChange(next);
            }}
            onRemove={(index) => {
                onChange(files.filter((_file, current) => index !== current));
                onError(undefined);
            }} />
    );
}
