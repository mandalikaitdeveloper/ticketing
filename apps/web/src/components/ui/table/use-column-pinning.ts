import { useCallback, useEffect, useLayoutEffect, useState, type RefObject } from "react";
import type { ColumnPinningState, Updater } from "@tanstack/react-table";
import { getPinOffsets, isPinPreference, type PinPreference } from "./column-pinning";

const NO_PINS: PinPreference = { start: [], end: [] };
const WIDE_VIEWPORT = "(min-width: 768px)";

/** Pinned columns need room: default pins show from the `md` breakpoint up. */
function isWideViewport(): boolean {
    return typeof window === "undefined" || typeof window.matchMedia !== "function" || window.matchMedia(WIDE_VIEWPORT).matches;
}

/** Saved pins plus `hidden`: table default ids the user has not chosen, hidden on a narrow viewport. */
type PinState = { value: PinPreference; hidden: string[] };

const pinnedIds = (pins: Partial<ColumnPinningState>): Set<string> => new Set([...(pins.start ?? []), ...(pins.end ?? [])]);

function visiblePins({ value, hidden }: PinState, wide: boolean): PinPreference {
    if (wide || hidden.length === 0) return value;
    return { start: value.start.filter((id) => !hidden.includes(id)), end: value.end.filter((id) => !hidden.includes(id)) };
}

function defaultState(defaults: PinPreference | undefined): PinState {
    return defaults ? { value: defaults, hidden: [...defaults.start, ...defaults.end] } : { value: NO_PINS, hidden: [] };
}

/**
 * Saved pins, with the table default merged in once per browser. The `${key}-default` marker
 * holds the `hidden` ids; once it exists, the saved pins win.
 */
function readPreference(key: string | undefined, defaults?: PinPreference): PinState {
    let saved = NO_PINS;
    let marker: unknown = null;
    if (key && typeof window !== "undefined") {
        try {
            const raw = window.localStorage.getItem(key);
            const parsed: unknown = raw ? JSON.parse(raw) : null;
            if (isPinPreference(parsed)) saved = parsed;
            const rawMarker = window.localStorage.getItem(`${key}-default`);
            marker = rawMarker === null ? null : JSON.parse(rawMarker);
        } catch (error) {
            console.warn("Unable to read column pinning", error);
        }
    }
    if (marker !== null || !defaults) {
        const hidden = Array.isArray(marker) ? marker.filter((id): id is string => typeof id === "string") : [];
        return { value: saved, hidden };
    }
    const savedIds = pinnedIds(saved);
    return {
        value: {
            start: [...defaults.start.filter((id) => !savedIds.has(id)), ...saved.start],
            end: [...defaults.end.filter((id) => !savedIds.has(id)), ...saved.end],
        },
        hidden: [...defaults.start, ...defaults.end].filter((id) => !savedIds.has(id)),
    };
}

/**
 * Apply a pin change to what the user sees. On a narrow viewport, hidden default pins the change
 * does not name stay saved; a hidden id that the change pins becomes the user's choice.
 */
function applyPinChange(previous: PinState, next: Partial<ColumnPinningState>, wide: boolean): PinState {
    const nextIds = pinnedIds(next);
    const keep = wide ? [] : previous.hidden.filter((id) => !nextIds.has(id));
    const start = [...previous.value.start.filter((id) => keep.includes(id)), ...(next.start ?? [])];
    const end = [...previous.value.end.filter((id) => keep.includes(id)), ...(next.end ?? [])];
    const value = {
        start: [...new Set(start)].filter((id) => id !== "select"),
        end: [...new Set(end)].filter((id) => id !== "select" && !start.includes(id)),
    };
    const savedIds = pinnedIds(value);
    // A default id the user unpins is no longer a default: pinned again later, it is their choice.
    const hidden = wide ? previous.hidden.filter((id) => nextIds.has(id)) : keep.filter((id) => savedIds.has(id));
    return { value, hidden };
}

/** `defaultPinning` must be a stable reference (a module constant). */
export function useColumnPinning(tableId: string | undefined, persistState: boolean, defaultPinning?: PinPreference) {
    const key = persistState && tableId ? `${tableId}-pinning` : undefined;
    // Read after hydration; server and first client render have the same order.
    const [stored, setStored] = useState<PinState & { key: string | undefined; ready: boolean }>(() => ({ key: undefined, ...defaultState(undefined), ready: false }));
    const [wide, setWide] = useState(isWideViewport);
    const isReady = stored.ready && stored.key === key;
    useEffect(() => {
        if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
        const query = window.matchMedia(WIDE_VIEWPORT);
        const update = () => setWide(query.matches);
        update();
        query.addEventListener?.("change", update);
        return () => query.removeEventListener?.("change", update);
    }, []);
    useEffect(() => {
        setStored((current) => current.ready && current.key === key ? current : { key, ...readPreference(key, defaultPinning), ready: true });
    }, [key, defaultPinning]);
    useEffect(() => {
        if (!key || !isReady) return;
        try {
            window.localStorage.setItem(key, JSON.stringify(stored.value));
            if (defaultPinning) window.localStorage.setItem(`${key}-default`, JSON.stringify(stored.hidden));
        } catch (error) {
            console.warn("Unable to save column pinning", error);
        }
    }, [key, stored, isReady, defaultPinning]);
    const setPinning = useCallback((updater: Updater<ColumnPinningState>) => {
        setStored((current) => {
            const previous = current.ready && current.key === key ? current : readPreference(key, defaultPinning);
            const shown = visiblePins(previous, wide);
            const next = applyPinChange(previous, typeof updater === "function" ? updater(shown) : updater, wide);
            if (current.ready && current.key === key && JSON.stringify([current.value, current.hidden]) === JSON.stringify([next.value, next.hidden])) return current;
            return { key, ...next, ready: true };
        });
    }, [key, defaultPinning, wide]);
    const reset = useCallback(() => setStored({ key, ...defaultState(defaultPinning), ready: true }), [key, defaultPinning]);
    return { pinning: isReady ? visiblePins(stored, wide) : NO_PINS, isReady, setPinning, reset };
}

export function usePinnedColumnLayout<TData>(containerRef: RefObject<HTMLDivElement | null>, pins: PinPreference, revision: string, data?: TData[]): void {
    const start = pins.start.join("\u0000");
    const end = pins.end.join("\u0000");
    useLayoutEffect(() => {
        const container = containerRef.current;
        if (!container) return;
        const grid = container.querySelector("table");
        if (!grid) return;
        const header = grid.tHead;
        const measure = () => {
            const widths = new Map<string, number>();
            let stickyFirstWidth = 0;
            const headers = grid.querySelectorAll<HTMLElement>(":scope > thead [data-column-id]");
            headers.forEach((cell) => {
                const id = cell.dataset.columnId;
                if (!id) return;
                const width = cell.getBoundingClientRect().width;
                widths.set(id, width);
                if (cell.hasAttribute("data-sticky-first-column")) stickyFirstWidth = width;
            });
            const offsets = getPinOffsets({ start: start ? start.split("\u0000") : [], end: end ? end.split("\u0000") : [] }, [...widths.keys()], widths);
            const stickyWidths = { start: stickyFirstWidth, end: 0 };
            offsets.forEach(({ side }, id) => {
                stickyWidths[side] += widths.get(id) ?? 0;
            });
            const halfWidth = container.clientWidth / 2;
            const headerHeight = header?.getBoundingClientRect().height ?? 0;
            container.style.setProperty("scroll-padding-inline-start", `${Math.min(stickyWidths.start, halfWidth)}px`);
            container.style.setProperty("scroll-padding-inline-end", `${Math.min(stickyWidths.end, halfWidth)}px`);
            container.style.setProperty("scroll-padding-top", `${Math.min(headerHeight, container.clientHeight / 2)}px`);
            grid.querySelectorAll<HTMLElement>(":scope > thead [data-column-id], :scope > tbody > tr > [data-column-id]").forEach((cell) => {
                // A pinned group header cell takes the offset of the leaf it starts from (data-pin-anchor).
                const offset = offsets.get(cell.dataset.pinAnchor ?? cell.dataset.columnId ?? "");
                if (offset) {
                    cell.style.setProperty("--column-pin-offset", `${offset.offset}px`);
                    // The opaque card layer sits behind the existing semantic row tint.
                    cell.style.setProperty("--column-pin-tint", window.getComputedStyle(cell).backgroundColor);
                } else {
                    cell.style.removeProperty("--column-pin-offset");
                    cell.style.removeProperty("--column-pin-tint");
                }
            });
        };
        measure();
        const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : undefined;
        grid.querySelectorAll(":scope > thead [data-column-id]").forEach((cell) => observer?.observe(cell));
        if (header) observer?.observe(header);
        observer?.observe(container);
        window.addEventListener("resize", measure);
        return () => {
            observer?.disconnect();
            window.removeEventListener("resize", measure);
        };
    }, [containerRef, start, end, revision, data]);
}
