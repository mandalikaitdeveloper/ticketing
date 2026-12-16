import { z } from "zod";
import { endOfDay, parseISO } from "date-fns";
import { ApiClientError } from "@/lib/api";
import {
    RequestIntegrationApiKeySchema, RequestIntegrationClientSchema,
    type RequestIntegrationApiKeyDTO, type RequestIntegrationClientDTO,
    type ResponseIntegrationClientDTO,
} from "@ticketing/shared/integration/client/client.schema";

// Form menyimpan teks kosong; wire memakai null (konversi di boundary form, bukan coerce).
// Ticketing has no integration scope yet, so the form holds no scope control and sends an empty list.
export const IntegrationClientFormSchema = RequestIntegrationClientSchema.extend({
    domain: z.string().trim().max(255, "Domain maksimal 255 karakter"),
    description: z.string().trim().max(500, "Deskripsi maksimal 500 karakter"),
});
export type IntegrationClientFormValues = z.input<typeof IntegrationClientFormSchema>;

// Dialog values when it opens: a new client, or the saved client.
export function toIntegrationClientFormValues(client: ResponseIntegrationClientDTO | null): IntegrationClientFormValues {
    if (!client) return { code: "", name: "", domain: "", description: "", scopes: [] };
    return { code: client.code, name: client.name, domain: client.domain ?? "", description: client.description ?? "", scopes: [] };
}

export function toIntegrationClientRequest(values: z.output<typeof IntegrationClientFormSchema>): RequestIntegrationClientDTO {
    return {
        code: values.code, name: values.name, scopes: [],
        domain: values.domain === "" ? null : values.domain,
        description: values.description === "" ? null : values.description,
    };
}

// Date picker memberi "yyyy-MM-dd"; key berlaku sampai akhir hari lokal tersebut.
export const ApiKeyFormSchema = RequestIntegrationApiKeySchema.omit({ expires_at: true }).extend({
    expires_on: z.string(),
});
export type ApiKeyFormValues = z.input<typeof ApiKeyFormSchema>;

export function toApiKeyRequest(values: z.output<typeof ApiKeyFormSchema>): RequestIntegrationApiKeyDTO {
    return {
        label: values.label,
        expires_at: values.expires_on === "" ? null : endOfDay(parseISO(values.expires_on)).toISOString(),
    };
}

// Issue server di `expires_at` ditampilkan pada field form `expires_on`; path lain memakai mapping default helper.
export const mapApiKeyErrorPath = (path: string | Array<string | number>): "expires_on" | null =>
    (Array.isArray(path) ? path.join(".") : path) === "expires_at" ? "expires_on" : null;

// handleApiFormError hanya menangani 400/422 ber-details; 409, 400 tanpa details, dan 5xx butuh pesan root (F5).
export const formErrorMessage = (error: unknown): string =>
    error instanceof ApiClientError && error.message ? error.message : "Terjadi kesalahan. Coba lagi.";
