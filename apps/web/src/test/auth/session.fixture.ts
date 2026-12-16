import type { ResponseMeSessionDTO } from "@ticketing/shared/me/me.schema";
import { deriveRole } from "@ticketing/shared/rbac/roles";

export function makeSession(overrides: Partial<ResponseMeSessionDTO> = {}): ResponseMeSessionDTO {
  const session = {
    sub: "erp-account-1",
    email: "mika@example.test",
    name: "Mika Aditya",
    is_system: false,
    division: "Produksi",
    position: "Staff",
    permissions: [],
    erp_profile_url: "https://erp.example/me",
    erp_web_url: "https://erp.example",
    ...overrides,
  };
  return { ...session, role: overrides.role === undefined ? deriveRole(session) : overrides.role };
}
