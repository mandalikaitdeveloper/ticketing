import type { IntegrationApiKeyStatusDTO } from "@drp/shared/integration/client/client.schema";
import type { IntegrationClientStatusDTO } from "@drp/shared/enums";

// The scope registry is empty: no scope has a label yet.
export const INTEGRATION_SCOPE_LABELS: Record<string, { label: string; description: string }> = {};

export const INTEGRATION_CLIENT_STATUS_LABELS: Record<IntegrationClientStatusDTO, string> = {
    ACTIVE: "Aktif",
    SUSPENDED: "Ditangguhkan",
};

export const INTEGRATION_API_KEY_STATUS_LABELS: Record<IntegrationApiKeyStatusDTO, string> = {
    ACTIVE: "Aktif",
    EXPIRED: "Kedaluwarsa",
    REVOKED: "Dicabut",
};
