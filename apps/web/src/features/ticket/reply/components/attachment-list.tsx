import { useRef, useState } from "react";
import { useSetAtom } from "jotai";
import type { ResponseTicketAttachmentDTO } from "@ticketing/shared/ticket/ticket.schema";
import { Button } from "@/components/ui/button";
import { ApiClientError } from "@/lib/api";
import { formatNumber, ParseDate } from "@/lib/utils";
import { errorAtom } from "@/shared/store";
import { downloadAttachment } from "../open-attachment";
import { useAttachmentLink } from "../use.reply";
import { PhotoViewerDialog } from "./photo-viewer-dialog";
import type { ReplyDeleteTarget } from "./reply-delete-dialog";

export function AttachmentList({ number, files, onRemove }: {
    number: number;
    files: readonly ResponseTicketAttachmentDTO[];
    onRemove: (target: ReplyDeleteTarget, trigger: HTMLButtonElement) => void;
}) {
    const getLink = useAttachmentLink(number);
    const showError = useSetAtom(errorAtom);
    const pending = useRef(new Set<string>());
    const [opening, setOpening] = useState<readonly string[]>([]);
    const [photo, setPhoto] = useState<{ file: ResponseTicketAttachmentDTO; url?: string; failed: boolean } | null>(null);
    const [forbidden, setForbidden] = useState<ApiClientError>();

    if (forbidden) throw forbidden;

    async function openFile(file: ResponseTicketAttachmentDTO) {
        if (!file.original_name || pending.current.has(file.id)) return;
        const isPhoto = file.kind === "jpg" || file.kind === "png";
        const tab = file.kind === "pdf" ? window.open("about:blank", "_blank") : null;
        if (file.kind === "pdf" && !tab) {
            showError({ message: "Browser memblokir jendela baru. Izinkan pop-up untuk membuka file." });
            return;
        }
        if (tab) tab.opener = null;
        if (isPhoto) setPhoto({ file, failed: false });
        pending.current.add(file.id);
        setOpening([...pending.current]);
        try {
            const url = await getLink(file.id);
            if (isPhoto) setPhoto((current) => current?.file.id === file.id ? { ...current, url } : current);
            else if (tab && !tab.closed) tab.location.replace(url);
            else if (file.kind === "txt") downloadAttachment(url, file.original_name);
        } catch (error) {
            tab?.close();
            if (error instanceof ApiClientError && error.status === 403) {
                setForbidden(error);
            } else if (error instanceof ApiClientError && error.status === 404) {
                setPhoto((current) => current?.file.id === file.id ? null : current);
            } else if (isPhoto) {
                setPhoto((current) => current?.file.id === file.id ? { ...current, failed: true } : current);
            } else {
                showError({ message: "File tidak dapat dibuka. Coba lagi." });
            }
        } finally {
            pending.current.delete(file.id);
            setOpening([...pending.current]);
        }
    }

    if (!files.length) return null;
    return (
        <>
            <ul className="divide-y rounded-md border">
                {files.map((file) => file.deleted_at || file.original_name === null ? (
                    <li key={file.id} className="p-2 text-sm text-muted-foreground">
                        Lampiran dihapus {file.deleted_at && <span className="block text-xs">{ParseDate(file.deleted_at)}</span>}
                    </li>
                ) : (
                    <li key={file.id} className="flex flex-wrap items-center justify-between gap-2 p-2">
                        <span className="min-w-0 break-words text-sm font-medium">{file.original_name}
                            <small className="block font-normal text-muted-foreground">{file.kind.toUpperCase()} · {formatNumber(Math.max(1, Math.ceil(file.size_bytes / 1024)))} KB</small>
                        </span>
                        <span className="flex flex-wrap gap-1">
                            <Button type="button" size="sm" variant="outline" disabled={opening.includes(file.id)}
                                aria-label={`${file.kind === "txt" ? "Unduh" : "Buka"} ${file.original_name}`}
                                onClick={() => void openFile(file)}>
                                {opening.includes(file.id) ? "Membuka..." : file.kind === "txt" ? "Unduh" : "Buka"}
                            </Button>
                            {file.removable && <Button type="button" size="sm" variant="ghost" aria-label={`Hapus ${file.original_name}`}
                                onClick={(event) => {
                                    if (file.original_name) onRemove({ kind: "attachment", id: file.id, label: file.original_name }, event.currentTarget);
                                }}>Hapus</Button>}
                        </span>
                    </li>
                ))}
            </ul>
            {photo && <PhotoViewerDialog key={photo.file.id} name={photo.file.original_name ?? "Foto"} url={photo.url}
                failed={photo.failed} onRetry={() => void openFile(photo.file)} onClose={() => setPhoto(null)} />}
        </>
    );
}
