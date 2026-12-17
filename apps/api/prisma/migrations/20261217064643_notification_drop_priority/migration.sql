-- AlterTable
ALTER TABLE "notifications" ADD COLUMN     "priority" "TicketPriority";

-- Backfill (notification BR23): the new level of an old `priority_dropped` notice is in the history row of the same drop.
-- The version of the drop is the suffix of the dedupe key (`priority_dropped:<number>:v<version>`). A notice with no history
-- row, or a key of another shape, keeps NULL: the wire field is nullable, and the deploy must not fail on old data.
UPDATE "notifications" n
SET "priority" = (tc."after" ->> 'priority')::"TicketPriority"
FROM "ticket_changes" tc
WHERE n."type" = 'priority_dropped'
  AND tc."ticket_number" = n."ticket_number"
  AND tc."type" = 'priority_dropped'
  AND tc."version" = substring(n."dedupe_key" from ':v([0-9]+)$')::int
  AND (tc."after" ->> 'priority') IN ('high', 'medium', 'low');

-- Hand SQL: only a `priority_dropped` notice names a level. The check runs one way (a level needs the type) so that an old
-- notice with no history row stays valid with NULL. The writer of the waiting job always sets the level (tested).
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_priority_by_type" CHECK ("priority" IS NULL OR "type" = 'priority_dropped');
