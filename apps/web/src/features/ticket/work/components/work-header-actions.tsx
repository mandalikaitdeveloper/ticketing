import { Button } from "@/components/ui/button";
import type { WorkHeaderEntry, WorkHeaderKind } from "../work-actions";

/**
 * The work buttons of the ticket detail header. One entry is primary at most (DS-B01). A refused close shows disabled,
 * and its moment text sits under the buttons. The server decides the flag; the web reads no clock.
 */
export function WorkHeaderActions({ entries, onOpen }: {
    entries: readonly WorkHeaderEntry[];
    onOpen: (kind: WorkHeaderKind, trigger: HTMLButtonElement) => void;
}) {
    const helper = entries.find((entry) => entry.disabledText)?.disabledText;
    return (
        <>
            {entries.map(({ kind, label, primary, disabledText }) => (
                <Button key={kind} type="button" variant={primary ? "default" : "outline"} disabled={disabledText !== undefined}
                    onClick={(event) => onOpen(kind, event.currentTarget)}>{label}</Button>
            ))}
            {helper && <p className="basis-full text-right text-xs text-muted-foreground">{helper}</p>}
        </>
    );
}
