-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "NotificationType" ADD VALUE 'priority_reminder';
ALTER TYPE "NotificationType" ADD VALUE 'priority_dropped';
ALTER TYPE "NotificationType" ADD VALUE 'ticket_closed_no_response';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "TicketChangeType" ADD VALUE 'priority_dropped';
ALTER TYPE "TicketChangeType" ADD VALUE 'closed_no_response';

-- AlterTable
ALTER TABLE "ticket_changes" ALTER COLUMN "actor_id" DROP NOT NULL;

-- AlterTable
ALTER TABLE "tickets" ADD COLUMN     "next_priority_drop_at" TIMESTAMP(3),
ADD COLUMN     "no_response_close_at" TIMESTAMP(3),
ADD COLUMN     "priority_reminder_at" TIMESTAMP(3),
ADD COLUMN     "wait_priority_dropped" BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex
CREATE INDEX "tickets_status_next_priority_drop_at_idx" ON "tickets"("status", "next_priority_drop_at");

-- CreateIndex
CREATE INDEX "tickets_status_priority_reminder_at_idx" ON "tickets"("status", "priority_reminder_at");


-- Hand SQL (S10, docs/modules/ticket/automation/data.md → Models).
-- The wait schedule lives only inside a wait (BR2, BR9, BR15).
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_wait_schedule_status" CHECK (
  "status" = 'waiting_requester'
  OR ("priority_reminder_at" IS NULL AND "next_priority_drop_at" IS NULL
      AND "no_response_close_at" IS NULL AND NOT "wait_priority_dropped")
);

-- The reminder and the drop moments are set or cleared as a pair (BR2, BR5, BR11).
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_drop_pair" CHECK (
  ("priority_reminder_at" IS NULL) = ("next_priority_drop_at" IS NULL)
);

-- The reminder comes before its drop (BR4).
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_reminder_before_drop" CHECK (
  "priority_reminder_at" IS NULL OR "priority_reminder_at" < "next_priority_drop_at"
);

-- A low priority has no drop moment (BR6).
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_drop_priority" CHECK (
  "next_priority_drop_at" IS NULL OR "priority" IN ('high', 'medium')
);

-- Only the automatic priority drop has no actor (BR19). The text cast avoids
-- the use of a new enum value inside this migration transaction (H06).
ALTER TABLE "ticket_changes" ADD CONSTRAINT "ticket_changes_system_actor" CHECK (
  ("actor_id" IS NULL) = ("type"::text = 'priority_dropped')
);
