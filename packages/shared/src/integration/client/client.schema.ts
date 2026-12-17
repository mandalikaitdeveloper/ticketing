import { z } from "zod";
import { zDate } from "../../lib/boundary.js";
import { queryPage, querySearch, queryTake, rejectUnknownField } from "../../lib/list-query.js";
import { noControlCharacters, noControlCharactersMultiline } from "../../lib/text.js";
import { IntegrationClientStatusEnumSchema } from "../../enums.js";
import { IntegrationScopeSchema } from "../scope.js";

export const INTEGRATION_CLIENT_CODE_REGEX = /^[a-z0-9_]+$/;
export const MAX_ACTIVE_INTEGRATION_KEYS = 2;
export const INTEGRATION_API_KEY_STATUS = ["ACTIVE", "EXPIRED", "REVOKED"] as const;
const ClientCodeSchema = z.string({ message: "Kode wajib diisi" }).trim().min(2, "Kode minimal 2 karakter").max(40, "Kode maksimal 40 karakter")
  .regex(INTEGRATION_CLIENT_CODE_REGEX, "Kode hanya huruf kecil, angka, dan underscore");

export const RequestIntegrationClientSchema = z.object({
  code: ClientCodeSchema,
  name: z.string({ message: "Nama wajib diisi" }).trim().min(2, "Nama minimal 2 karakter").max(100, "Nama maksimal 100 karakter").check(noControlCharacters("Nama")),
  // Label identitas saja — bukan kontrol akses (spec D6).
  domain: z.string({ message: "Domain harus berupa teks" }).trim().max(255, "Domain maksimal 255 karakter").check(noControlCharacters("Domain")).nullable().optional(),
  description: z.string({ message: "Deskripsi harus berupa teks" }).trim().max(500, "Deskripsi maksimal 500 karakter").check(noControlCharactersMultiline("Deskripsi")).nullable().optional(),
  // The registry is empty until Ticketing has an integration resource, so a client holds no scope yet.
  scopes: z.array(IntegrationScopeSchema, { error: "Scope harus berupa daftar" }).max(0, "Ticketing belum punya scope integrasi"),
}, { error: rejectUnknownField });
export type RequestIntegrationClientDTO = z.input<typeof RequestIntegrationClientSchema>;

export const QueryIntegrationClientSchema = z.object({
  search: querySearch.optional(),
  status: IntegrationClientStatusEnumSchema.optional(),
  page: queryPage.default(1).optional(),
  take: queryTake(100).default(25).optional(),
});
export type QueryIntegrationClientDTO = z.infer<typeof QueryIntegrationClientSchema>;

export const ParamIntegrationClientSchema = z.object({ code: ClientCodeSchema });
export type ParamIntegrationClientDTO = z.infer<typeof ParamIntegrationClientSchema>;

export const ParamIntegrationApiKeySchema = ParamIntegrationClientSchema.extend({
  prefix: z.string({ message: "Prefix key tidak valid" }).regex(/^[a-z0-9]{8}$/, "Prefix key tidak valid"),
});
export type ParamIntegrationApiKeyDTO = z.infer<typeof ParamIntegrationApiKeySchema>;

export const RequestIntegrationApiKeySchema = z.object({
  label: z.string({ message: "Label wajib diisi" }).trim().min(1, "Label wajib diisi").max(100, "Label maksimal 100 karakter").check(noControlCharacters("Label")),
  expires_at: z.iso.datetime({ offset: true, message: "Tanggal kedaluwarsa tidak valid" })
    .refine((value) => Date.parse(value) > Date.now(), "Tanggal kedaluwarsa harus di masa depan")
    .nullable().optional(),
}, { error: rejectUnknownField });
export type RequestIntegrationApiKeyDTO = z.input<typeof RequestIntegrationApiKeySchema>;

export const IntegrationApiKeyStatusSchema = z.enum(INTEGRATION_API_KEY_STATUS);
export type IntegrationApiKeyStatusDTO = z.infer<typeof IntegrationApiKeyStatusSchema>;

export const ResponseIntegrationApiKeySchema = z.object({
  key_prefix: z.string(),
  label: z.string(),
  status: IntegrationApiKeyStatusSchema,
  expires_at: zDate.nullable(),
  revoked_at: zDate.nullable(),
  revoked_by: z.string().nullable(),
  last_used_at: zDate.nullable(),
  last_used_ip: z.string().nullable(),
  created_by: z.string(),
  created_at: zDate,
}).strict();
export type ResponseIntegrationApiKeyDTO = z.infer<typeof ResponseIntegrationApiKeySchema>;

// Satu-satunya response yang membawa plaintext key — hanya dari POST /:code/keys.
export const ResponseIntegrationApiKeyCreatedSchema = ResponseIntegrationApiKeySchema.extend({
  api_key: z.string(),
}).strict();
export type ResponseIntegrationApiKeyCreatedDTO = z.infer<typeof ResponseIntegrationApiKeyCreatedSchema>;

export const ResponseIntegrationClientSchema = z.object({
  code: z.string(),
  name: z.string(),
  domain: z.string().nullable(),
  description: z.string().nullable(),
  scopes: z.array(IntegrationScopeSchema),
  status: IntegrationClientStatusEnumSchema,
  active_key_count: z.number().int().nonnegative(),
  last_used_at: zDate.nullable(),
  created_by: z.string(),
  updated_by: z.string().nullable(),
  created_at: zDate,
  updated_at: zDate,
  api_keys: z.array(ResponseIntegrationApiKeySchema),
}).strict();
export type ResponseIntegrationClientDTO = z.infer<typeof ResponseIntegrationClientSchema>;
