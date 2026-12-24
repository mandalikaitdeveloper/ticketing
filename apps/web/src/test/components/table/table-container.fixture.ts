import { vi } from "vitest";

export function stubTableContainerWidth(width: number) {
    vi.stubGlobal("ResizeObserver", class {
        constructor(private readonly callback: ResizeObserverCallback) {}
        observe(target: Element) {
            this.callback([{
                target,
                contentRect: new DOMRect(0, 0, width),
                borderBoxSize: [],
                contentBoxSize: [],
                devicePixelContentBoxSize: [],
            }], this);
        }
        unobserve() {}
        disconnect() {}
    });
}
