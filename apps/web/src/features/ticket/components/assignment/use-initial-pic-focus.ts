import { useEffect, useRef, type FocusEvent } from "react";

export function useInitialPicFocus(showPic: boolean, picDisabled: boolean) {
    const dialogContent = useRef<HTMLDivElement>(null);
    const picField = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (!showPic || picDisabled || !dialogContent.current) return;
        const keepInitialFocus = document.activeElement === dialogContent.current;
        dialogContent.current = null;
        if (keepInitialFocus) picField.current?.querySelector<HTMLButtonElement>('button[role="combobox"]')?.focus();
    }, [showPic, picDisabled]);

    function onBlur(event: FocusEvent<HTMLDivElement>) {
        if (event.target === dialogContent.current) dialogContent.current = null;
    }

    function onOpenAutoFocus(event: Event) {
        if (!showPic || !(event.target instanceof HTMLDivElement)) return;
        event.preventDefault();
        const pic = picField.current?.querySelector<HTMLButtonElement>('button[role="combobox"]:enabled');
        dialogContent.current = pic ? null : event.target;
        (pic ?? event.target).focus();
    }

    return { picField, onBlur, onOpenAutoFocus };
}
