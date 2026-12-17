import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import type { WorkAction, WorkMenuEntry } from "../work-actions";

/** The work entries of a row menu. A refused close shows disabled, with the moment as its text (D1, D4). */
export function WorkMenuItems({ entries, onSelect }: { entries: readonly WorkMenuEntry[]; onSelect: (action: WorkAction) => void }) {
    return entries.map(({ action, label, disabledText }) => (
        <DropdownMenuItem key={action} disabled={disabledText !== undefined} onSelect={() => onSelect(action)}>
            <span className="flex flex-col">
                {label}
                {disabledText && <span className="text-xs font-normal text-muted-foreground">{disabledText}</span>}
            </span>
        </DropdownMenuItem>
    ));
}
