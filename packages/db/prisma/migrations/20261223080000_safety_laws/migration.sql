-- AlterTable
ALTER TABLE "Card" ADD COLUMN     "discardedKeys" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- CreateTable
CREATE TABLE "Throttle" (
    "key" TEXT NOT NULL,
    "windowStart" BIGINT NOT NULL,
    "count" INTEGER NOT NULL,

    CONSTRAINT "Throttle_pkey" PRIMARY KEY ("key")
);

-- Prisma cannot express the rest.

-- An order's status only moves forward. The code only asks for these moves, and this holds if a later change asks for another.
CREATE FUNCTION "order_status_moves_forward"() RETURNS trigger AS $$
BEGIN
  IF NEW."status" = OLD."status"
    OR OLD."status"::text = 'pending'
    OR (OLD."status"::text IN ('paid', 'expired') AND NEW."status"::text = 'refunded')
  THEN RETURN NEW;
  END IF;
  RAISE EXCEPTION 'an order cannot go from % to %', OLD."status", NEW."status" USING ERRCODE = 'check_violation';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "Order_status_moves_forward" BEFORE UPDATE OF "status" ON "Order"
  FOR EACH ROW EXECUTE FUNCTION "order_status_moves_forward"();
