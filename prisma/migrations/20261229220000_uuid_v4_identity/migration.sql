-- Gives Order and OrderEvent their own UUIDv4 keys and links events to Order.id.
-- Existing rows are copied, so this works on empty and populated databases.
-- Any failed statement ends the connection before COMMIT, which undoes it all.

-- SQLite ignores this setting inside a transaction, so it has to come first.
PRAGMA foreign_keys=OFF;
BEGIN IMMEDIATE;

CREATE TABLE "new_Order" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "reference" TEXT NOT NULL,
    "customerName" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "service" TEXT NOT NULL,
    "receivedOn" TEXT NOT NULL,
    "neededBy" TEXT,
    "stage" TEXT NOT NULL,
    "stageSince" TEXT NOT NULL,
    "heldFrom" TEXT,
    "holdReason" TEXT,
    "version" INTEGER NOT NULL DEFAULT 0
);

-- Prisma creates ids in the client, not in SQL, so existing rows get theirs here.
-- The fixed "4" is the UUID version. The 8, 9, a or b is the UUID variant.
INSERT INTO "new_Order" (
    "id", "reference", "customerName", "email", "service", "receivedOn",
    "neededBy", "stage", "stageSince", "heldFrom", "holdReason", "version"
)
SELECT
    lower(
        hex(randomblob(4)) || '-' || hex(randomblob(2))
        || '-4' || substr(hex(randomblob(2)), 2)
        || '-' || substr('89ab', (random() & 3) + 1, 1) || substr(hex(randomblob(2)), 2)
        || '-' || hex(randomblob(6))
    ),
    "reference", "customerName", "email", "service", "receivedOn",
    "neededBy", "stage", "stageSince", "heldFrom", "holdReason", "version"
FROM "Order";

CREATE TABLE "new_OrderEvent" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "orderId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "fromStage" TEXT NOT NULL,
    "toStage" TEXT NOT NULL,
    "actor" TEXT NOT NULL,
    "atUtc" DATETIME NOT NULL,
    "reason" TEXT,
    CONSTRAINT "OrderEvent_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- The LEFT JOIN keeps an event that has no order. Its "orderId" is then NULL,
-- which breaks NOT NULL and stops the migration instead of losing the event.
INSERT INTO "new_OrderEvent" (
    "id", "orderId", "action", "fromStage", "toStage", "actor", "atUtc", "reason"
)
SELECT
    lower(
        hex(randomblob(4)) || '-' || hex(randomblob(2))
        || '-4' || substr(hex(randomblob(2)), 2)
        || '-' || substr('89ab', (random() & 3) + 1, 1) || substr(hex(randomblob(2)), 2)
        || '-' || hex(randomblob(6))
    ),
    "new_Order"."id", "event"."action", "event"."fromStage", "event"."toStage",
    "event"."actor", "event"."atUtc", "event"."reason"
FROM "OrderEvent" AS "event"
LEFT JOIN "new_Order" ON "new_Order"."reference" = "event"."orderReference"
ORDER BY "event"."id";

-- A failed CHECK stops the migration. Compare row counts while both copies exist.
CREATE TABLE "_uuid_migration_check" ("ok" INTEGER NOT NULL CHECK ("ok" = 1));
INSERT INTO "_uuid_migration_check"
SELECT (SELECT count(*) FROM "Order") = (SELECT count(*) FROM "new_Order");
INSERT INTO "_uuid_migration_check"
SELECT (SELECT count(*) FROM "OrderEvent") = (SELECT count(*) FROM "new_OrderEvent");

DROP TABLE "OrderEvent";
DROP TABLE "Order";
ALTER TABLE "new_Order" RENAME TO "Order";
ALTER TABLE "new_OrderEvent" RENAME TO "OrderEvent";

CREATE UNIQUE INDEX "Order_reference_key" ON "Order"("reference");
CREATE INDEX "OrderEvent_orderId_atUtc_id_idx" ON "OrderEvent"("orderId", "atUtc", "id");

-- Every event must now point at a real order.
INSERT INTO "_uuid_migration_check"
SELECT count(*) = 0 FROM pragma_foreign_key_check;
DROP TABLE "_uuid_migration_check";

COMMIT;
PRAGMA foreign_keys=ON;
