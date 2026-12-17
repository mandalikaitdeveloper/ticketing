// @vitest-environment jsdom
import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PageTitleProvider, useCurrentPageTitle, usePageTitle } from "@/components/providers/page-title";

function Crumb() {
    return <nav aria-label="crumb">{useCurrentPageTitle()}</nav>;
}
function Detail() {
    usePageTitle("TKT-2");
    return <p>detail</p>;
}
// A page that never calls usePageTitle, like the IT calendar before the fix.
function Untitled() {
    return <p>untitled</p>;
}
function Shell() {
    const [page, setPage] = useState<"detail" | "untitled" | "other">("detail");
    return (
        <PageTitleProvider>
            <Crumb />
            {page === "detail" && <Detail />}
            {page === "untitled" && <Untitled />}
            <button onClick={() => setPage("untitled")}>go untitled</button>
        </PageTitleProvider>
    );
}

describe("page title (breadcrumb)", () => {
    it("shows the title of the open page", () => {
        render(<Shell />);
        expect(screen.getByLabelText("crumb").textContent).toBe("TKT-2");
    });

    it("drops the title of the page that closed, even when the next page sets none (F5)", () => {
        render(<Shell />);
        fireEvent.click(screen.getByText("go untitled"));
        expect(screen.getByLabelText("crumb").textContent).toBe("Ticketing");
    });
});
