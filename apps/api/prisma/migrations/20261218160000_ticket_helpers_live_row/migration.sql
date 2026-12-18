-- Hand SQL: fix of the constraint trigger "ticket_helpers_need_pic" (F4).
-- The trigger is deferred, so NEW can describe a helper row that the same transaction deleted later.
-- The function now returns when the row no longer exists. Only a live row must obey the PIC rule.
-- "tickets_pic_not_helper" reads "ticket_helpers" at commit time and sees no deleted row. It stays as it is.
CREATE OR REPLACE FUNCTION "ticket_helpers_need_pic"() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
    pic_id TEXT;
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM "ticket_helpers"
        WHERE "ticket_number" = NEW."ticket_number" AND "person_id" = NEW."person_id"
    ) THEN
        RETURN NULL;
    END IF;
    SELECT "assignee_id" INTO pic_id FROM "tickets" WHERE "number" = NEW."ticket_number";
    IF pic_id IS NULL OR pic_id = NEW."person_id" THEN
        RAISE EXCEPTION 'ticket_helpers_need_pic: ticket % needs a PIC that is not the helper %', NEW."ticket_number", NEW."person_id"
            USING ERRCODE = 'check_violation', CONSTRAINT = 'ticket_helpers_need_pic';
    END IF;
    RETURN NULL;
END;
$$;
