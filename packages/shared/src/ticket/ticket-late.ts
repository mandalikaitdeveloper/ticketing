import { TICKET_LATE_STATUSES, type TICKET_STATUS } from "../enums.js";

/**
 * The one late rule (ADR 0020 decision 3, FRM WB-08): the status is in `TICKET_LATE_STATUSES` and `target_at` is earlier than `now`.
 * A target equal to `now` is not late. The SQL of the dashboard and of the target job states the same rule with `target_at < now`.
 */
export function isTicketLate(status: (typeof TICKET_STATUS)[number], target: Date | null, now: Date): boolean {
  return target !== null && (TICKET_LATE_STATUSES as readonly string[]).includes(status) && target.getTime() < now.getTime();
}
