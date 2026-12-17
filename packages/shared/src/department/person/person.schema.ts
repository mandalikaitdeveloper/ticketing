import { z } from "zod";
import { zDate, zQueryBool, zQueryNumber } from "../../lib/boundary.js";
import { rejectUnknownKey } from "../../lib/list-query.js";

// Read-only directory. The login writes a person (BR4), so the contract has no request schema.
export const QueryPersonSchema = z.strictObject(
  {
    search: z.string().trim().max(100, "Pencarian maksimal 100 karakter").optional(),
    department: z.string().trim().min(1).max(100, "Slug departemen maksimal 100 karakter").optional(),
    // true: persons that held `ticketing:ticket:work` at the last login (BR7, rbac BR10). The name stays.
    it_staff: zQueryBool.default(false),
    page: zQueryNumber.pipe(z.number().int().min(1)).default(1),
    take: zQueryNumber.pipe(z.number().int().min(1).max(100)).default(20),
  },
  { error: rejectUnknownKey },
);
export type QueryPersonDTO = z.infer<typeof QueryPersonSchema>;

// Never names `sub`, a permission list, or a role (H04, rbac BR1).
export const ResponsePersonSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
  position: z.string().nullable(),
  department: z.object({ slug: z.string(), display_name: z.string().nullable() }).strict().nullable(),
  last_login_at: zDate,
  // Tickets of this person as assignee in an open status (TICKET_OPEN_STATUSES). Derived, never stored (A7).
  open_tickets: z.number().int().nonnegative(),
}).strict();
export type ResponsePersonDTO = z.infer<typeof ResponsePersonSchema>;

export const ResponsePersonListSchema = z.object({
  items: z.array(ResponsePersonSchema),
  total: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  take: z.number().int().positive(),
  query: QueryPersonSchema,
});
export type ResponsePersonListDTO = z.infer<typeof ResponsePersonListSchema>;
