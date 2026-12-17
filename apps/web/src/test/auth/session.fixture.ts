import type { ResponseMeSessionDTO } from "@ticketing/shared/me/me.schema";

export function makeSession(overrides: Partial<ResponseMeSessionDTO> = {}): ResponseMeSessionDTO {
  return {
    sub: "erp-account-1",
    email: "mika@example.test",
    name: "Mika Aditya",
    is_system: false,
    division: "Produksi",
    position: "Staff",
    permissions: [],
    erp_profile_url: "https://erp.example/me",
    erp_web_url: "https://erp.example",
    role: null,
    ...overrides,
  };
}
