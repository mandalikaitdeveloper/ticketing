import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

/** One filter select of a ticket list: an "all" item, then the options with their labels. */
export function FilterSelect<Value extends string>({ label, allLabel, value, options, labels, onChange, all = true, disabled, prefix = false }: {
    label: string;
    allLabel: string;
    prefix?: boolean;
    value?: Value;
    options: readonly Value[];
    labels: Readonly<Record<Value, string>>;
    onChange: (value?: Value) => void;
    all?: boolean;
    disabled?: boolean;
}) {
    return (
        <Select value={value ?? "all"} onValueChange={(next) => onChange(options.find((option) => option === next))} disabled={disabled}>
            <SelectTrigger className="w-full bg-card sm:w-auto sm:min-w-32" aria-label={label}>
                <SelectValue>{value ? `${prefix ? `${label}: ` : ""}${labels[value]}` : allLabel}</SelectValue>
            </SelectTrigger>
            <SelectContent>
                {all && <SelectItem value="all">{allLabel}</SelectItem>}
                {options.map((option) => <SelectItem key={option} value={option}>{labels[option]}</SelectItem>)}
            </SelectContent>
        </Select>
    );
}
