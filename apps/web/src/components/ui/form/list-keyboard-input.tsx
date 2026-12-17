import { CommandInput } from "@/components/ui/command";

/**
 * A list without search still needs a focus target inside it. Without one, focus stays on the popover content and
 * cmdk never sees the keys (QA r2). This input is hidden from the eye, not from the keyboard: it takes focus when the
 * list opens, cmdk reads ArrowUp, ArrowDown, Home, End, and Enter from it, and Space picks the active option.
 * Its name comes from the `label` of the surrounding `Command` (cmdk points `aria-labelledby` there, and that wins
 * over `aria-label`); the same label names the list, which cmdk would call "Suggestions".
 */
export function ListKeyboardInput() {
    return (
        <div className="sr-only">
            <CommandInput
                readOnly
                autoFocus
                value=""
                onValueChange={() => undefined}
                onKeyDown={(event) => {
                    if (event.key !== " ") return;
                    event.preventDefault();
                    event.currentTarget.closest("[cmdk-root]")?.querySelector<HTMLElement>("[cmdk-item][aria-selected=true]")?.click();
                }}
            />
        </div>
    );
}
