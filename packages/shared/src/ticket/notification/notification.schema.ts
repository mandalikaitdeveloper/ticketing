import { z } from "zod";
import { NotificationAudienceEnumSchema, NotificationTypeEnumSchema, TicketPriorityEnumSchema } from "../../enums.js";
import { zDate, zQueryNumber } from "../../lib/boundary.js";
import { rejectUnknownKey } from "../../lib/list-query.js";

// Wire contract of the notification bell. Endpoints, gate, and error cases: docs/modules/notification/api.md.

const rejectUnknownField = (issue: { code: string }): string | undefined =>
  issue.code === "unrecognized_keys" ? "Field tidak dikenal" : undefined;

export const NOTIFICATION_LIST_MAX = 20;

const UnseenCountSchema = z.number().int().nonnegative();

// The list takes no query: it always returns the 20 latest own rows (S22).
export const QueryNotificationListSchema = z.strictObject({}, { error: rejectUnknownKey });
export type QueryNotificationListDTO = z.infer<typeof QueryNotificationListSchema>;

// Never names recipient_id or dedupe_key (H04). The staff name and the ticket title are the current values.
export const ResponseNotificationSchema = z.object({
  id: z.number().int().min(1),
  type: NotificationTypeEnumSchema,
  audience: NotificationAudienceEnumSchema,
  ticket: z.object({ number: z.number().int().min(1), title: z.string() }).strict(),
  staff: z.object({ id: z.string(), name: z.string() }).strict().nullable(),
  // The new level of a `priority_dropped` item, for the text "turun menjadi Sedang" (BR23). Null for every other type.
  priority: TicketPriorityEnumSchema.nullable(),
  created_at: zDate,
  seen_at: zDate.nullable(),
  read_at: zDate.nullable(),
}).strict();
export type ResponseNotificationDTO = z.infer<typeof ResponseNotificationSchema>;

export const ResponseNotificationListSchema = z.object({
  items: z.array(ResponseNotificationSchema).max(NOTIFICATION_LIST_MAX),
  unseen_count: UnseenCountSchema,
}).strict();
export type ResponseNotificationListDTO = z.infer<typeof ResponseNotificationListSchema>;

// The client sends the largest id the panel shows. The server marks only own rows up to it (AC30). JSON body: a strict number.
export const RequestNotificationSeenSchema = z.strictObject(
  {
    up_to_id: z.number({ message: "ID notifikasi wajib diisi" }).int("ID notifikasi harus bilangan bulat").min(1, "ID notifikasi minimal 1"),
  },
  { error: rejectUnknownField },
);
export type RequestNotificationSeenDTO = z.input<typeof RequestNotificationSeenSchema>;

export const ResponseNotificationSeenSchema = z.object({ unseen_count: UnseenCountSchema }).strict();
export type ResponseNotificationSeenDTO = z.infer<typeof ResponseNotificationSeenSchema>;

export const ParamNotificationSchema = z.object({
  id: zQueryNumber.pipe(z.number().int("ID notifikasi harus bilangan bulat").min(1, "ID notifikasi minimal 1")),
});
export type ParamNotificationDTO = z.infer<typeof ParamNotificationSchema>;
