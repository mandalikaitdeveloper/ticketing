/** @vitest-environment jsdom */
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { useColumnPinning, usePinnedColumnLayout } from "@/components/ui/table/use-column-pinning";

describe("pin preferences", () => {
    beforeEach(() => localStorage.clear());
    test("saves per table, reloads saved pins and resets", () => {
        const first = renderHook(() => useColumnPinning("pin-a", true));
        act(() => first.result.current.setPinning({ start: ["code"], end: ["actions"] }));
        expect(JSON.parse(localStorage.getItem("pin-a-pinning")!)).toEqual({ start: ["code"], end: ["actions"] });
        first.unmount();
        const next = renderHook(() => useColumnPinning("pin-a", true));
        expect(next.result.current.pinning.start).toEqual(["code"]);
        const other = renderHook(() => useColumnPinning("pin-b", true));
        expect(other.result.current.pinning).toEqual({ start: [], end: [] });
        act(() => next.result.current.reset());
        expect(JSON.parse(localStorage.getItem("pin-a-pinning")!)).toEqual({ start: [], end: [] });
    });
    test("invalid saved state falls back safely", () => {
        localStorage.setItem("invalid-pinning", '{"start":[2],"end":[]}');
        const { result } = renderHook(() => useColumnPinning("invalid", true));
        expect(result.current.pinning).toEqual({ start: [], end: [] });
    });
    test("disabled persistence does not read or write saved state", () => {
        localStorage.setItem("session-pinning", '{"start":["old"],"end":[]}');
        const { result } = renderHook(() => useColumnPinning("session", false));
        expect(result.current.pinning.start).toEqual([]);
        act(() => result.current.setPinning({ start: ["name"], end: [] }));
        expect(JSON.parse(localStorage.getItem("session-pinning")!).start).toEqual(["old"]);
    });
    test("changing tableId loads its preferences without overwriting either table", () => {
        localStorage.setItem("second-pinning", '{"start":[],"end":["actions"]}');
        const hook = renderHook(({ id }) => useColumnPinning(id, true), { initialProps: { id: "first" } });
        act(() => hook.result.current.setPinning({ start: ["code"], end: [] }));
        hook.rerender({ id: "second" });
        expect(hook.result.current.pinning.end).toEqual(["actions"]);
        expect(JSON.parse(localStorage.getItem("first-pinning")!).start).toEqual(["code"]);
    });
});

describe("table default pins", () => {
    const defaults = { start: ["code", "name"], end: [] };
    const none = { start: [], end: [] };
    /** A viewport that starts wide or narrow and fires the `change` event on resize. */
    function stubViewport(wide: boolean) {
        let matches = wide;
        const listeners = new Set<() => void>();
        vi.stubGlobal("matchMedia", () => ({
            get matches() { return matches; },
            addEventListener: (_type: string, listener: () => void) => listeners.add(listener),
            removeEventListener: (_type: string, listener: () => void) => listeners.delete(listener),
        }));
        return (next: boolean) => act(() => { matches = next; listeners.forEach((listener) => listener()); });
    }
    beforeEach(() => localStorage.clear());
    afterEach(() => vi.unstubAllGlobals());
    test("apply when the browser has no saved pins", () => {
        const { result } = renderHook(() => useColumnPinning("fresh", true, defaults));
        expect(result.current.pinning).toEqual(defaults);
        expect(JSON.parse(localStorage.getItem("fresh-pinning")!)).toEqual(defaults);
    });
    test("merge once into pins saved before the table had a default", () => {
        localStorage.setItem("legacy-pinning", '{"start":[],"end":["actions"]}');
        const first = renderHook(() => useColumnPinning("legacy", true, defaults));
        expect(first.result.current.pinning).toEqual({ start: ["code", "name"], end: ["actions"] });
        act(() => first.result.current.setPinning({ start: [], end: [] }));
        first.unmount();
        const next = renderHook(() => useColumnPinning("legacy", true, defaults));
        expect(next.result.current.pinning).toEqual(none);
    });
    test("reset returns to the table default", () => {
        const { result } = renderHook(() => useColumnPinning("reset", true, defaults));
        act(() => result.current.setPinning({ start: [], end: ["actions"] }));
        act(() => result.current.reset());
        expect(result.current.pinning).toEqual(defaults);
    });
    test("apply without persistence", () => {
        const { result } = renderHook(() => useColumnPinning("session", false, defaults));
        expect(result.current.pinning).toEqual(defaults);
        expect(localStorage.getItem("session-pinning")).toBeNull();
    });
    test("hide the default pins on a narrow viewport, also after they were saved on a wide one", () => {
        const resize = stubViewport(true);
        const { result } = renderHook(() => useColumnPinning("rotate", true, defaults));
        expect(result.current.pinning).toEqual(defaults);
        resize(false);
        expect(result.current.pinning).toEqual(none);
        resize(true);
        expect(result.current.pinning).toEqual(defaults);
    });
    test("show the default pins later on a wide viewport when the first visit was narrow", () => {
        stubViewport(false);
        const narrow = renderHook(() => useColumnPinning("phone", true, defaults));
        expect(narrow.result.current.pinning).toEqual(none);
        act(() => narrow.result.current.reset());
        expect(narrow.result.current.pinning).toEqual(none);
        narrow.unmount();
        vi.unstubAllGlobals();
        const wide = renderHook(() => useColumnPinning("phone", true, defaults));
        expect(wide.result.current.pinning).toEqual(defaults);
    });
    test("keep hidden default pins when the table writes its normalized pins on a narrow viewport", () => {
        const resize = stubViewport(false);
        const { result } = renderHook(() => useColumnPinning("normalize", true, defaults));
        act(() => result.current.setPinning((saved) => ({ start: [...(saved.start ?? [])], end: [...(saved.end ?? []), "actions"] })));
        expect(result.current.pinning).toEqual({ start: [], end: ["actions"] });
        resize(true);
        expect(result.current.pinning).toEqual({ start: ["code", "name"], end: ["actions"] });
    });
    test("show a default column on a narrow viewport after the user pins it there", () => {
        const resize = stubViewport(false);
        const first = renderHook(() => useColumnPinning("chosen", true, defaults));
        act(() => first.result.current.setPinning((saved) => ({ start: [...(saved.start ?? []), "code"], end: saved.end })));
        expect(first.result.current.pinning).toEqual({ start: ["code"], end: [] });
        first.unmount();
        const next = renderHook(() => useColumnPinning("chosen", true, defaults));
        expect(next.result.current.pinning).toEqual({ start: ["code"], end: [] });
        resize(true);
        expect(next.result.current.pinning).toEqual({ start: ["name", "code"], end: [] });
    });
    test("show a default column on a narrow viewport after the user unpins and pins it again", () => {
        const resize = stubViewport(true);
        const { result } = renderHook(() => useColumnPinning("repin", true, defaults));
        act(() => result.current.setPinning((saved) => ({ start: (saved.start ?? []).filter((id) => id !== "code"), end: saved.end })));
        act(() => result.current.setPinning((saved) => ({ start: [...(saved.start ?? []), "code"], end: saved.end })));
        resize(false);
        expect(result.current.pinning).toEqual({ start: ["code"], end: [] });
    });
});

describe("pin layout measurement", () => {
    test("reserves space for sticky columns and the header, capped at half the scroll container", () => {
        const container = document.createElement("div");
        container.innerHTML = `<table><thead><tr>
            <th data-column-id="start" data-pin-side="start"></th>
            <th data-column-id="code" data-sticky-first-column></th>
            <th data-column-id="actions" data-pin-side="end"></th>
        </tr></thead></table>`;
        const width = vi.spyOn(container, "clientWidth", "get").mockReturnValue(500);
        const height = vi.spyOn(container, "clientHeight", "get").mockReturnValue(200);
        const header = container.querySelector("thead")!;
        vi.spyOn(header, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 0, 60));
        const columnWidths = [80, 40, 180];
        container.querySelectorAll("th").forEach((cell, index) => {
            vi.spyOn(cell, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, columnWidths[index], 30));
        });
        const ref = { current: container };
        renderHook(() => usePinnedColumnLayout(ref, { start: ["start"], end: ["actions"] }, "padding"));
        const padding = () => ["scroll-padding-inline-start", "scroll-padding-inline-end", "scroll-padding-top"]
            .map((property) => container.style.getPropertyValue(property));
        expect(padding()).toEqual(["120px", "180px", "60px"]);

        width.mockReturnValue(200);
        height.mockReturnValue(80);
        act(() => window.dispatchEvent(new Event("resize")));
        expect(padding()).toEqual(["100px", "100px", "40px"]);
    });

    test("uses rendered widths, refreshes offsets on resize and disconnects", () => {
        let resize: () => void = () => {};
        const disconnect = vi.fn();
        vi.stubGlobal("ResizeObserver", class {
            constructor(callback: () => void) { resize = callback; }
            observe() {}
            disconnect = disconnect;
        });
        const container = document.createElement("div");
        container.innerHTML = '<table><thead><tr><th data-column-id="code" data-pin-side="start"></th><th data-column-id="name" data-pin-side="start"></th></tr></thead><tbody><tr><td data-column-id="name" data-pin-side="start"></td></tr></tbody></table>';
        document.body.append(container);
        let width = 110;
        container.querySelectorAll("th").forEach((cell) => {
            vi.spyOn(cell, "getBoundingClientRect").mockImplementation(() => new DOMRect(0, 0, cell.dataset.columnId === "code" ? width : 250, 30));
        });
        const ref = { current: container };
        const hook = renderHook(() => usePinnedColumnLayout(ref, { start: ["code", "name"], end: [] }, "initial"));
        expect(container.querySelector("td")?.style.getPropertyValue("--column-pin-offset")).toBe("110px");
        width = 160;
        act(() => resize());
        expect(container.querySelector("td")?.style.getPropertyValue("--column-pin-offset")).toBe("160px");
        expect(container.querySelector("td")?.style.getPropertyValue("--column-pin-tint")).not.toBe("");
        hook.unmount();
        expect(disconnect).toHaveBeenCalled();
        container.remove();
        vi.unstubAllGlobals();
    });
    test("a group header cell takes the offset of its anchor leaf", () => {
        const container = document.createElement("div");
        container.innerHTML = '<table><thead><tr><th data-column-id="code" data-pin-side="start"></th><th data-column-id="wo" data-pin-side="start" data-pin-anchor="qty"></th></tr><tr><th data-column-id="qty" data-pin-side="start"></th></tr></thead></table>';
        document.body.append(container);
        container.querySelectorAll("th").forEach((cell) => {
            vi.spyOn(cell, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, cell.dataset.columnId === "code" ? 120 : 300, 30));
        });
        const hook = renderHook(() => usePinnedColumnLayout({ current: container }, { start: ["code", "qty"], end: [] }, "group"));
        expect(container.querySelector<HTMLElement>('[data-column-id="wo"]')?.style.getPropertyValue("--column-pin-offset")).toBe("120px");
        hook.unmount();
        container.remove();
    });
    test("does not measure or overwrite a nested table inside an expanded row", () => {
        const container = document.createElement("div");
        container.innerHTML = '<table><thead><tr><th data-column-id="code"></th><th data-column-id="name"></th></tr></thead><tbody><tr><td data-column-id="name" data-pin-side="start"><table><thead><tr><th data-column-id="code"></th></tr></thead><tbody><tr><td data-column-id="code" data-pin-side="start" style="--column-pin-offset:77px"></td></tr></tbody></table></td></tr></tbody></table>';
        document.body.append(container);
        container.querySelectorAll("th").forEach((cell, index) => {
            vi.spyOn(cell, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, index === 0 ? 110 : index === 1 ? 250 : 900, 30));
        });
        const hook = renderHook(() => usePinnedColumnLayout({ current: container }, { start: ["code", "name"], end: [] }, "nested"));
        expect(container.querySelector<HTMLTableCellElement>("tbody > tr > td")?.style.getPropertyValue("--column-pin-offset")).toBe("110px");
        expect(container.querySelector<HTMLTableCellElement>("td td")?.style.getPropertyValue("--column-pin-offset")).toBe("77px");
        hook.unmount();
        container.remove();
    });

});
