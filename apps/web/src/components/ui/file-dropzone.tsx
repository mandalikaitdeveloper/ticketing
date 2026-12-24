import { useEffect, useId, useRef } from "react";
import { Paperclip, Plus, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn, formatNumber } from "@/lib/utils";
import { FormLabel } from "@/components/ui/form/form-label";

export function FileDropzone({ label, accept, files, disabled, help, error, compact, maxFiles, onAdd, onRemove }: {
    label: string; accept: string; files: readonly File[]; disabled?: boolean; help: string; error?: string;
    compact?: boolean; maxFiles: number;
    onAdd: (files: readonly File[]) => void; onRemove: (index: number) => void;
}) {
    const input = useRef<HTMLInputElement>(null);
    const group = useRef<HTMLFieldSetElement>(null);
    const id = useId();
    const full = compact && files.length >= maxFiles;

    useEffect(() => {
        if (compact && (files.length || error)) group.current?.scrollIntoView({ block: "nearest" });
    }, [compact, files.length, error]);

    return (
        <fieldset ref={group} disabled={disabled} aria-describedby={`${id}-help${error ? ` ${id}-error` : ""}`} className="min-w-0 space-y-2">
            <FormLabel as="legend" className={compact ? "sr-only" : undefined}>{label}</FormLabel>
            <div className={cn("space-y-2 rounded-md border border-dashed border-border bg-card p-3", compact && "max-sm:px-2")}
                onDragOver={(event) => event.preventDefault()} onDrop={(event) => {
                    event.preventDefault();
                    if (!disabled) onAdd(Array.from(event.dataTransfer.files));
                }}>
                <Input ref={input} tabIndex={-1} type="file" className="hidden" multiple accept={accept} disabled={disabled}
                    onChange={(event) => {
                        onAdd(Array.from(event.target.files ?? []));
                        event.target.value = "";
                    }} />
                <div className="flex flex-wrap items-center justify-between gap-1">
                    {compact && <FormLabel as="div" className="flex items-center gap-1">
                        <Paperclip aria-hidden="true" className="size-4 text-muted-foreground" />
                        {label}
                        <span role="status" className="text-xs font-medium tabular-nums text-muted-foreground">
                            <span className="sr-only">{label} </span>({files.length}/{maxFiles})
                        </span>
                    </FormLabel>}
                    <Button type="button" variant="outline" size="sm" disabled={disabled || full}
                        className={compact ? "gap-1 px-2 text-primary max-lg:min-h-11 max-[350px]:px-1" : undefined}
                        aria-describedby={`${id}-help`} onClick={() => input.current?.click()}>
                        {compact ? <><Plus aria-hidden="true" /> Tambah File</> : <><Upload aria-hidden="true" /> Pilih File</>}
                    </Button>
                </div>
                <p id={`${id}-help`} className="text-xs text-muted-foreground">
                    {compact && <span className="max-lg:hidden">Seret file ke sini. </span>}{help}
                </p>
            </div>
            {files.length > 0 && <ul className="divide-y rounded-md border">
                {files.map((file, index) => (
                    <li key={`${file.name}-${file.lastModified}-${index}`} className="flex items-center justify-between gap-2 p-2">
                        <span className="min-w-0 wrap-anywhere text-sm">{file.name}<small className="block text-muted-foreground">{formatNumber(Math.max(1, Math.ceil(file.size / 1024)))} KB</small></span>
                        <Button type="button" variant="ghost" size="sm" disabled={disabled}
                            className={compact ? "max-lg:min-h-11" : undefined}
                            aria-label={`Keluarkan ${file.name}`} onClick={() => onRemove(index)}>Keluarkan</Button>
                    </li>
                ))}
            </ul>}
            {error && <p role="alert" id={`${id}-error`} className="wrap-anywhere text-sm text-destructive">{error}</p>}
        </fieldset>
    );
}
