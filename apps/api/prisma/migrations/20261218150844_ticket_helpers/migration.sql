-- AlterEnum
ALTER TYPE "NotificationAudience" ADD VALUE 'helper';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "NotificationType" ADD VALUE 'ticket_helper_added';
ALTER TYPE "NotificationType" ADD VALUE 'ticket_helper_removed';

-- CreateTable
CREATE TABLE "ticket_helpers" (
    "ticket_number" INTEGER NOT NULL,
    "person_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ticket_helpers_pkey" PRIMARY KEY ("ticket_number","person_id")
);

-- CreateIndex
CREATE INDEX "ticket_helpers_person_id_idx" ON "ticket_helpers"("person_id");

-- AddForeignKey
ALTER TABLE "ticket_helpers" ADD CONSTRAINT "ticket_helpers_ticket_number_fkey" FOREIGN KEY ("ticket_number") REFERENCES "tickets"("number") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ticket_helpers" ADD CONSTRAINT "ticket_helpers_person_id_fkey" FOREIGN KEY ("person_id") REFERENCES "persons"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Hand SQL: constraint triggers (D13). A helper needs a PIC, and the PIC is never a helper of the same ticket.
-- Both triggers are DEFERRABLE INITIALLY DEFERRED: the service may delete the new PIC's helper row and update "assignee_id" in either order inside one transaction.
-- Existing tickets have no helper row, so both rules hold. No row is changed. The new enum values of this migration are not used here (H06).
CREATE FUNCTION "ticket_helpers_need_pic"() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
    pic_id TEXT;
BEGIN
    SELECT "assignee_id" INTO pic_id FROM "tickets" WHERE "number" = NEW."ticket_number";
    IF pic_id IS NULL OR pic_id = NEW."person_id" THEN
        RAISE EXCEPTION 'ticket_helpers_need_pic: ticket % needs a PIC that is not the helper %', NEW."ticket_number", NEW."person_id"
            USING ERRCODE = 'check_violation', CONSTRAINT = 'ticket_helpers_need_pic';
    END IF;
    RETURN NULL;
END;
$$;

CREATE CONSTRAINT TRIGGER "ticket_helpers_need_pic"
    AFTER INSERT OR UPDATE ON "ticket_helpers"
    DEFERRABLE INITIALLY DEFERRED
    FOR EACH ROW EXECUTE FUNCTION "ticket_helpers_need_pic"();

CREATE FUNCTION "tickets_pic_not_helper"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM "ticket_helpers"
        WHERE "ticket_number" = NEW."number"
          AND (NEW."assignee_id" IS NULL OR "person_id" = NEW."assignee_id")
    ) THEN
        RAISE EXCEPTION 'tickets_pic_not_helper: ticket % keeps a helper that is the PIC or has no PIC', NEW."number"
            USING ERRCODE = 'check_violation', CONSTRAINT = 'tickets_pic_not_helper';
    END IF;
    RETURN NULL;
END;
$$;

CREATE CONSTRAINT TRIGGER "tickets_pic_not_helper"
    AFTER UPDATE OF "assignee_id" ON "tickets"
    DEFERRABLE INITIALLY DEFERRED
    FOR EACH ROW EXECUTE FUNCTION "tickets_pic_not_helper"();

