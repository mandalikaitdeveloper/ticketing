import { useRef, useState } from "react";

/**
 * Radix opens a tooltip on every focus of its trigger. When a menu or a dialog closes, the shell returns the focus to the
 * opener by code: the tooltip then opens without a pointer or a key and stays (QA r4). Spread `tooltipProps` on `Tooltip` and
 * call `markFocusReturn` from `onCloseAutoFocus`. The next hover, or a blur of the trigger, makes the tooltip work again.
 * The focus return itself is kept.
 */
export function useTooltipFocusReturn() {
    const [open, setOpen] = useState(false);
    const returning = useRef(false);
    return {
        tooltipProps: {
            open,
            onOpenChange: (next: boolean) => {
                if (next && returning.current) return;
                setOpen(next);
            },
        },
        triggerProps: {
            onPointerEnter: () => { returning.current = false; },
            onBlur: () => { returning.current = false; },
        },
        markFocusReturn: () => {
            returning.current = true;
            setOpen(false);
        },
    };
}
