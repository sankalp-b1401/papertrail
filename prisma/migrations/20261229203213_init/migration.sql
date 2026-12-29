-- CreateTable
CREATE TABLE "Order" (
    "reference" TEXT NOT NULL PRIMARY KEY,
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

-- CreateTable
CREATE TABLE "OrderEvent" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "orderReference" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "fromStage" TEXT NOT NULL,
    "toStage" TEXT NOT NULL,
    "actor" TEXT NOT NULL,
    "atUtc" DATETIME NOT NULL,
    "reason" TEXT,
    CONSTRAINT "OrderEvent_orderReference_fkey" FOREIGN KEY ("orderReference") REFERENCES "Order" ("reference") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "OrderEvent_orderReference_id_idx" ON "OrderEvent"("orderReference", "id");
