import { useId, useRef } from "react";
import { Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatNumber } from "@/lib/utils";

export function FileDropzone({ label, accept, files, disabled, help, error, onAdd, onRemove }: {
    label: string; accept: string; files: readonly File[]; disabled?: boolean; help: string; error?: string;
    onAdd: (files: readonly File[]) => void; onRemove: (index: number) => void;
}) {
    const input = useRef<HTMLInputElement>(null);
    const id = useId();
    return (
        <fieldset disabled={disabled} aria-describedby={`${id}-help${error ? ` ${id}-error` : ""}`} className="space-y-2">
            <legend className="text-sm font-semibold">{label}</legend>
            <div className="space-y-2 rounded-md border border-dashed border-border bg-card p-3"
                onDragOver={(event) => event.preventDefault()} onDrop={(event) => {
                    event.preventDefault();
                    if (!disabled) onAdd(Array.from(event.dataTransfer.files));
                }}>
                <Input ref={input} tabIndex={-1} type="file" className="hidden" multiple accept={accept} disabled={disabled}
                    onChange={(event) => {
                        onAdd(Array.from(event.target.files ?? []));
                        event.target.value = "";
                    }} />
                <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={() => input.current?.click()}>
                    <Upload aria-hidden="true" /> Pilih File
                </Button>
                <p id={`${id}-help`} className="text-xs text-muted-foreground">{help}</p>
            </div>
            {files.length > 0 && <ul className="divide-y rounded-md border">
                {files.map((file, index) => (
                    <li key={`${file.name}-${file.lastModified}-${index}`} className="flex items-center justify-between gap-2 p-2">
                        <span className="min-w-0 break-words text-sm">{file.name}<small className="block text-muted-foreground">{formatNumber(Math.max(1, Math.ceil(file.size / 1024)))} KB</small></span>
                        <Button type="button" variant="ghost" size="sm" disabled={disabled}
                            aria-label={`Keluarkan ${file.name}`} onClick={() => onRemove(index)}>Keluarkan</Button>
                    </li>
                ))}
            </ul>}
            {error && <p role="alert" id={`${id}-error`} className="text-sm text-destructive">{error}</p>}
        </fieldset>
    );
}
