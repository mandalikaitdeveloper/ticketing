-- AlterTable
ALTER TABLE "tickets" ADD COLUMN     "planned_start_at" TIMESTAMP(3);

-- Hand SQL: named CHECK constraints (D13). Every existing ticket has a null planned start, so both CHECKs hold. No row is changed.
-- A planned start needs an assignee (BR25).
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_planned_start_assigned" CHECK ("planned_start_at" IS NULL OR "assignee_id" IS NOT NULL);

-- While the ticket is new, the finish is later than the planned start. After work begins, only BR7 applies (Q10).
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_planned_start_order" CHECK ("status" <> 'new' OR "planned_start_at" IS NULL OR "target_at" > "planned_start_at");
