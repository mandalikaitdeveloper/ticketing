/** @vitest-environment jsdom */
import { describe, expect, test, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import type { ResponseCalendarEntryDTO } from "@ticketing/shared/it-calendar/it-calendar.schema";
import { CalendarWeekAgenda } from "@/features/it-calendar/components/calendar-week-agenda";
import { CalendarDayDialog } from "@/features/it-calendar/components/calendar-day-dialog";

// QA r2: at 375 px the day cards of /it-calendar grew to 942 px, because of one long ticket title, and <main> scrolled
// sideways. jsdom has no layout, so these tests pin the class contract that keeps a card inside the viewport:
//   - the grid tracks are `minmax(0, 1fr)` (an `auto` track grows to the min-content of a `whitespace-nowrap` button),
//   - the card and the bar can shrink (`min-w-0`, `max-w-full`),
//   - the title is cut by CSS (`truncate`) while the whole title stays in the DOM, so it is the accessible name.
// QA checks the real layout in the browser at 375 px.
const LONG_TITLE = "Perbaikan printer gudang utama lantai tiga yang rusak sejak minggu lalu dan belum ada suku cadang pengganti dari vendor";

const entry: ResponseCalendarEntryDTO = {
    title: LONG_TITLE,
    department: null,
    assignee: { id: "11111111-1111-4111-8111-111111111111", name: "Rani Pratama" },
    helpers: [],
    label: "scheduled",
    start_date: "2027-01-13",
    end_date: "2027-01-13",
    can_open: false,
    detail: null,
};

const WEEK = { from: "2027-01-11", to: "2027-01-17" };

describe("the phone agenda keeps a long title inside the viewport", () => {
    function setup() {
        return render(
            <CalendarWeekAgenda entries={[entry]} holidays={[]} window={WEEK} today="2027-01-13" onOpenEntry={vi.fn()} onOpenDay={vi.fn()} />,
        );
    }

    test("the agenda grid and the bar list use a shrinkable track", () => {
        const { container } = setup();
        const agenda = container.querySelector("[data-view=agenda]") as HTMLElement;
        expect(agenda.className).toContain("grid-cols-[minmax(0,1fr)]");
        const barList = container.querySelector("section .mt-2") as HTMLElement;
        expect(barList.className).toContain("grid-cols-[minmax(0,1fr)]");
    });

    test("every day card can shrink", () => {
        const { container } = setup();
        for (const section of container.querySelectorAll("section")) expect(section.className).toContain("min-w-0");
    });

    test("the bar cannot be wider than its card, and the title is cut by CSS only", () => {
        setup();
        const bar = screen.getByRole("button", { name: new RegExp(LONG_TITLE) });
        expect(bar.className).toContain("min-w-0");
        expect(bar.className).toContain("max-w-full");
        const title = screen.getByText(new RegExp(`^${LONG_TITLE}`));
        expect(title.className).toContain("truncate");
        // The whole title is in the DOM and in the accessible name: nothing is cut in the text.
        expect(bar.textContent).toContain(LONG_TITLE);
    });
});

describe("the day dialog keeps a long title inside the dialog", () => {
    test("its bar list uses a shrinkable track", () => {
        render(
            <CalendarDayDialog date="2027-01-13" entries={[entry]} holidays={[]} onOpenEntry={vi.fn()} onClose={vi.fn()} />,
        );
        const list = screen.getByRole("list");
        expect(list.className).toContain("grid-cols-[minmax(0,1fr)]");
    });
});
