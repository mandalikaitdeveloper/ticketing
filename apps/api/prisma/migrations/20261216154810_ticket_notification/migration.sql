-- CreateEnum
CREATE TYPE "NotificationType" AS ENUM ('ticket_created', 'ticket_cancelled', 'ticket_rejected', 'ticket_assigned', 'ticket_reassigned', 'work_started', 'info_requested', 'requester_replied', 'it_replied', 'target_missed', 'ticket_resolved', 'ticket_reopened', 'ticket_closed');

-- CreateEnum
CREATE TYPE "NotificationAudience" AS ENUM ('requester', 'assignee', 'previous_assignee', 'it_admin');

-- CreateTable
CREATE TABLE "notifications" (
    "id" SERIAL NOT NULL,
    "recipient_id" TEXT NOT NULL,
    "ticket_number" INTEGER NOT NULL,
    "type" "NotificationType" NOT NULL,
    "audience" "NotificationAudience" NOT NULL,
    "staff_id" TEXT,
    "dedupe_key" VARCHAR(64) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "seen_at" TIMESTAMP(3),
    "read_at" TIMESTAMP(3),

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "notifications_recipient_id_id_idx" ON "notifications"("recipient_id", "id");

-- CreateIndex
CREATE INDEX "notifications_recipient_id_seen_at_idx" ON "notifications"("recipient_id", "seen_at");

-- CreateIndex
CREATE INDEX "notifications_ticket_number_idx" ON "notifications"("ticket_number");

-- CreateIndex
CREATE INDEX "notifications_staff_id_idx" ON "notifications"("staff_id");

-- CreateIndex
CREATE INDEX "notifications_created_at_idx" ON "notifications"("created_at");

-- CreateIndex
CREATE UNIQUE INDEX "notifications_recipient_id_dedupe_key_key" ON "notifications"("recipient_id", "dedupe_key");

-- CreateIndex
CREATE INDEX "tickets_status_target_at_idx" ON "tickets"("status", "target_at");

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_recipient_id_fkey" FOREIGN KEY ("recipient_id") REFERENCES "persons"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_ticket_number_fkey" FOREIGN KEY ("ticket_number") REFERENCES "tickets"("number") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_staff_id_fkey" FOREIGN KEY ("staff_id") REFERENCES "persons"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Hand SQL (plan N3)
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_staff_by_type" CHECK ((type IN ('ticket_assigned', 'ticket_reassigned')) = (staff_id IS NOT NULL));
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_read_after_seen" CHECK (read_at IS NULL OR seen_at IS NOT NULL);
