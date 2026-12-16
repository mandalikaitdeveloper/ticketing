-- CreateEnum
CREATE TYPE "TicketReplyKind" AS ENUM ('reply', 'question', 'solution', 'explanation');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "TicketChangeType" ADD VALUE 'started';
ALTER TYPE "TicketChangeType" ADD VALUE 'info_requested';
ALTER TYPE "TicketChangeType" ADD VALUE 'answered';
ALTER TYPE "TicketChangeType" ADD VALUE 'resolved';
ALTER TYPE "TicketChangeType" ADD VALUE 'reopened';
ALTER TYPE "TicketChangeType" ADD VALUE 'closed';

-- AlterTable
ALTER TABLE "ticket_replies" ADD COLUMN     "kind" "TicketReplyKind" NOT NULL DEFAULT 'reply';

-- AlterTable
ALTER TABLE "tickets" ADD COLUMN     "close_allowed_at" TIMESTAMP(3),
ADD COLUMN     "first_responded_at" TIMESTAMP(3),
ADD COLUMN     "resolved_at" TIMESTAMP(3),
ADD COLUMN     "waiting_since" TIMESTAMP(3);



-- Hand SQL: named CHECK constraints (D13). They keep the work state in step with the status (BR13, BR15, BR17, BR21, BR24).
-- Every existing ticket is `new` with the four columns null, and every existing reply is a Requester `reply`.
-- So each CHECK holds, and no row changes. The six new enum values are not used here (H06).

-- A ticket has a wait time exactly when it waits for the Requester (BR13, BR14).
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_waiting_since_status" CHECK (("status" = 'waiting_requester') = ("waiting_since" IS NOT NULL));

-- The time of resolve and the time the close opens go together (BR21).
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_resolved_pair" CHECK (("resolved_at" IS NULL) = ("close_allowed_at" IS NULL));

-- A `resolved` ticket has a time of resolve. A `closed` ticket may keep it. Any other status has none (BR7, BR8, BR24).
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_resolved_status" CHECK (CASE "status" WHEN 'resolved' THEN "resolved_at" IS NOT NULL WHEN 'closed' THEN TRUE ELSE "resolved_at" IS NULL END);

-- The close opens after the resolve (BR21).
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_close_after_resolve" CHECK ("close_allowed_at" IS NULL OR "close_allowed_at" > "resolved_at");

-- A question or a solution comes from IT. An explanation comes from the Requester (BR15).
ALTER TABLE "ticket_replies" ADD CONSTRAINT "ticket_replies_kind_sender" CHECK ("kind" = 'reply' OR ("kind" IN ('question', 'solution') AND "sender_role" IN ('it_staff', 'it_admin')) OR ("kind" = 'explanation' AND "sender_role" = 'requester'));

-- Only a plain Requester reply can be deleted (BR17).
ALTER TABLE "ticket_replies" ADD CONSTRAINT "ticket_replies_delete_scope" CHECK ("deleted_at" IS NULL OR ("kind" = 'reply' AND "sender_role" = 'requester'));
