-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "TicketChangeType" ADD VALUE 'assigned';
ALTER TYPE "TicketChangeType" ADD VALUE 'reassigned';
ALTER TYPE "TicketChangeType" ADD VALUE 'rejected';
ALTER TYPE "TicketChangeType" ADD VALUE 'reclassified';
ALTER TYPE "TicketChangeType" ADD VALUE 'reprioritized';

-- AlterTable
ALTER TABLE "tickets" ADD COLUMN     "assignee_id" TEXT;

-- CreateTable
CREATE TABLE "ticket_target_defaults" (
    "priority" "TicketPriority" NOT NULL,
    "resolution_hours" INTEGER NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ticket_target_defaults_pkey" PRIMARY KEY ("priority")
);

-- CreateIndex
CREATE INDEX "tickets_assignee_id_status_idx" ON "tickets"("assignee_id", "status");

-- CreateIndex
CREATE INDEX "tickets_status_number_idx" ON "tickets"("status", "number");

-- AddForeignKey
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_assignee_id_fkey" FOREIGN KEY ("assignee_id") REFERENCES "persons"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Hand SQL: named CHECK constraints (D13). The three assignment values are all set or all empty (BR4, BR19).
-- Every existing ticket has the three values empty, so the CHECK holds. No row is changed.
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_assignment_complete" CHECK (num_nulls("assignee_id", "priority", "target_at") IN (0, 3));

-- Default hours are whole hours from 1 to 720 (A12).
ALTER TABLE "ticket_target_defaults" ADD CONSTRAINT "ticket_target_defaults_hours_range" CHECK ("resolution_hours" BETWEEN 1 AND 720);

-- Seed: one row for each priority (BR10, AC27). The new enum values of this migration are not used here (H06).
INSERT INTO "ticket_target_defaults" ("priority", "resolution_hours", "updated_at") VALUES
    ('high', 8, now()),
    ('medium', 24, now()),
    ('low', 48, now());
