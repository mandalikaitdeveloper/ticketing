
import * as React from "react";
import { Controller, type Control, type FieldPath, type FieldValues } from "react-hook-form";
import { cn } from "@/lib/utils";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import {
    Command,
    CommandGroup,
    CommandItem,
    CommandInput,
    CommandEmpty,
    CommandList,
} from "@/components/ui/command";
import { Check, ChevronsUpDown, Loader2, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";

export type Option = {
    value: string | number;
    label: string;
    description?: string;
    disabled?: boolean;
};

type MultiSelectFormProps<TFieldValues extends FieldValues> = {
    name: FieldPath<TFieldValues>;
    control: Control<TFieldValues>;
    label?: React.ReactNode;
    error?: { message?: string };
    description?: string;
    options?: Option[];
    className?: string;
    placeholder?: string;
    required?: boolean;
    isLoading?: boolean;
    canSearching?: boolean;
    disabled?: boolean;
};

type MultiSelectFieldProps = Omit<MultiSelectFormProps<FieldValues>, "control" | "name"> & {
    id: string;
    value: unknown;
    onChange: (next: (string | number)[]) => void;
};

export function MultiSelectForm<TFieldValues extends FieldValues>({
    name,
    control,
    ...props
}: MultiSelectFormProps<TFieldValues>) {
    return (
        <Controller
            name={name}
            control={control}
            render={({ field }) => <MultiSelectField id={name} value={field.value} onChange={field.onChange} {...props} />}
        />
    );
}

// The state lives here, not in the Controller render callback: a hook in a render callback breaks the rules of hooks.
function MultiSelectField({
    id,
    value,
    onChange,
    label,
    error,
    description,
    options = [],
    placeholder = "Pilih opsi...",
    required = false,
    className,
    isLoading = false,
    canSearching = true,
    disabled = false,
}: MultiSelectFieldProps) {
    const [open, setOpen] = React.useState(false);
    const [search, setSearch] = React.useState("");
    // A loading field is as locked as a disabled one: a removal before the options load can drop a saved item.
    const isDisabled = isLoading || disabled;

    const handleOpenChange = (next: boolean) => {
        setOpen(next);
        if (!next) setSearch("");
    };

    const selectedValues: (string | number)[] = Array.isArray(value) ? value : [];

    const handleSelect = (next: string | number) => {
        if (isDisabled) return;
        const isSelected = selectedValues.some((v) => String(v) === String(next));
        if (isSelected) {
            onChange(selectedValues.filter((v) => String(v) !== String(next)));
        } else {
            onChange([...selectedValues, next]);
        }
    };

    const handleRemove = (e: React.MouseEvent | React.KeyboardEvent, removed: string | number) => {
        e.stopPropagation();
        if (isDisabled) return;
        onChange(selectedValues.filter((v) => String(v) !== String(removed)));
    };

    // The badge sits inside the trigger Button, so a nested button is invalid HTML. The span takes focus and the keys of a button.
    const handleRemoveKey = (e: React.KeyboardEvent, removed: string | number) => {
        if (e.key !== "Enter" && e.key !== " ") return;
        e.preventDefault();
        handleRemove(e, removed);
    };

    const filteredOptions = canSearching
        ? options.filter((opt) => opt.label.toLowerCase().includes(search.toLowerCase()))
        : options;

    return (
        <div className={cn("w-full space-y-1.5", className)}>
            {label && (
                <label htmlFor={id} className="block uppercase text-[10px] font-extrabold text-muted-foreground">
                    {label}
                    {required && <span className="text-destructive ml-1">*</span>}
                </label>
            )}

            <Popover open={open} onOpenChange={handleOpenChange} modal={true}>
                <PopoverTrigger asChild>
                    <Button
                        id={id}
                        variant="outline"
                        role="combobox"
                        aria-expanded={open}
                        disabled={isDisabled}
                        className={cn(
                            "relative w-full justify-between items-center min-h-[36px] h-auto px-3 border-border shadow-none font-medium hover:bg-transparent text-sm focus:ring-1 focus:ring-primary/40",
                            error && "border-destructive focus-visible:ring-destructive",
                        )}
                    >
                        <div className="flex flex-wrap items-center gap-1.5 w-full mr-4 pr-1">
                            {selectedValues.length > 0 ? (
                                selectedValues.map((val) => {
                                    const opt = options.find((o) => String(o.value) === String(val));
                                    const text = opt?.label ?? String(val);
                                    return (
                                        <Badge
                                            variant="secondary"
                                            key={val}
                                            className="px-2 py-0.5 rounded-sm font-medium truncate max-w-[150px] bg-muted/80 hover:bg-muted"
                                        >
                                            <span className="truncate">{text}</span>
                                            <span
                                                role="button"
                                                aria-label={`Hapus ${text}`}
                                                aria-disabled={isDisabled || undefined}
                                                tabIndex={isDisabled ? -1 : 0}
                                                className="ml-1 rounded-sm opacity-60 hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary shrink-0 cursor-pointer"
                                                onClick={(e) => handleRemove(e, val)}
                                                onKeyDown={(e) => handleRemoveKey(e, val)}
                                            >
                                                <X className="h-3 w-3" aria-hidden="true" />
                                            </span>
                                        </Badge>
                                    );
                                })
                            ) : (
                                <span className="text-muted-foreground mr-auto">{placeholder}</span>
                            )}
                        </div>
                        <div className="flex items-center absolute right-3 shrink-0">
                            {isLoading ? (
                                <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                            ) : (
                                <ChevronsUpDown className="h-4 w-4 opacity-50 shrink-0" />
                            )}
                        </div>
                    </Button>
                </PopoverTrigger>

                <PopoverContent
                    align="start"
                    side="bottom"
                    sideOffset={4}
                    className="w-full p-0 max-h-[min(320px,calc(100vh-120px))] overflow-hidden"
                    style={{
                        width: "var(--radix-popover-trigger-width)",
                    }}
                >
                    <Command shouldFilter={false} className="h-full" label={typeof label === "string" ? label : placeholder}>
                        {canSearching && (
                            <div className="sticky top-0 z-10 bg-popover">
                                <CommandInput placeholder="Cari..." value={search} onValueChange={setSearch} autoFocus />
                            </div>
                        )}

                        <CommandList className="max-h-65 overflow-y-auto overscroll-contain" label={typeof label === "string" ? label : placeholder}>
                            <CommandEmpty>Tidak ada hasil</CommandEmpty>

                            <CommandGroup>
                                {filteredOptions.length === 0 && !canSearching && (
                                    <div className="py-6 text-center text-sm">Tidak ada opsi</div>
                                )}
                                {filteredOptions.map((option) => {
                                    const isSelected = selectedValues.some((v) => String(v) === String(option.value));
                                    return (
                                        <CommandItem
                                            key={option.value}
                                            value={String(option.value)}
                                            disabled={option.disabled}
                                            onSelect={() => handleSelect(option.value)}
                                            className="flex flex-col items-start cursor-pointer hover:bg-muted"
                                        >
                                            <div className="flex items-center w-full">
                                                <div
                                                    className={cn(
                                                        "mr-2 h-4 w-4 flex items-center justify-center rounded-sm border shrink-0 transition-all",
                                                        isSelected
                                                            ? "bg-primary border-primary text-primary-foreground"
                                                            : "border-border opacity-50",
                                                    )}
                                                >
                                                    {isSelected && <Check className="h-3 w-3 shrink-0" />}
                                                </div>
                                                <span className="font-medium text-[13px]">{option.label}</span>
                                            </div>
                                            {option.description && (
                                                <span className="text-[11px] font-medium text-muted-foreground ml-6 mt-0.5 max-w-[85%] truncate">
                                                    {option.description}
                                                </span>
                                            )}
                                        </CommandItem>
                                    );
                                })}
                            </CommandGroup>
                        </CommandList>
                    </Command>
                </PopoverContent>
            </Popover>

            {error?.message && <p role="alert" className="text-xs text-destructive mt-1.5">{error.message}</p>}

            {description && !error && (
                <p className="text-[11.5px] text-muted-foreground mt-1.5 leading-relaxed">{description}</p>
            )}
        </div>
    );
}
