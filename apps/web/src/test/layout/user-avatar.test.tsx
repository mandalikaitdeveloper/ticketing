// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { UserAvatar } from "@/components/layout/user-avatar";

afterEach(cleanup);

describe("UserAvatar", () => {
    it("renders the initials in a plain avatar", () => {
        const { container } = render(<UserAvatar initials="AB" />);
        expect(container.firstElementChild?.getAttribute("data-slot")).toBe("avatar");
        expect(container.textContent).toBe("AB");
    });
});
