import { z } from "zod";

// Identity of the SSO session: a snapshot of the ID token claims (docs/modules/auth/api.md).
export const ResponseMeSessionSchema = z.object({
  sub: z.string(),
  email: z.string(),
  name: z.string(),
  is_system: z.boolean(),
  // The display name of the department (department BR23); the ERP slug until an IT Admin names it; null without a division.
  division: z.string().nullable(),
  position: z.string().nullable(),
  permissions: z.array(z.string()),
  erp_profile_url: z.string(),
  erp_web_url: z.string().url(),
}).strict();
export type ResponseMeSessionDTO = z.infer<typeof ResponseMeSessionSchema>;
