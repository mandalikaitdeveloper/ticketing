import { describe, expect, it } from "vitest";
import { ApiClientError } from "@/lib/api";
import { MakeQueryClient } from "@/lib/query";

type RetryFn = (failureCount: number, error: Error) => boolean;
const retry = MakeQueryClient().getDefaultOptions().queries?.retry as RetryFn;
const failure = (status: number) => new ApiClientError(status, "x", { code: "X", message: "x" });

describe("default query retry (F6)", () => {
    it.each([400, 401, 403, 404, 409, 422, 429])("does not retry the final answer %i", (status) => {
        expect(retry(0, failure(status))).toBe(false);
    });

    it("retries a request timeout 408 twice", () => {
        expect(retry(0, failure(408))).toBe(true);
        expect(retry(1, failure(408))).toBe(true);
        expect(retry(2, failure(408))).toBe(false);
    });

    it("retries a server error and a network error twice", () => {
        expect(retry(0, failure(500))).toBe(true);
        expect(retry(1, failure(503))).toBe(true);
        expect(retry(2, failure(503))).toBe(false);
        expect(retry(0, new TypeError("Failed to fetch"))).toBe(true);
    });
});
