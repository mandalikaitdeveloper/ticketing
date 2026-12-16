import { describe, expect, test } from "vitest";
import { ApiClientError } from "@/lib/api";
import type { ResponseIntegrationClientDTO } from "@ticketing/shared/integration/client/client.schema";
import {
    ApiKeyFormSchema, IntegrationClientFormSchema, formErrorMessage, mapApiKeyErrorPath, toApiKeyRequest,
    toIntegrationClientFormValues, toIntegrationClientRequest,
} from "@/features/integration-client/integration-client-form.schema";

describe("integration client form", () => {
    test("blank optional text becomes null on the wire; the scope list is empty", () => {
        const values = IntegrationClientFormSchema.parse({ code: "pos", name: "POS", domain: "", description: " ", scopes: [] });
        expect(toIntegrationClientRequest(values)).toEqual({ code: "pos", name: "POS", domain: null, description: null, scopes: [] });
    });

    test("edit values come from the saved client; a new client starts empty", () => {
        const client: ResponseIntegrationClientDTO = {
            code: "qc", name: "QC", domain: "qc.example.test", description: null, scopes: [], status: "ACTIVE",
            active_key_count: 1, last_used_at: null, created_by: "a@test.local", updated_by: null,
            created_at: new Date("2026-11-05T00:00:00Z"), updated_at: new Date("2026-11-05T00:00:00Z"), api_keys: [],
        };
        expect(toIntegrationClientFormValues(client)).toEqual({ code: "qc", name: "QC", domain: "qc.example.test", description: "", scopes: [] });
        expect(toIntegrationClientFormValues(null)).toEqual({ code: "", name: "", domain: "", description: "", scopes: [] });
    });

    test("key expiry date becomes end-of-day ISO; empty means no expiry", () => {
        expect(toApiKeyRequest(ApiKeyFormSchema.parse({ label: "prod", expires_on: "" }))).toEqual({ label: "prod", expires_at: null });
        const req = toApiKeyRequest(ApiKeyFormSchema.parse({ label: "prod", expires_on: "2099-12-31" }));
        const at = new Date(req.expires_at ?? "");
        expect(at.getFullYear()).toBe(2099);
        expect(at.getHours()).toBe(23);
        expect(at.getMinutes()).toBe(59);
    });

    test("server expires_at issues land on the expires_on field; other paths use the default mapping", () => {
        expect(mapApiKeyErrorPath(["expires_at"])).toBe("expires_on");
        expect(mapApiKeyErrorPath("expires_at")).toBe("expires_on");
        expect(mapApiKeyErrorPath(["label"])).toBeNull();
    });

    test("non-validation failures still produce a visible message (F5)", () => {
        expect(formErrorMessage(new ApiClientError(409, "Maksimal 2 API key aktif per client"))).toBe("Maksimal 2 API key aktif per client");
        expect(formErrorMessage(new ApiClientError(400, "Kode client sudah digunakan"))).toBe("Kode client sudah digunakan");
        expect(formErrorMessage(new ApiClientError(500, ""))).toBe("Terjadi kesalahan. Coba lagi.");
        expect(formErrorMessage(new Error("network"))).toBe("Terjadi kesalahan. Coba lagi.");
    });
});
