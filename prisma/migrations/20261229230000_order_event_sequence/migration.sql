-- Numbers events 1, 2, 3 within each order and drops their UUIDs.
-- Any failed statement ends the connection before COMMIT, which undoes it all.
BEGIN IMMEDIATE;

ALTER TABLE "Order" ADD COLUMN "lastEventSequence" INTEGER NOT NULL DEFAULT 0
    CHECK ("lastEventSequence" >= 0);

CREATE TABLE "new_OrderEvent" (
    "orderId" TEXT NOT NULL,
    "sequence" INTEGER NOT NULL CHECK ("sequence" >= 1),
    "action" TEXT NOT NULL,
    "fromStage" TEXT NOT NULL,
    "toStage" TEXT NOT NULL,
    "actor" TEXT NOT NULL,
    "atUtc" DATETIME NOT NULL,
    "reason" TEXT,

    PRIMARY KEY ("orderId", "sequence"),
    CONSTRAINT "OrderEvent_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- The old UUID only makes ties repeatable. It cannot show which came first.
INSERT INTO "new_OrderEvent" (
    "orderId", "sequence", "action", "fromStage", "toStage", "actor", "atUtc", "reason"
)
SELECT
    "orderId",
    ROW_NUMBER() OVER (PARTITION BY "orderId" ORDER BY "atUtc" ASC, "id" ASC),
    "action", "fromStage", "toStage", "actor", "atUtc", "reason"
FROM "OrderEvent";

UPDATE "Order" SET "lastEventSequence" = coalesce(
    (SELECT max("sequence") FROM "new_OrderEvent" WHERE "orderId" = "Order"."id"), 0
);

-- A failed CHECK stops the migration. Compare row counts while both copies exist.
CREATE TABLE "_sequence_migration_check" ("ok" INTEGER NOT NULL CHECK ("ok" = 1));
INSERT INTO "_sequence_migration_check"
SELECT (SELECT count(*) FROM "OrderEvent") = (SELECT count(*) FROM "new_OrderEvent");

-- Drops the old (orderId, atUtc, id) index as well.
DROP TABLE "OrderEvent";
ALTER TABLE "new_OrderEvent" RENAME TO "OrderEvent";

-- Each counter must equal both the highest number and the number of events.
INSERT INTO "_sequence_migration_check"
SELECT count(*) = 0 FROM "Order"
WHERE "lastEventSequence" <> (SELECT count(*) FROM "OrderEvent" WHERE "orderId" = "Order"."id")
   OR "lastEventSequence" <> (SELECT coalesce(max("sequence"), 0) FROM "OrderEvent" WHERE "orderId" = "Order"."id");
INSERT INTO "_sequence_migration_check"
SELECT count(*) = 0 FROM pragma_foreign_key_check;
DROP TABLE "_sequence_migration_check";

COMMIT;
